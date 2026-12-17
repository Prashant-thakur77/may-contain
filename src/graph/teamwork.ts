// "Who actually knows this label?" Owner picking for a held print job.
//
// owner = label owner → last approver (changelog) → top recent contributor (Teamwork Graph + history,
//         scored as below) → product line backup → site backup → the Jira admin who set up May Contain
//         (flagged "No owner found") → nobody (the hold still stands; any Jira admin can answer it).
// score = 3·approved a previous version + 2·edited the label/print item in 90d + 1·commented in 90d
//       + 1·on the same team as the line's backup − 5·no activity in 30d.
//
// Teamwork Graph calls run as a person (offline impersonation) because the graph is permission-filtered.
// Raw Cypher is closed to new apps, so comment authors come from the curated `jiraWorkItemComments`
// and activity from `atlassianUserWorkItems` (docs/spikes.md, S6).
import api from '@forge/api';
import { jira, enc } from '../jira/client';
import { perSite } from '../env';

const DAY = 86400000;

/** Shown on the hold, the answer panel and Labels on hold when no rule found an owner. */
export const NO_OWNER = 'No owner found: set a backup in Settings';

export interface Candidate {
  accountId: string;
  score: number;
  approved: boolean;
  edited: boolean;
  commented: boolean;
  teammate: boolean;
  inactive: boolean;
  last: number; // ms epoch of the latest activity
  via: 'graph' | 'history';
  why: string[];
}

export interface OwnerPick {
  accountId: string;
  reason: string;
  how: 'label_owner' | 'approver' | 'graph' | 'history' | 'line_backup' | 'default_backup' | 'setup_admin' | 'none';
  candidates?: Candidate[];
}

const appAccounts = perSite<Set<string>>(); // app accounts already looked up on this site

/** An active account of a person: not an app, and not closed. */
export async function isHuman(accountId: string): Promise<boolean> {
  if (!accountId || appAccounts.get()?.has(accountId)) return false;
  try {
    const u = await jira('GET', `/rest/api/3/user?accountId=${enc(accountId)}`);
    if (u.accountType !== 'atlassian') {
      appAccounts.set((appAccounts.get() ?? new Set<string>()).add(accountId));
      return false;
    }
    return u.active !== false;
  } catch {
    return false;
  }
}

async function twg(as: string, op: string, query: string, variables: Record<string, unknown>): Promise<any | null> {
  try {
    const res = await api.asUser(as).requestTeamworkGraph(query, variables, op);
    const body = await res.json();
    if (body?.errors?.length) return null;
    return body?.data ?? null;
  } catch {
    return null;
  }
}

const accountFromAri = (ari: string) => String(ari ?? '').split('/').pop() ?? '';

/** Comment authors on these work items in the last 90 days, from Teamwork Graph. */
export async function graphCommenters(as: string, cloudId: string, issueIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const id of issueIds.slice(0, 10)) {
    const data = await twg(as, 'maycontain_comments', 'query maycontain_comments($id: ID!) { jiraWorkItemComments(id: $id, since: "P90D", first: 25) { edges { node { ... on JiraWorkItemComment { createdAt deleted author { id name } } } } } }', { id: `ari:cloud:jira:${cloudId}:issue/${id}` });
    for (const e of data?.jiraWorkItemComments?.edges ?? []) {
      const n = e?.node;
      if (!n || n.deleted || !n.author?.id) continue;
      const acc = accountFromAri(n.author.id);
      const at = Date.parse(n.createdAt) || 0;
      out.set(acc, Math.max(out.get(acc) ?? 0, at));
    }
  }
  return out;
}

/** True when the person updated any work item in the last 30 days (Teamwork Graph). Null when unknown. */
export async function graphActive(as: string, accountId: string): Promise<boolean | null> {
  const data = await twg(as, 'maycontain_active', 'query maycontain_active($u: ID!) { atlassianUserWorkItems(userId: $u, roles: [UPDATED], since: "P30D", first: 1) { edges { cursor } } }', { u: `ari:cloud:identity::user/${accountId}` });
  if (!data) return null;
  return (data.atlassianUserWorkItems?.edges ?? []).length > 0;
}

/** Members of the teams a person is in (Teamwork Graph). */
export async function graphTeammates(as: string, accountId: string): Promise<Set<string>> {
  const out = new Set<string>();
  const teams = await twg(as, 'maycontain_teams', 'query maycontain_teams($u: ID!) { atlassianUserInTeams(userId: $u, first: 5) { edges { node { ... on AtlassianTeam { id } } } } }', { u: `ari:cloud:identity::user/${accountId}` });
  for (const e of teams?.atlassianUserInTeams?.edges ?? []) {
    const teamAri = e?.node?.id;
    if (!teamAri) continue;
    const members = await twg(as, 'maycontain_members', 'query maycontain_members($t: ID!) { atlassianTeamMembers(teamAri: $t, first: 25) { edges { node { ... on AtlassianUser { id } } } } }', { t: teamAri });
    for (const m of members?.atlassianTeamMembers?.edges ?? []) if (m?.node?.id) out.add(accountFromAri(m.node.id));
  }
  return out;
}

