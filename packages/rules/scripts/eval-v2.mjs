// Run the v2 rules (US market) on the DEV half of eval/labels.json and write eval/results_v2_dev.json,
// in the same shape as eval/results_dev.json. v2 ids are mapped back to the frozen ids for scoring
// (crustacean -> shellfish; molluscs are not US allergens).
// With --test it scores the held-out half instead, writes eval/results_v2_test.json, and never lists misses:
// the tables are not tuned on that half.
// Usage: node scripts/eval-v2.mjs [--show | --test]   (after `npm run build`)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, keyword, scoreMetrics, toLegacyIds } from '../dist/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const evalDir = resolve(here, '../../../eval');
const split = process.argv.includes('--test') ? 'test' : 'dev';
const labels = JSON.parse(readFileSync(resolve(evalDir, 'labels.json'), 'utf8')).filter((r) => r.split === split);

const v2 = (declareRefinedOils) => (t) => toLegacyIds(analyze(t, { market: 'US', declareRefinedOils }).allergens);
const out = {
  may_contain_rules_v2: scoreMetrics(labels, v2(false), keyword),
  may_contain_rules_v2_declare_refined_oils: scoreMetrics(labels, v2(true), keyword),
};
writeFileSync(resolve(evalDir, `results_v2_${split}.json`), `${JSON.stringify(out, null, 1)}\n`);
console.log(JSON.stringify(out, null, 1));

if (split === 'dev' && process.argv.includes('--show')) {
  const detect = v2(false);
  for (const r of labels) {
    const pred = detect(r.ingredients);
    const truth = new Set(r.truth);
    for (const a of truth) if (!pred.has(a)) console.log('MISS ', a.padEnd(9), r.ingredients.slice(0, 220));
    for (const a of pred) if (!truth.has(a)) {
      const hits = analyze(r.ingredients, { market: 'US' }).hits.filter((h) => toLegacyIds([h.allergen]).has(a));
      console.log('EXTRA', a.padEnd(9), hits.map((h) => h.matched_text).join(' | '), '::', r.ingredients.slice(0, 160));
    }
  }
}
