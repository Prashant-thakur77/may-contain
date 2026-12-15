// Builds src/resolvers/optional-results.json for the Results page from eval/results/*.json.
// Every number on the page comes from those files; this script only picks and arranges them.
// Run: node scripts/collect-results.mjs   (also run by `npm run results`)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const R = (f) => join(root, 'eval', 'results', f);
const load = (f) => (existsSync(R(f)) ? JSON.parse(readFileSync(R(f), 'utf8')) : null);
const pct = (x, d = 1) => (x === null || x === undefined ? '–' : `${(x * 100).toFixed(d)}%`);
const num = (x, d = 1) => (x === null || x === undefined ? '–' : Number(x).toFixed(d));
const frac = (a, b) => `${a} / ${b}`;

const out = {};

// Eval 3: the model alone
const e3 = load('eval3_llm_baseline.json');
const cardModule = async (f) => (existsSync(join(root, 'scripts', 'results', f)) ? import(`./results/${f}`) : null);
if (e3 && (await cardModule('eval3.mjs'))) out.llm_baseline = (await cardModule('eval3.mjs')).card(e3, { pct, num, frac });

// Eval 4: extraction
const e4 = load('eval4_extraction.json');
if (e4 && (await cardModule('eval4.mjs'))) out.extraction = (await cardModule('eval4.mjs')).card(e4, { pct, num, frac });

// Eval 5: recall replay
const e5 = load('eval5_recalls.json');
if (e5) {
  const c = e5.counts.query_used;
  const why = c.would_not_hold_by_reason ?? {};
  const label = { no_ingredient_named: 'The reason names no ingredient', possible_presence_only: 'Possible presence only (cross-contact)', supplier_mix_up: 'Supplier shipped a different product' };
  out.replay = {
    title: 'Recall replay: FDA undeclared-allergen recalls that name a supplier',
    lede: `${c.events} recall events from openFDA (query fetched ${e5.source.fetched_at.slice(0, 10)}). For each, a note saying what the recall reason says was run through the pipeline. Small numbers, so read the table, not a rate.`,
    tables: [
      {
        caption: 'What the pipeline would do',
        columns: ['Outcome', 'Events'],
        rows: [
          ['Events found', String(c.events)],
          ['A supplier note could be written from the reason', String(c.note_written)],
          ['Would hold (new allergen found)', String(c.would_hold)],
          ['Would hold as unknown', String(c.would_hold_unknown)],
          ['Would not hold', String(c.would_not_hold)],
          ...Object.entries(why).map(([k, v]) => [`… ${label[k] ?? k}`, String(v)]),
        ],
      },
    ],
    notes: e5.caveats,
    source: 'eval/eval5_recalls.ts · eval/results/eval5_recalls.json',
  };
}

// Eval 6: packet check (synthetic until real photos exist)
const e6 = load('eval6_packets.json') ?? load('eval6_packets_synthetic.json');
if (e6) {
  const s = e6.summary;
  const name = { flat: 'Flat', curved: 'Curved', low_light: 'Low light' };
  const rowFor = (label, x) => [
    label,
    String(x.photos),
    frac(x.barcode.read_correctly, x.barcode.with_barcode_in_truth),
    num(x.ocr.cer_panel_median, 3),
    frac(x.ocr.gate_passed, x.photos),
    `${x.verdict_app_flow.same} / ${x.verdict_app_flow.grey_no_verdict} / ${x.verdict_app_flow.different} / ${x.verdict_app_flow.unsafe_different}`,
  ];
  out.packet = {
    title: e6.kind === 'real' ? 'Packet check on real packets' : 'Packet check on synthetic packet renders',
    lede: e6.kind === 'real' ? 'Photos of real packets against hand transcriptions.' : e6.warning,
    tables: [
      {
        caption: 'By condition (verdict: same as the transcription / no verdict shown / different / unsafe)',
        columns: ['Condition', 'Images', 'Barcode read', 'Panel character error (median)', 'Passed the readability check', 'Verdict'],
        rows: [
          ...Object.entries(s.by_condition).map(([k, x]) => rowFor(k.split('+').map((p) => name[p.trim()] ?? p.trim().replace(/_/g, ' ')).join(' + '), x)),
          rowFor('All', s.overall),
        ],
      },
    ],
    notes: (e6.problems ?? []).map((p) => (typeof p === 'string' ? p : p.text ?? JSON.stringify(p))).slice(0, 6),
    source: 'eval/eval6_packets/run.mjs · eval/results/eval6_packets*.json',
  };
}

// Ablation: one part of the frozen rules switched off at a time
const abl = load('ablation.json');
if (abl) {
  const range = (r, f) => (r[0] === r[1] ? f(r[0]) : `${f(r[0])} to ${f(r[1])}`);
  out.ablation = {
    title: 'Ablation: what each part of the rules adds',
    lede: `Each row switches off one named part of the frozen rules (${abl.rules_sha1.slice(0, 8)}) and reruns the ${abl.test_labels.toLocaleString('en-US')} test labels and the swap test (seeds ${abl.swap_seeds.join(', ')}). Run ${abl.date}.`,
    tables: [
      {
        caption: 'Test half and swap test',
        columns: ['Variant', 'Declared found', 'Hidden names found', 'Extra flags per 100', 'Swap: new allergen caught', 'Swap: other allergens'],
        rows: abl.variants.map((v) => [
          v.name,
          pct(v.labels.recall),
          frac(v.labels.hard_found, v.labels.hard_declared),
          num(v.labels.extra_per_100),
          range(v.swap.caught_range, pct),
          range(v.swap.other_allergens_range, String),
        ]),
      },
    ],
    notes: [...abl.variants.map((v) => `${v.name}: ${v.what}`), abl.not_ablated],
    source: 'eval/ablation.py · eval/results/ablation.json',
  };
}

// Soak
const soak = load('soak.json');
if (soak) {
  const t = soak.seconds_send_to_final_stage;
  out.soak = {
    title: `Soak: ${soak.notes_sent} supplier notes through the full pipeline`,
    lede: soak.what,
    tables: [
      {
        caption: `Run ${soak.run}`,
        columns: ['Measure', 'Value'],
        rows: [
          ['Notes sent', String(soak.notes_sent)],
          ['Held / passed / needs input', `${soak.outcomes.held ?? 0} / ${soak.outcomes.passed ?? 0} / ${soak.outcomes.needs_input ?? 0}`],
          ['Identical notes processed twice', String(soak.notes_processed_twice ?? '–')],
          ['Duplicate holds', String(soak.duplicate_holds)],
          ['Outcome different from the one expected', `${soak.wrong_outcome} of ${(soak.outcomes.held ?? 0) + (soak.outcomes.passed ?? 0)}`],
          ['Model busy, waited and retried / read by the pattern reader', `${soak.model_busy_retried ?? '–'} / ${soak.read_by_pattern_reader ?? '–'}`],
          ['Errors', String(soak.errors)],
          ['Lost (never reached a final state)', String(soak.lost)],
          ['Seconds from send to final stage, p50 / p95', `${num(t.p50)} / ${num(t.p95)}`],
        ],
      },
    ],
    notes: soak.notes,
    source: 'eval/soak.py · eval/results/soak.json',
  };
}

writeFileSync(join(root, 'src', 'resolvers', 'optional-results.json'), JSON.stringify(out, null, 2) + '\n');
console.log('wrote src/resolvers/optional-results.json:', Object.keys(out).join(', ') || '(none)');
