// The answer, change_event and audit tables are append-only: no code may UPDATE or DELETE their rows.
// The demo reset keeps them too (docs/data-handling.md).
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { APPEND_ONLY_TABLES } from '../src/db/schema';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('append-only tables', () => {
  const src = files(join(__dirname, '..', 'src')).map((f) => ({ f, text: readFileSync(f, 'utf8') }));
  for (const table of APPEND_ONLY_TABLES) {
    it(`never updates or deletes ${table}`, () => {
      const bad = new RegExp(`(UPDATE\\s+${table}\\b|DELETE\\s+FROM\\s+${table}\\b|TRUNCATE\\s+(TABLE\\s+)?${table}\\b)`, 'i');
      const hits = src.filter(({ text }) => bad.test(text)).map(({ f }) => f);
      expect(hits).toEqual([]);
    });
  }
});
