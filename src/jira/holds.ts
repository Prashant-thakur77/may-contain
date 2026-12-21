// Jira side effects of a hold: issue property (read by the validator), status, comments,
// notifications, the Label update work item and the reply to the supplier.
import { kvs } from '@forge/kvs';
import { isDevelopment, perSite } from '../env';
import { jira, jiraStatus, enc } from './client';
import { openHolds, holdsForIssue, safeJson, printJob, labelById, type HoldRowDb } from '../db/repo';
import { setAppField } from './fields';
import { allergenLabel } from '../pipeline/evaluate';

type Person = { accountId: string; displayName: string; avatarUrl?: string };
const userCache = perSite<Map<string, Person>>();

export async function person(accountId: string | null | undefined) {
  if (!accountId) return { accountId: '', displayName: 'Nobody yet' };
  const known = userCache.get() ?? new Map<string, Person>();
  if (known.has(accountId)) return known.get(accountId)!;
  try {
    const u = await jira('GET', `/rest/api/3/user?accountId=${enc(accountId)}`);
    const p = { accountId, displayName: u.displayName as string, avatarUrl: u.avatarUrls?.['48x48'] as string | undefined };
    userCache.set(known.set(accountId, p));
    return p;
  } catch {
    return { accountId, displayName: 'Unknown user' };
  }
}

export function adf(...paragraphs: string[]) {
  return { type: 'doc', version: 1, content: paragraphs.filter(Boolean).map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })) };
}

export function adfToText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  const inner = (node.content ?? []).map(adfToText).join('');
  if (['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock', 'tableRow'].includes(node.type)) return inner + '\n';
  if (node.type === 'tableCell' || node.type === 'tableHeader') return inner.trim() + ' | ';
  return inner;
}

const OPEN_STATES = ['open', 'awaiting_label', 'escalated'];

/**
 * Write `maycontain.hold` from the hold table. The validator reads `open` and returns `message`.
 * Always called BEFORE notifications, so the gate is never stale.
 */
export async function syncHoldProperty(issueKey: string): Promise<{ open: number }> {
  const read = async () => (await holdsForIssue(issueKey)).filter((h) => OPEN_STATES.includes(h.state));
  const sign = (hs: { id: string; state: string }[]) => hs.map((h) => `${h.id}:${h.state}`).sort().join();
  let holds = await read();
  let res = await writeHoldProperty(issueKey, holds);
  // Two writers at once (an answer while another note opens a question): the last write must match the table.
  for (let i = 0; i < 3; i++) {
    const now = await read();
    if (sign(now) === sign(holds)) break;
    holds = now;
    res = await writeHoldProperty(issueKey, holds);
  }
  return res;
}

async function writeHoldProperty(issueKey: string, holds: HoldRowDb[]): Promise<{ open: number }> {
  const allergens = [...new Set(holds.map((h) => h.allergen))];
  let message = '';
  if (holds.length) {
    const names = [...new Set(holds.map((h) => (h.kind === 'unknown' ? `an unknown part ("${safeJson<any>(h.evidence_json, {}).term ?? '?'}")` : allergenLabel(h.allergen, h.market))))].join(', ');
    const owner = await person(holds[0].backup_account || holds[0].owner_account);
    message = `May Contain: ${holds.length} open question${holds.length > 1 ? 's' : ''} on ${names}. Ask: ${owner.displayName}, in the May Contain panel on ${issueKey}.`;
  }
  // The property goes first: the validator reads it. The fields are for people and JQL only.
  await jira('PUT', `/rest/api/3/issue/${enc(issueKey)}/properties/maycontain.hold`, { open: holds.length, allergens, message, updated: new Date().toISOString() });
  const job = await printJob(issueKey);
  if (job?.issue_id) {
    let short: string | null = null;
    if (holds.length) {
      const names = [...new Set(holds.map((h) => (h.kind === 'unknown' ? 'Unknown part' : allergenLabel(h.allergen, h.market))))].join(', ');
      short = `${names}: ask ${(await person(holds[0].backup_account || holds[0].owner_account)).displayName}`;
    }
    await setAppField('hold', job.issue_id, short);
    const label = job.label_version_id ? await labelById(job.label_version_id) : null;
    if (label) await setAppField('labelVersion', job.issue_id, `v${label.version}`);
  }
  return { open: holds.length };
}

