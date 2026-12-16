// Every published number (README and website) computed from the committed results files in eval/.
// Nothing here is typed by hand: each value is read or derived from a results file.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const int = (x) => Number(x).toLocaleString('en-US');

export async function numbers(root = defaultRoot) {
const j = (p) => (existsSync(join(root, p)) ? JSON.parse(readFileSync(join(root, p), 'utf8')) : null);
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

// The rule tables the app runs (packages/rules), scored once on the same test half.
const v2 = j('eval/results_v2_test.json');
if (v2) {
  const a = v2.may_contain_rules_v2, b = v2.may_contain_rules_v2_declare_refined_oils;
  Object.assign(V, {
    v2_found: int(a.found), v2_recall: pct(a.recall), v2_missed: String(a.missed), v2_extra: String(a.extra_per_100), v2_hard_found: String(a.hard_found),
    v2_ro_recall: pct(b.recall), v2_ro_missed: String(b.missed), v2_ro_extra: String(b.extra_per_100),
  });
}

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
    packet_kind: e6.kind === 'real' ? 'photos of real packets' : 'synthetic renders of the demo packets',
    packet_images: String(o.photos),
    packet_unsafe: String(o.verdict_app_flow.unsafe_different),
    packet_flat_same: `${f.verdict_app_flow.same} of ${f.photos}`,
    packet_grey: String(o.verdict_app_flow.grey_no_verdict),
  });
}
// Eval 8, real packet photos. photo_*: the dev set (the 45 photos the fixes were made on), current pipeline;
// photo_dev_before_*: the dev set as first published, before the fixes; photo_ho_*: the held-out set, chosen
// after the panel search was committed and run once (the numbers to quote); photo_ho_prev_*: the same photos read
// by the 2.2.0 reader.
const e8 = j('eval/results/eval8_real_photos.json');
const photoKeys = (prefix, s) => ({
  [`${prefix}_n`]: String(s.photos),
  [`${prefix}_verdicts`]: String(s.verdict_shown),
  [`${prefix}_grey`]: String(s.grey_no_verdict),
  [`${prefix}_same`]: `${s.shown_exact_match} of ${s.verdict_shown}`,
  [`${prefix}_unsafe`]: String(s.shown_with_missed_allergen),
  [`${prefix}_unsafe_ref`]: String(s.shown_with_missed_allergen_reference_errors),
  [`${prefix}_unsafe_ocr`]: String(s.shown_with_missed_allergen_excluding_reference_errors),
  [`${prefix}_extra`]: String(s.shown_with_extra_allergen),
  [`${prefix}_found`]: `${s.reference_allergens_found_in_shown} of ${s.reference_allergens_in_shown}`,
});
const e8dev = e8?.sets ? e8.sets.dev?.summary : e8?.summary;
if (e8dev) Object.assign(V, photoKeys('photo', e8dev));
const e8before = e8?.sets?.dev?.before?.summary_as_published;
if (e8before) Object.assign(V, photoKeys('photo_dev_before', e8before));
const e8ho = e8?.sets?.heldout2;
if (e8ho) Object.assign(V, photoKeys('photo_ho', e8ho.summary));
if (e8ho?.before) Object.assign(V, photoKeys('photo_ho_prev', e8ho.before.summary));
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
const abl = j('eval/results/ablation.json');
if (abl) {
  const a = Object.fromEntries(abl.variants.map((v) => [v.key, v]));
  const swapPct = (r) => (r[0] === r[1] ? pct(r[0]) : `${pct(r[0])} to ${pct(r[1])}`);
  const swapInt = (r) => (r[0] === r[1] ? String(r[0]) : `${r[0]} to ${r[1]}`);
  Object.assign(V, {
    abl_nohidden_recall: pct(a.no_hidden_names.labels.recall),
    abl_nohidden_swap: swapPct(a.no_hidden_names.swap.caught_range),
    abl_noexc_extra: a.no_exceptions.labels.extra_per_100.toFixed(1),
    abl_nobound_extra: a.no_word_boundaries.labels.extra_per_100.toFixed(1),
    abl_nobound_swap_other: swapInt(a.no_word_boundaries.swap.other_allergens_range),
  });
}
const e7 = j('eval/results/eval7_recall_study.json')?.summary;
if (e7) {
  const share = (n) => `${Math.round((n / e7.studied) * 100)}%`;
  Object.assign(V, {
    rs_records: int(e7.records),
    rs_events: int(e7.studied),
    rs_years: `${e7.first_year} to ${e7.last_year}`,
    rs_stated: int(e7.cause_stated),
    rs_stated_pct: `${e7.cause_stated_pct}%`,
    rs_supplier: String(e7.by_cause.supplier),
    rs_packaging: String(e7.by_cause.packaging_mixup),
    rs_label: String(e7.by_cause.label_omission),
    rs_recipe: String(e7.by_cause.recipe_change),
    rs_cross: String(e7.by_cause.cross_contact),
    rs_covered: int(e7.covered_of_stated),
    rs_milk: int(e7.allergens.milk),
    rs_milk_share: share(e7.allergens.milk),
    rs_audit_n: String(e7.audit?.sample ?? 0),
    rs_audit_agree: String(e7.audit?.agree ?? 0),
  });
}
for (const [f, mod] of [['eval/results/eval3_llm_baseline.json', 'eval3'], ['eval/results/eval4_extraction.json', 'eval4']]) {
  const data = j(f);
  const m = join(root, 'scripts', 'results', `${mod}.mjs`);
  if (data && existsSync(m)) Object.assign(V, (await import(m)).readme(data, { pct, int }));
}
return V;
}
