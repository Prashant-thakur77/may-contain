import { sql, migrationRunner } from '@forge/sql';
import { MIGRATIONS } from './schema';
import { perSite } from '../env';

type Param = string | number | boolean | null | Date;

function toParam(v: Param): string | number | boolean | null {
  if (v instanceof Date) return toSqlDate(v);
  return v;
}

export function toSqlDate(d: Date = new Date()): string {
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

export function fromSqlDate(v: unknown): string {
  if (!v) return '';
  const s = String(v);
  return s.includes('T') ? s : s.replace(' ', 'T') + 'Z';
}

/** Run a SELECT with bound parameters and return the rows. */
export async function query<T = Record<string, unknown>>(statement: string, params: Param[] = []): Promise<T[]> {
  const st = sql.prepare<T>(statement);
  const res = await (params.length ? st.bindParams(...(params.map(toParam) as never[])) : st).execute();
  return (res.rows as T[]) ?? [];
}

/** Run an INSERT / UPDATE / DELETE. */
export async function exec(statement: string, params: Param[] = []): Promise<number> {
  const st = sql.prepare(statement);
  const res = await (params.length ? st.bindParams(...(params.map(toParam) as never[])) : st).execute();
  const rows = res.rows as unknown as { affectedRows?: number };
  return rows?.affectedRows ?? 0;
}

const migrated = perSite<boolean>();

/** Apply pending migrations. Safe to call many times. */
export async function migrate(): Promise<string[]> {
  if (migrated.get()) return [];
  let runner = migrationRunner;
  const already = new Set(runner.getEnqueued().map((m) => m.name));
  for (const [name, stmt] of MIGRATIONS) if (!already.has(name)) runner = runner.enqueue(name, stmt);
  const done = await runner.run();
  migrated.set(true);
  return done;
}

export function newId(prefix = ''): string {
  const rnd = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return prefix ? `${prefix}-${rnd}` : rnd;
}
