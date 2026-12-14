// Development-only web trigger used to run platform spikes and smoke tests from the command line.
// scripts/deploy-release.mjs removes it from the manifest for staging and production, and it answers only
// in the development environment.
// Every call must carry the header `x-mc-dev` equal to the encrypted MC_DEV_KEY variable.
import { jiraStatus } from './jira/client';
import { isDevelopment } from './env';
import { migrate, query, exec } from './db/sql';

type Handler = (args: any) => Promise<unknown>;
const extra: Record<string, Handler> = {};

/** Other modules register named operations for smoke tests. */
export function registerDevOp(name: string, fn: Handler) {
  extra[name] = fn;
}

export async function devTools(event: any) {
  if (!isDevelopment()) return { statusCode: 404, headers: { 'Content-Type': ['application/json'] }, body: '{"error":"not found"}' };
  const key = process.env.MC_DEV_KEY;
  const got = event?.headers?.['x-mc-dev']?.[0];
  if (!key || got !== key) return { statusCode: 403, headers: { 'Content-Type': ['application/json'] }, body: '{"error":"forbidden"}' };
  let input: any = {};
  try {
    input = JSON.parse(event.body || '{}');
  } catch {
    return reply(400, { error: 'bad json' });
  }
  try {
    const out = await run(input);
    return reply(200, out);
  } catch (e: any) {
    return reply(500, { error: String(e?.message ?? e), stack: String(e?.stack ?? '').split('\n').slice(0, 6) });
  }
}

async function run(input: any): Promise<unknown> {
  switch (input.op) {
    case 'rest':
      return jiraStatus(input.method ?? 'GET', input.path, input.body, input.as ?? 'app', input.headers ?? {});
    case 'migrate':
      return { done: await migrate() };
    case 'sql':
      return /^\s*select|^\s*show|^\s*describe/i.test(input.q) ? query(input.q, input.params ?? []) : exec(input.q, input.params ?? []);
    default:
      if (extra[input.op]) return extra[input.op](input.args ?? {});
      throw new Error(`unknown op ${input.op}; known: rest, migrate, sql, ${Object.keys(extra).join(', ')}`);
  }
}

function reply(statusCode: number, body: unknown) {
  return { statusCode, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body) };
}
