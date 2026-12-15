// Fills every number in README.md from the committed results files.
// A number in the README sits between <!-- n:key --> and <!-- /n -->; this script rewrites the text
// between the markers. Unknown keys fail the run, so a number can't be typed by hand and forgotten.
// Run: node scripts/readme-numbers.mjs [--check]   (--check exits 1 if the README is out of date)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { numbers } from './numbers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const V = await numbers();

const path = join(root, 'README.md');
const before = readFileSync(path, 'utf8');
const missing = new Set();
const after = before.replace(/<!-- n:([a-z0-9_]+) -->([\s\S]*?)<!-- \/n -->/g, (_, key) => {
  if (!(key in V)) {
    missing.add(key);
    return `<!-- n:${key} -->??<!-- /n -->`;
  }
  return `<!-- n:${key} -->${V[key]}<!-- /n -->`;
});
if (missing.size) {
  console.error('README keys with no value:', [...missing].join(', '));
  process.exit(1);
}
if (process.argv.includes('--check')) {
  if (after !== before) {
    console.error('README numbers are out of date: run node scripts/readme-numbers.mjs');
    process.exit(1);
  }
  console.log('README numbers match the results files');
} else {
  writeFileSync(path, after);
  console.log(`README numbers written (${Object.keys(V).length} values available)`);
}
