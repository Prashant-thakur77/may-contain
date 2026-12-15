// Eval 4 (reading supplier notes) for the Results page and the README. Numbers come only from
// eval/results/eval4_extraction.json, written by eval/eval4_extraction.ts from the recorded cassettes.

const FIELDS = [
  ['supplier', 'Supplier'],
  ['item_code', 'Item code'],
  ['old_ingredient', 'Old ingredient'],
  ['new_ingredient', 'New ingredient'],
  ['effective_date', 'Effective date'],
];

const haikuRuns = (d) => Object.keys(d.per_extractor).filter((k) => k.startsWith('haiku_run')).sort();
const range = (xs, f = String) => {
  const lo = Math.min(...xs), hi = Math.max(...xs);
  return lo === hi ? f(lo) : `${f(lo)} to ${f(hi)}`;
};

export function card(d, { num }) {
  const t = (k) => d.per_extractor[k].test;
  const runs = haikuRuns(d);
  const n = t('pattern').notes;
  const cols = ['', 'Pattern reader (fallback)', ...runs.map((k, i) => `${d.models.haiku} run ${i + 1}`), 'As the app routes it'];
  const keys = ['pattern', ...runs, 'app_run1'].filter((k) => d.per_extractor[k]);
  const row = (label, f) => [label, ...keys.map((k) => f(t(k)))];
  const rr = d.repeat_runs.test;
  return {
    title: 'Reading supplier notes: fields, quote check and hold decision',
    lede: `${d.counts.notes} synthetic supplier notes for the demo catalog (${d.counts.by_kind.clear} clear, ${d.counts.by_kind.messy} messy, ${d.counts.by_kind.harmless} harmless), labelled by hand. ${n} are held out as the test split. Each note goes through the reader, the quote check and the rules, and the products held are compared with the label.`,
    tables: [
      {
        caption: `Test split, ${n} notes`,
        columns: cols,
        rows: [
          row('Hold decision correct', (m) => `${m.decision.correct} / ${m.notes}`),
          row('Notes that should hold and did', (m) => `${m.decision.correctly_held} / ${m.decision.notes_expected_to_hold}`),
          row('Harmless notes wrongly held', (m) => `${m.decision.harmless_wrongly_held} / ${m.decision.harmless_notes}`),
          row('Fields not in the note that reached the panel', (m) => String(m.hallucinated_fields_reaching_panel)),
          row('Fields dropped by the quote check', (m) => String(m.fields_failed_quote_check)),
          row('All five labelled fields exact', (m) => `${m.notes_all_five_fields_exact} / ${m.notes}`),
          row('Time per note, median / 95th percentile', (m) => (m.latency_ms.p50 < 50 ? 'under 0.1 s' : `${num(m.latency_ms.p50 / 1000)} s / ${num(m.latency_ms.p95 / 1000)} s`)),
        ],
      },
      {
        caption: 'Exact match by field (test split)',
        columns: cols,
        rows: FIELDS.map(([f, label]) => row(label, (m) => `${num(m.fields[f].exact_match_pct)}%`)),
      },
    ],
    notes: [
      `Across ${rr.runs} identical runs, ${rr.notes_with_hold_decision_disagreement} of ${rr.notes} test notes got a different hold decision at least once. Most field differences are the supplier written with or without a department name, which does not change which item is matched.`,
      ...(d.pipeline_findings?.length
        ? [`The first recording found ${d.pipeline_findings.length} problems in the pipeline; ${d.pipeline_findings.filter((f) => f.status === 'fixed').length} are fixed and these numbers are from a new recording. Still open: ${d.pipeline_findings.filter((f) => f.status !== 'fixed').map((f) => f.finding).join(' ')}`]
        : []),
      'The quote check keeps any field whose words are not in the note away from the panel and the rules. Allergens are never asked of the model: they come from the rules on the quoted ingredient words.',
      `The app reads notes over 2,000 characters with ${d.models.sonnet} and falls back to the pattern reader if the model call fails; the last column shows that routing.`,
      'The notes were written and labelled by one person for a fictional catalog. Inter-annotator agreement was not measured, and real supplier mail may be harder.',
    ],
    source: 'eval/eval4_extraction.ts · eval/eval4_record.ts · eval/results/eval4_extraction.json · eval/results/eval4_failures.md',
  };
}

export function readme(d) {
  const num = (x) => Number(x).toFixed(1);
  const t = (k) => d.per_extractor[k].test;
  const runs = haikuRuns(d);
  const n = t('pattern').notes;
  return {
    e4_notes: String(d.counts.notes),
    e4_test: String(n),
    e4_haiku_correct: range(runs.map((k) => t(k).decision.correct)),
    e4_app_correct: String(t('app_run1').decision.correct),
    e4_pattern_correct: String(t('pattern').decision.correct),
    e4_halluc: String(Math.max(...['pattern', ...runs, 'app_run1'].map((k) => t(k).hallucinated_fields_reaching_panel))),
    e4_harmless_held: range(runs.map((k) => t(k).decision.harmless_wrongly_held)),
    e4_harmless_n: String(t('pattern').decision.harmless_notes),
    e4_repeat_decision: String(d.repeat_runs.test.notes_with_hold_decision_disagreement),
    e4_p50: `${num(t(runs[0]).latency_ms.p50 / 1000)} s`,
    e4_fields: range(runs.map((k) => t(k).fields_produced)),
    e4_quote_dropped: range(runs.map((k) => t(k).fields_failed_quote_check)),
  };
}
