import api, { route, assumeTrustedRoute } from '@forge/api';

export type As = 'app' | 'user';

export class JiraError extends Error {
  constructor(public status: number, public path: string, public body: string) {
    super(`Jira ${status} on ${path}: ${body.slice(0, 400)}`);
  }
}

function requester(as: As, accountId?: string) {
  if (as === 'user') return accountId ? api.asUser(accountId) : api.asUser();
  return api.asApp();
}

/**
 * Call a Jira REST path. `path` is a full path such as `/rest/api/3/myself`; it is passed through
 * `assumeTrustedRoute` because every caller builds it from constants and encoded ids.
 */
export async function jira<T = any>(
  method: string,
  path: string,
  body?: unknown,
  opts: { as?: As; accountId?: string; okStatuses?: number[]; headers?: Record<string, string> } = {},
): Promise<T> {
  const r = requester(opts.as ?? 'app', opts.accountId);
  const res = await r.requestJira(assumeTrustedRoute(path), {
    method,
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers ?? {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  } as any);
  const text = await res.text();
  if (!res.ok && !(opts.okStatuses ?? []).includes(res.status)) throw new JiraError(res.status, path, text);
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

export async function jiraStatus(method: string, path: string, body?: unknown, as: As = 'app', headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
  const res = await requester(as).requestJira(assumeTrustedRoute(path), {
    method,
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  } as any);
  const text = await res.text();
  let parsed: any = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    /* plain text */
  }
  return { status: res.status, body: parsed };
}

export const enc = encodeURIComponent;
export { route };
