// Every number on the site is computed at build time from the committed results files, by the same module
// that fills the README. Nothing here is typed by hand.
// @ts-ignore: plain ESM module outside the site
import { numbers } from '../../../scripts/numbers.mjs';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** The repo root: the site is built from site/. */
export const ROOT = join(process.cwd(), '..');
export const N: Record<string, string> = await numbers(ROOT);
export const results = (p: string) => {
  const f = join(ROOT, p);
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
};
