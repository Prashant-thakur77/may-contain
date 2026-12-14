// Per-label parity: the TypeScript legacy engine must give the same output as eval/rules.py on
// every label in eval/labels.json (keyword sets, and derived() evidence with and without refined oils).
// Usage: node scripts/golden-parity.mjs   (after `npm run build`)
// Refreshes eval/preds_py.json with python3 when it is available, otherwise uses the committed copy.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { keyword, legacyDerived } from '../dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const evalDir = resolve(root, 'eval');
const labelsPath = resolve(evalDir, 'labels.json');
const pyPath = resolve(evalDir, 'preds_py.json');
const tsPath = resolve(here, '../.golden/preds_ts.json');

const sortObj = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

const labels = JSON.parse(readFileSync(labelsPath, 'utf8'));
const ts = {};
for (const r of labels) {
  const t = r.ingredients;
  ts[r.id] = {
    keyword: [...keyword(t)].sort(),
    derived: sortObj(legacyDerived(t, { evidence: true })),
    derived_refined: sortObj(legacyDerived(t, { evidence: true, declareRefinedOils: true })),
  };
}
mkdirSync(dirname(tsPath), { recursive: true });
writeFileSync(tsPath, JSON.stringify(ts, null, 0));

try {
  const out = execFileSync('python3', ['-B', resolve(evalDir, 'dump_preds.py'), labelsPath], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  writeFileSync(pyPath, out);
  console.log('python dump refreshed from eval/rules.py');
} catch {
  console.log('python3 not available; using committed eval/preds_py.json');
}
const py = JSON.parse(readFileSync(pyPath, 'utf8'));

let diffs = 0;
const ids = new Set([...Object.keys(py), ...Object.keys(ts)]);
for (const id of ids) {
  if (!isDeepStrictEqual(py[id], ts[id])) {
    diffs += 1;
    if (diffs <= 20) console.log(id, '\n  py', JSON.stringify(py[id]), '\n  ts', JSON.stringify(ts[id]));
  }
}
console.log(`labels compared: ${ids.size}; differing: ${diffs}`);
console.log(diffs === 0 ? 'parity: identical output on all labels' : 'parity: FAILED');
process.exit(diffs === 0 ? 0 : 1);
