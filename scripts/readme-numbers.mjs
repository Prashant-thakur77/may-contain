// Fills every number in README.md from the committed results files.
// A number in the README sits between <!-- n:key --> and <!-- /n -->; this script rewrites the text
// between the markers. Unknown keys fail the run, so a number can't be typed by hand and forgotten.
// Run: node scripts/readme-numbers.mjs [--check]   (--check exits 1 if the README is out of date)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const j = (p) => (existsSync(join(root, p)) ? JSON.parse(readFileSync(join(root, p), 'utf8')) : null);
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const int = (x) => Number(x).toLocaleString('en-US');

const test = j('eval/results_test.json');
const seeds = [7, 11, 23].map((s) => j(`eval/results_swap_seed${s}.json`));
const kw = test.keyword_baseline;
const mc = test.may_contain_rules;
const ro = test.may_contain_rules_declare_refined_oils;
const range = (xs, f) => {
  const v = xs.map(f);
  const lo = Math.min(...v), hi = Math.max(...v);
  return [lo, hi];
};
const rangePct = (xs, f) => {
  const [lo, hi] = range(xs, f);
  return lo === hi ? pct(lo) : `${pct(lo)} to ${pct(hi)}`;
};
const rangeInt = (xs, f) => {
  const [lo, hi] = range(xs, f);
  return lo === hi ? String(lo) : `${lo} to ${hi}`;
};

const V = {
  test_labels: int(mc.products),
  test_declared: int(mc.declared),
  kw_found: int(kw.found),
  kw_recall: pct(kw.recall),
  mc_found: int(mc.found),
  mc_recall: pct(mc.recall),
  mc_missed: String(mc.missed),
  ro_recall: pct(ro.recall),
  ro_missed: String(ro.missed),
  hard_declared: String(mc.hard_declared),
  kw_hard_found: String(kw.hard_found),
  mc_hard_found: String(mc.hard_found),
  kw_extra: String(kw.extra_per_100),
  mc_extra: String(mc.extra_per_100),
  ro_extra: String(ro.extra_per_100),
  mc_missed_soy: String(mc.missed_by_allergen.soy ?? 0),
  swap_kw_caught: rangePct(seeds, (s) => s.keyword_baseline.catch_rate),
  swap_mc_caught: rangePct(seeds, (s) => s.may_contain_rules.catch_rate),
  swap_kw_other: rangeInt(seeds, (s) => s.keyword_baseline.other_allergens_reported),
  swap_mc_other: rangeInt(seeds, (s) => s.may_contain_rules.other_allergens_reported),
  rules_sha1: readFileSync(join(root, 'eval', 'rules.frozen.sha1'), 'utf8').trim().split(/\s+/)[0].slice(0, 8),
};

const e5 = j('eval/results/eval5_recalls.json');
if (e5) {
  const c = e5.counts.query_used;
  Object.assign(V, { recall_events: String(c.events), recall_notes: String(c.note_written), recall_held: String(c.would_hold), recall_not_held: String(c.would_not_hold), recall_no_ingredient: String(c.would_not_hold_by_reason?.no_ingredient_named ?? 0) });
}
const e6 = j('eval/results/eval6_packets.json') ?? j('eval/results/eval6_packets_synthetic.json');
if (e6) {
  const o = e6.summary.overall;
  const f = e6.summary.by_condition.flat;
  Object.assign(V, {
    packet_kind: e6.kind === 'real' ? 'photos of real packets' : 'synthetic renders (real photos pending)',
    packet_images: String(o.photos),
    packet_unsafe: String(o.verdict_app_flow.unsafe_different),
    packet_flat_same: `${f.verdict_app_flow.same} of ${f.photos}`,
    packet_grey: String(o.verdict_app_flow.grey_no_verdict),
  });
}
const soak = j('eval/results/soak.json');
if (soak) {
  Object.assign(V, {
    soak_notes: String(soak.notes_sent),
    soak_p50: String(soak.seconds_send_to_final_stage.p50),
    soak_p95: String(soak.seconds_send_to_final_stage.p95),
    soak_errors: String(soak.errors),
    soak_lost: String(soak.lost),
    soak_dup_holds: String(soak.duplicate_holds),
    soak_twice: String(soak.notes_processed_twice ?? 0),
    soak_wrong: String(soak.wrong_outcome),
    soak_fallback: String(soak.read_by_pattern_reader ?? 0),
  });
}
for (const [f, mod] of [['eval/results/eval3_llm_baseline.json', 'eval3'], ['eval/results/eval4_extraction.json', 'eval4']]) {
  const data = j(f);
  const m = join(root, 'scripts', 'results', `${mod}.mjs`);
  if (data && existsSync(m)) Object.assign(V, (await import(m)).readme(data, { pct, int }));
}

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
