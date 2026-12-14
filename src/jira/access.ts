// Per-user access checks. The app reads Jira as itself, so every resolver or Rovo action that takes an
// issue key from the caller first asks Jira, as that user, whether they can see (or edit) it.
import { jira } from './client';
import { isJiraAdmin } from './holds';
import { UserError } from '../answers';

const KEY = /^[A-Z][A-Z0-9_]{0,19}-\d{1,9}$/;

export function issueKeyOrThrow(v: unknown): string {
  const k = String(v ?? '').trim().toUpperCase();
  if (!KEY.test(k)) throw new UserError('bad_key', 'That is not a Jira issue key.');
  return k;
}

async function has(accountId: string | undefined, query: string, permission: string): Promise<boolean> {
  if (!accountId) return false;
  try {
    const r = await jira('GET', `/rest/api/3/mypermissions?${query}&permissions=${permission}`, undefined, { as: 'user', accountId });
    return !!r?.permissions?.[permission]?.havePermission;
  } catch {
    return false;
  }
}

export const canBrowseIssue = (accountId: string | undefined, issueKey: string) => has(accountId, `issueKey=${encodeURIComponent(issueKey)}`, 'BROWSE_PROJECTS');
export const canEditIssue = (accountId: string | undefined, issueKey: string) => has(accountId, `issueKey=${encodeURIComponent(issueKey)}`, 'EDIT_ISSUES');
export const canBrowseProject = (accountId: string | undefined, projectKey: string) => has(accountId, `projectKey=${encodeURIComponent(projectKey)}`, 'BROWSE_PROJECTS');

export async function requireBrowse(accountId: string | undefined, issueKey: string): Promise<void> {
  if (!(await canBrowseIssue(accountId, issueKey))) throw new UserError('forbidden', `You can't see ${issueKey} in Jira.`);
}

export async function requireEditOrAdmin(accountId: string | undefined, issueKey: string): Promise<void> {
  if (await canEditIssue(accountId, issueKey)) return;
  if (accountId && (await isJiraAdmin(accountId))) return;
  throw new UserError('forbidden', `Only people who can edit ${issueKey} can change what May Contain read from it.`);
}

/** Keep only rows whose issue the user can browse, checking each project once. */
export async function filterVisible<T>(accountId: string | undefined, rows: T[], keyOf: (r: T) => string): Promise<T[]> {
  const projects = new Map<string, boolean>();
  const out: T[] = [];
  for (const r of rows) {
    const p = keyOf(r).split('-')[0];
    if (!projects.has(p)) projects.set(p, await canBrowseProject(accountId, p));
    if (projects.get(p)) out.push(r);
  }
  return out;
}
