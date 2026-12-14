// Recompute eval/score.py's numbers with the TypeScript legacy engine and compare them,
// key for key, with the frozen eval/results_dev.json and eval/results_test.json.
// Usage: node scripts/golden.mjs   (after `npm run build`)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { keyword, legacyDerived, scoreMetrics } from '../dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const evalDir = resolve(here, '../../../eval');
const labels = JSON.parse(readFileSync(resolve(evalDir, 'labels.json'), 'utf8'));

const systems = {
  keyword_baseline: (t) => keyword(t),
  may_contain_rules: (t) => legacyDerived(t),
  may_contain_rules_declare_refined_oils: (t) => legacyDerived(t, { declareRefinedOils: true }),
};

let failures = 0;
for (const split of ['test', 'dev']) {
  const rows = labels.filter((r) => r.split === split);
  const expected = JSON.parse(readFileSync(resolve(evalDir, `results_${split}.json`), 'utf8'));
  const actual = {};
  for (const [name, fn] of Object.entries(systems)) actual[name] = scoreMetrics(rows, fn, keyword);
  for (const name of Object.keys(expected)) {
    const same = isDeepStrictEqual(actual[name], expected[name]);
    console.log(`${split.padEnd(4)} ${name.padEnd(40)} ${same ? 'MATCH' : 'DIFFERS'}`);
    if (!same) {
      failures += 1;
      console.log('  expected', JSON.stringify(expected[name]));
      console.log('  actual  ', JSON.stringify(actual[name]));
    }
  }
  if (!isDeepStrictEqual(Object.keys(actual).sort(), Object.keys(expected).sort())) {
    failures += 1;
    console.log(`${split}: system names differ`);
  }
}
console.log(failures === 0 ? 'golden: exact match' : `golden: ${failures} mismatch(es)`);
process.exit(failures === 0 ? 0 : 1);
