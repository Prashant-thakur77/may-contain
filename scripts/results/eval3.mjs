// Eval 3 (the model alone) for the Results page and the README. Numbers come only from the results
// files: eval/results/eval3_llm_baseline.json, plus the frozen swap results for the baselines.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const evalDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'eval');
const frozenSwap = (seed) => JSON.parse(readFileSync(join(evalDir, `results_swap_seed${seed}.json`), 'utf8'));
const seedsOf = (d) => Object.keys(d.swaps.per_seed);

export function card(d, { pct, num }) {
  const c = d.comparison.test_half;
  const h = d.haiku.mean;
  const s = d.sonnet;
  const sw = d.swaps.per_seed;
  const seeds = seedsOf(d);
  const per = (f) => seeds.map((k) => f(sw[k])).join(' / ');
  return {
    title: 'The model alone: Claude asked directly for the allergens',
    lede: `The same ${d.n_labels.toLocaleString('en-US')} test labels, sent to ${d.models.main} (3 runs) and ${d.models.larger} (1 run) with the question "which of the 9 US allergens does this list contain?". Temperature 0.`,
    tables: [
      {
        caption: 'Test half',
        columns: ['', 'Keyword list', 'May Contain rules', `${d.models.main} (mean of 3)`, d.models.larger],
        rows: [
          ['Declared allergens found', pct(c.keyword_baseline.recall), pct(c.may_contain_rules.recall), pct(h.recall.mean), pct(s.recall)],
          ['Hidden-name allergens found (of 191)', String(c.keyword_baseline.hard_found), String(c.may_contain_rules.hard_found), num(h.hard_found.mean), String(s.hard_found)],
          ['Extra flags per 100 labels', num(c.keyword_baseline.extra_per_100), num(c.may_contain_rules.extra_per_100), num(h.extra_per_100.mean), num(s.extra_per_100)],
          ['… without refined-oil flags', num(c.keyword_baseline.extra_per_100_excluding_refined_oil), num(c.may_contain_rules.extra_per_100_excluding_refined_oil), num(h.extra_per_100_excluding_refined_oil.mean), num(s.extra_per_100_excluding_refined_oil)],
          ['Labels with a different answer across identical runs', '0', '0', pct(d.haiku.disagreement.share), '1 run'],
          ['Cost per 1,000 labels', '$0', '$0', `$${num(d.cost.haiku_usd_per_1000_labels, 2)}`, `$${num(d.cost.sonnet_usd_per_1000_labels, 2)}`],
        ],
      },
      {
        caption: `Supplier-change swap test, seeds ${seeds.join(' / ')} (${d.models.main}, 1 run per seed)`,
        columns: ['', 'Keyword list', 'May Contain rules', d.models.main],
        rows: [
          ['New allergen caught', seeds.map((k) => pct(frozenSwap(k).keyword_baseline.catch_rate)).join(' / '), seeds.map((k) => pct(frozenSwap(k).may_contain_rules.catch_rate)).join(' / '), per((x) => pct(x.catch_rate))],
          ['Hidden-name changes caught', seeds.map((k) => String(frozenSwap(k).keyword_baseline.hard_caught)).join(' / '), seeds.map((k) => String(frozenSwap(k).may_contain_rules.hard_caught)).join(' / '), per((x) => String(x.hard_caught))],
          ['Other allergens wrongly reported', seeds.map((k) => String(frozenSwap(k).keyword_baseline.other_allergens_reported)).join(' / '), seeds.map((k) => String(frozenSwap(k).may_contain_rules.other_allergens_reported)).join(' / '), per((x) => String(x.other_allergens_reported))],
        ],
      },
    ],
    notes: [
      `On recall the model alone matches or beats the rules. Most of its extra flags (${num(h.extra_flags_from_refined_oil_only.mean, 0)} of ${num(h.extra_flags.mean, 0)}) are soy from refined soybean oil, which US law exempts.`,
      `It is worse at the job May Contain does: noticing what a supplier change adds. Most misses are allergens it had already flagged on the unchanged label, so they never look new.`,
      `Across three identical runs, ${d.haiku.disagreement.labels_with_different_allergen_sets} of ${d.n_labels} labels got a different answer, ${d.haiku.disagreement.declared_allergen_flips} of them on a declared allergen. The rules give the same answer every time and cite a source for each hit.`,
      `Prices: Forge LLM pricing page, checked ${d.cost.source.checked}.`,
    ],
    source: 'eval/eval3_llm.py · eval/eval3_score.py · eval/results/eval3_llm_baseline.json',
  };
}

export function readme(d, { pct }) {
  const h = d.haiku.mean;
  const sw = d.swaps.per_seed;
  const rates = seedsOf(d).map((k) => sw[k].catch_rate);
  const lo = Math.min(...rates), hi = Math.max(...rates);
  return {
    llm_model: d.models.main,
    llm_recall: pct(h.recall.mean),
    llm_sonnet_recall: pct(d.sonnet.recall),
    llm_extra: h.extra_per_100.mean.toFixed(1),
    llm_extra_no_oil: h.extra_per_100_excluding_refined_oil.mean.toFixed(1),
    llm_swap_caught: lo === hi ? pct(lo) : `${pct(lo)} to ${pct(hi)}`,
    llm_disagree_labels: String(d.haiku.disagreement.labels_with_different_allergen_sets),
    llm_disagree_share: pct(d.haiku.disagreement.share),
    llm_cost_1000: `$${d.cost.haiku_usd_per_1000_labels.toFixed(2)}`,
  };
}