export async function transitionTo(issueKey: string, statusName: string, as: 'app' | 'user' = 'app'): Promise<boolean> {
  const t = await jira('GET', `/rest/api/3/issue/${enc(issueKey)}/transitions`, undefined, { as });
  const hit = (t.transitions ?? []).find((x: any) => x.to?.name?.toLowerCase() === statusName.toLowerCase());
  if (!hit) return false;
  const res = await jiraStatus('POST', `/rest/api/3/issue/${enc(issueKey)}/transitions`, { transition: { id: hit.id } }, as);
  return res.status < 300;
}

export async function issueStatus(issueKey: string): Promise<string> {
  const i = await jira('GET', `/rest/api/3/issue/${enc(issueKey)}?fields=status`);
  return i.fields?.status?.name ?? '';
}

export async function comment(issueKey: string, ...paragraphs: string[]) {
  await jira('POST', `/rest/api/3/issue/${enc(issueKey)}/comment`, { body: adf(...paragraphs) });
}

/** Supplier words go into this mail, so they are text, never markup. */
export const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function notify(issueKey: string, accountIds: string[], subject: string, text: string) {
  const users = accountIds.filter(Boolean).map((accountId) => ({ accountId }));
  if (!users.length) return;
  // Set only by the development soak test, so 500 synthetic holds don't email a real person.
  if (isDevelopment() && (await kvs.get('dev:quiet').catch(() => null))) return;
  await jiraStatus('POST', `/rest/api/3/issue/${enc(issueKey)}/notify`, { subject, textBody: text, htmlBody: escapeHtml(text).replace(/\n/g, '<br>'), to: { users } });
}

export async function assign(issueKey: string, accountId: string) {
  if (!accountId) return;
  await jiraStatus('PUT', `/rest/api/3/issue/${enc(issueKey)}/assignee`, { accountId });
}

export async function publicReply(requestKey: string, text: string): Promise<boolean> {
  const r = await jiraStatus('POST', `/rest/servicedeskapi/request/${enc(requestKey)}/comment`, { body: text, public: true });
  if (r.status < 300) return true;
  // Non-JSM project: fall back to an ordinary comment. A reply Jira refuses never stops the hold itself.
  await comment(requestKey, text).catch((e) => console.warn('reply to supplier not posted', requestKey, String(e).slice(0, 200)));
  return false;
}

export async function createLabelUpdate(opts: { projectId: string; issueTypeId: string; printJobKey: string; product: string; containsLine: string; ingredients: string; emphasis?: boolean; reason: string; assignee?: string }): Promise<string> {
  const created = await jira('POST', '/rest/api/3/issue', {
    fields: {
      project: { id: opts.projectId },
      issuetype: { id: opts.issueTypeId },
      summary: `Label update: ${opts.product}`,
      description: adf(
        `Print job ${opts.printJobKey} stays on hold until this item is done and the new label version is attached.`,
        opts.emphasis ? 'No separate Contains line: emphasise each allergen in the ingredient list (bold, for example). The words to emphasise are marked **like this** below.' : `New Contains line: ${opts.containsLine}`,
        `Ingredient list: ${opts.ingredients}`,
        `Why: ${opts.reason}`,
      ),
      ...(opts.assignee ? { assignee: { accountId: opts.assignee } } : {}),
    },
  });
  await jiraStatus('POST', '/rest/api/3/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: opts.printJobKey }, outwardIssue: { key: created.key } });
  return created.key as string;
}

export async function isDone(issueKey: string): Promise<boolean> {
  const i = await jira('GET', `/rest/api/3/issue/${enc(issueKey)}?fields=status`);
  return i.fields?.status?.statusCategory?.key === 'done';
}

export async function isJiraAdmin(accountId: string): Promise<boolean> {
  try {
    const r = await jira('GET', '/rest/api/3/mypermissions?permissions=ADMINISTER', undefined, { as: 'user', accountId });
    return !!r.permissions?.ADMINISTER?.havePermission;
  } catch {
    return false;
  }
}

export async function countOpenHolds(): Promise<number> {
  return (await openHolds()).length;
}

export function issueUrl(siteUrl: string, key: string) {
  return `${siteUrl}/browse/${key}`;
}
