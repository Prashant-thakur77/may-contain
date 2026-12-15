// Fills every number in README.md, docs/submission.md and docs/how-it-decides.md from the committed results files.
// A number in the README sits between <!-- n:key --> and <!-- /n -->; this script rewrites the text
// between the markers. Unknown keys fail the run, so a number can't be typed by hand and forgotten.
// Run: node scripts/readme-numbers.mjs [--check]   (--check exits 1 if the README is out of date)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { numbers } from './numbers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const V = await numbers();

const missing = new Set();
let stale = 0;
for (const file of ['README.md', 'docs/submission.md', 'docs/how-it-decides.md']) {
const path = join(root, file);
if (!existsSync(path)) continue;
const before = readFileSync(path, 'utf8');
const after = before.replace(/<!-- n:([a-z0-9_]+) -->([\s\S]*?)<!-- \/n -->/g, (_, key) => {
  if (!(key in V)) {
    missing.add(key);
    return `<!-- n:${key} -->??<!-- /n -->`;
  }
  return `<!-- n:${key} -->${V[key]}<!-- /n -->`;
});
if (process.argv.includes('--check')) {
  if (after !== before) { console.error(`${file}: numbers are out of date: run node scripts/readme-numbers.mjs`); stale++; }
} else if (after !== before) writeFileSync(path, after);
}
if (missing.size) {
  console.error('Keys with no value:', [...missing].join(', '));
  process.exit(1);
}
if (stale) process.exit(1);
console.log(process.argv.includes('--check') ? 'README, submission and decision-doc numbers match the results files' : `Numbers written (${Object.keys(V).length} values available)`);