/** Edits and approvals from the changelog (REST). An approval is a move to Ready, Approved or Printed. */
export async function historySignals(issueKeys: string[]) {
  const edits = new Map<string, number>();
  const approvals = new Map<string, number>();
  for (const key of issueKeys.slice(0, 10)) {
    try {
      const log = await jira('GET', `/rest/api/3/issue/${enc(key)}/changelog?maxResults=100`);
      for (const h of log.values ?? []) {
        const acc = h.author?.accountId;
        if (!acc) continue;
        const at = Date.parse(h.created) || 0;
        if (Date.now() - at > 90 * DAY) continue;
        edits.set(acc, Math.max(edits.get(acc) ?? 0, at));
        if ((h.items ?? []).some((i: any) => i.field === 'status' && /ready|approved|printed/i.test(i.toString ?? ''))) approvals.set(acc, Math.max(approvals.get(acc) ?? 0, at));
      }
    } catch {
      /* missing issue: skip */
    }
  }
  return { edits, approvals };
}

export function ago(ms: number): string {
  const d = Date.now() - ms;
  if (d < 3600000) return `${Math.max(1, Math.round(d / 60000))} min ago`;
  if (d < DAY) return `${Math.round(d / 3600000)} h ago`;
  return `${Math.round(d / DAY)} days ago`;
}

export function scoreCandidates(input: { approvals: Map<string, number>; edits: Map<string, number>; comments: Map<string, number>; teammates: Set<string>; inactive: Set<string>; viaGraph: Set<string> }): Candidate[] {
  const ids = new Set([...input.approvals.keys(), ...input.edits.keys(), ...input.comments.keys()]);
  const out: Candidate[] = [];
  for (const id of ids) {
    const approved = input.approvals.has(id);
    const edited = input.edits.has(id);
    const commented = input.comments.has(id);
    const teammate = input.teammates.has(id);
    const inactive = input.inactive.has(id);
    const score = 3 * +approved + 2 * +edited + 1 * +commented + 1 * +teammate - 5 * +inactive;
    const last = Math.max(input.approvals.get(id) ?? 0, input.edits.get(id) ?? 0, input.comments.get(id) ?? 0);
    const why: string[] = [];
    if (approved) why.push(`approved the job ${ago(input.approvals.get(id)!)}`);
    if (commented) why.push(`commented ${ago(input.comments.get(id)!)}`);
    if (edited && !approved) why.push(`edited it ${ago(input.edits.get(id)!)}`);
    if (teammate) why.push('on the line owner\'s team');
    out.push({ accountId: id, score, approved, edited, commented, teammate, inactive, last, via: input.viaGraph.has(id) ? 'graph' : 'history', why });
  }
  return out.sort((a, b) => b.score - a.score || b.last - a.last);
}

export async function pickOwner(opts: {
  labelOwner?: string | null;
  labelVersion: number;
  product: string;
  line: string;
  issueKeys: string[];
  issueIds: string[];
  cloudId: string;
  impersonate?: string | null;
  lineBackup?: string | null;
  defaultBackup?: string | null;
  /** The Jira admin who set up May Contain on this site (demo or own data): the last resort before nobody. */
  setupAdmin?: string | null;
}): Promise<OwnerPick> {
  if (opts.labelOwner && (await isHuman(opts.labelOwner))) {
    return { accountId: opts.labelOwner, reason: `Owner of the ${opts.product} label (v${opts.labelVersion})`, how: 'label_owner' };
  }
  const { edits, approvals } = await historySignals(opts.issueKeys);
  const as = opts.impersonate || opts.defaultBackup || opts.lineBackup || '';
  const comments = as ? await graphCommenters(as, opts.cloudId, opts.issueIds) : new Map<string, number>();
  const viaGraph = new Set(comments.keys());
  for (const m of [approvals, edits, comments]) for (const id of [...m.keys()]) if (!(await isHuman(id))) m.delete(id);

  const lastApprover = [...approvals.entries()].sort((a, b) => b[1] - a[1])[0];
  if (lastApprover) return { accountId: lastApprover[0], reason: `Last approved a ${opts.product} print job (${ago(lastApprover[1])})`, how: 'approver' };

  const inactive = new Set<string>();
  const teammates = as && opts.lineBackup ? await graphTeammates(as, opts.lineBackup) : new Set<string>();
  for (const id of new Set([...edits.keys(), ...comments.keys()])) if (as && (await graphActive(as, id)) === false) inactive.add(id);
  const candidates = scoreCandidates({ approvals, edits, comments, teammates, inactive, viaGraph });
  const top = candidates[0];
  if (top && top.score > 0) {
    const source = top.via === 'graph' ? 'Teamwork Graph' : 'issue history';
    return { accountId: top.accountId, reason: `Recent contributor: ${top.why.join(', ')} (${source})`, how: top.via, candidates };
  }
  if (opts.lineBackup) return { accountId: opts.lineBackup, reason: `Backup owner for the ${opts.line} line`, how: 'line_backup', candidates };
  if (opts.defaultBackup) return { accountId: opts.defaultBackup, reason: 'Site backup owner (no label owner or recent contributor found)', how: 'default_backup', candidates };
  if (opts.setupAdmin && (await isHuman(opts.setupAdmin))) {
    return { accountId: opts.setupAdmin, reason: `${NO_OWNER}. Sent meanwhile to the Jira admin who set up May Contain`, how: 'setup_admin', candidates };
  }
  return { accountId: '', reason: `${NO_OWNER}. Until then any Jira admin can answer it`, how: 'none', candidates };
}
