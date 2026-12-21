import api, { route, assumeTrustedRoute } from '@forge/api';

export type As = 'app' | 'user';

export class JiraError extends Error {
  constructor(public status: number, public path: string, public body: string) {
    super(`Jira ${status} on ${path}: ${body.slice(0, 400)}`);
  }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const GATEWAY = [502, 503, 504];
/** Jira was busy or did not answer: the same call may work in a moment. */
export const isTransient = (e: unknown): boolean => e instanceof JiraError && (e.status === 429 || GATEWAY.includes(e.status));

// POST calls that only read
const READS = /\/(object\/aql|search\/jql|workflows)(\?|$)/;

/**
 * Two more tries when Jira is busy. "Too many requests" was refused, so it can always be sent again; after a
 * gateway error the work may have been done, so only calls that are the same when repeated are sent again.
 */
async function send(r: ReturnType<typeof requester>, method: string, path: string, init: Record<string, unknown>) {
  const repeatable = method !== 'POST' || READS.test(path);
  for (let i = 0; ; i++) {
    const res = await r.requestJira(assumeTrustedRoute(path), { method, ...init } as any);
    if (i >= 2 || !(res.status === 429 || (repeatable && GATEWAY.includes(res.status)))) return res;
    const after = Number(res.headers?.get?.('retry-after') ?? 0) * 1000;
    if (after > 8000) return res; // longer than a person will wait for a click
    await pause(after || 600 * 3 ** i);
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
  const res = await send(r, method, path, {
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers ?? {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  if (!res.ok && !(opts.okStatuses ?? []).includes(res.status)) throw new JiraError(res.status, path, text);
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

/**
 * A service desk call made as the app, then as the person who clicked when Jira refuses the app (403). On a new site
 * the app is not an agent of the service project it created, while the person who built it leads that project.
 * Outside a click there is no person: the app's own refusal is thrown.
 */
export async function jiraOrUser<T = any>(method: string, path: string, body?: unknown, opts: { headers?: Record<string, string> } = {}): Promise<T> {
  try {
    return await jira<T>(method, path, body, opts);
  } catch (e) {
    if (!(e instanceof JiraError) || e.status !== 403) throw e;
    try {
      return await jira<T>(method, path, body, { ...opts, as: 'user' });
    } catch (u) {
      throw u instanceof JiraError ? u : e;
    }
  }
}

export async function jiraStatus(method: string, path: string, body?: unknown, as: As = 'app', headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
  const res = await send(requester(as), method, path, {
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed: any = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    /* plain text */
  }
  return { status: res.status, body: parsed };
}

/** For steps that look before they create: run the whole step again when Jira was busy. */
export async function resumed<T>(step: () => Promise<T>, waits = [4000, 10000, 20000]): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await step();
    } catch (e) {
      if (i >= waits.length || !isTransient(e)) throw e;
      console.warn('Jira was busy; doing the step again', String(e).slice(0, 160));
      await pause(waits[i]);
    }
  }
}

export const enc = encodeURIComponent;
export { route };
