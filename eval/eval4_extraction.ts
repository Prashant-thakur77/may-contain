// Eval 4: extraction accuracy, plus the "repeat runs" reliability check.
//
//   npx vite-node eval/eval4_extraction.ts
//
// Reads fixtures/notes (120 hand-labelled supplier notes) and the recorded model replies in
// eval/cassettes/eval4 (record them with eval/eval4_record.ts; this script makes no network calls).
// Extractors: the pattern reader (patternExtract), Haiku runs 1-3, Sonnet run 1 on the notes over 2,000
// characters, and "app_run1" (what the app would do: Haiku, Sonnet for long notes, pattern reader if the
// model fails). Every claim goes through the quote check and the pure pipeline, as in the app.
// Writes eval/results/eval4_extraction.json and eval/results/eval4_failures.md.
import { mkdirSync, writeFileSync, readdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import './eval4_noforge'; // must come before src/llm/extract
import { patternExtract } from '../src/llm/extract';
import { verifyClaim, norm } from '../src/pipeline/verify';
import type { ChangeClaim } from '../src/llm/schema';
import {
  loadLabels,
  noteText,
  goldClaim,
  runClaim,
  decide,
  sameHold,
  describeHold,
  readCassette,
  claimValues,
  unsupportedFields,
  compareField,
  predicted,
  toIsoDate,
  FIELDS,
  CASSETTES,
  RESULTS,
  sha1,
  type Label,
  type Decision,
  type Compare,
  type FieldName,
} from './eval4_lib';

const HAIKU = 'claude-haiku-5-5';
const SONNET = 'claude-sonnet-5-5';
const LONG = 2000;

interface Row {
  label: Label;
  note: string;
  ok: boolean; // extractor produced a claim (false: model error or no cassette)
  fallback: boolean; // app_run1 only: pattern reader used because the model failed
  error?: string;
  raw: ChangeClaim | null;
  verified: ChangeClaim | null;
  produced: number;
  verifiedCount: number;
  dropped: { path: string; value: string; quote: string; why: string }[];
  unsupported: { path: string; value: string }[];
  remoteMismatch: boolean; // the trigger's verified claim differs from the local quote check
  fields: Record<FieldName, { gold: string | null; pred: string | null; cmp: Compare }>;
  decision: Decision;
  ms: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
}

const labels = loadLabels();
const ALL = labels.labels;

function evaluate(l: Label, note: string, raw: ChangeClaim | null, extra: Partial<Row> = {}): Row {
  const empty: ChangeClaim = { changes: [], unclear: [] };
  const checked = verifyClaim(raw ?? empty, note);
  const fields = {} as Row['fields'];
  for (const f of FIELDS) {
    const gold = l[f];
    const pred = raw ? predicted(checked.claim, l, f) : null;
    fields[f] = { gold, pred, cmp: compareField(f, gold, pred) };
  }
  return {
    label: l,
    note,
    ok: !!raw,
    fallback: false,
    raw,
    verified: raw ? checked.claim : null,
    produced: raw ? claimValues(raw).length : 0,
    verifiedCount: checked.fields.length,
    dropped: checked.dropped,
    unsupported: unsupportedFields(checked.claim, note),
    remoteMismatch: false,
    fields,
    decision: decide(checked.claim),
    ms: null,
    tokensIn: null,
    tokensOut: null,
    ...extra,
  };
}

function fromCassette(l: Label, note: string, model: string, run: number, fallbackToPattern = false): Row | null {
  const c = readCassette(model, run, l.id);
  if (!c) return null;
  if (c.note_sha1 !== sha1(note)) throw new Error(`stale cassette ${model} run${run} ${l.id}: note text changed, re-record`);
  const u = c.response.usage ?? {};
  const meta = { ms: c.response.ms ?? null, tokensIn: u.input_tokens ?? u.prompt_tokens ?? null, tokensOut: u.output_tokens ?? u.completion_tokens ?? null };
  if (c.response.error || !c.response.raw) {
    if (fallbackToPattern) return { ...evaluate(l, note, patternExtract(note), meta), fallback: true, error: c.response.error };
    return { ...evaluate(l, note, null, meta), error: c.response.error ?? 'no claim' };
  }
  const row = evaluate(l, note, c.response.raw, meta);
  row.remoteMismatch = JSON.stringify(verifyClaim(c.response.raw, note).claim) !== JSON.stringify(c.response.claim);
  return row;
}

// ---------- build rows per extractor ----------

const extractors: Record<string, Row[]> = {};
extractors.pattern = ALL.map((l) => {
  const note = noteText(l);
  const t0 = performance.now();
  const raw = patternExtract(note);
  const ms = performance.now() - t0;
  return evaluate(l, note, raw, { ms });
});
const haikuRuns = [1, 2, 3].filter((r) => existsSync(join(CASSETTES, HAIKU, `run${r}`)));
for (const r of haikuRuns) extractors[`haiku_run${r}`] = ALL.map((l) => fromCassette(l, noteText(l), HAIKU, r)).filter((x): x is Row => !!x);
if (existsSync(join(CASSETTES, SONNET, 'run1'))) {
  extractors.sonnet_run1_long = ALL.filter((l) => noteText(l).length > LONG)
    .map((l) => fromCassette(l, noteText(l), SONNET, 1))
    .filter((x): x is Row => !!x);
}
if (haikuRuns.includes(1)) {
  extractors.app_run1 = ALL.map((l) => {
    const note = noteText(l);
    const model = note.length > LONG && existsSync(join(CASSETTES, SONNET, 'run1')) ? SONNET : HAIKU;
    return fromCassette(l, note, model, 1, true);
  }).filter((x): x is Row => !!x);
}

// ---------- metrics ----------

const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : null);
function quantile(xs: number[], q: number): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1));
  return Math.round(s[i] * 100) / 100;
}

function decisionCorrect(r: Row): boolean {
  const exp = r.label.expected_hold;
  if (exp.length) return r.decision.status === 'hold' && sameHold(r.decision.holds, exp);
  return r.decision.status === 'pass';
}

function metrics(rows: Row[], name: string) {
  const fieldStats: Record<string, any> = {};
  for (const f of FIELDS) {
    const c = { match: 0, contains: 0, miss: 0, extra: 0, both_null: 0 } as Record<Compare, number>;
    for (const r of rows) c[r.fields[f].cmp]++;
    const labelled = c.match + c.contains + c.miss;
    fieldStats[f] = {
      notes: rows.length,
      labelled,
      ...c,
      exact_match_pct: pct(c.match + c.both_null, rows.length),
      lenient_match_pct: pct(c.match + c.contains + c.both_null, rows.length),
      exact_on_labelled_pct: pct(c.match, labelled),
    };
  }
  const exactAll = FIELDS.reduce((s, f) => s + fieldStats[f].match + fieldStats[f].both_null, 0);
  const produced = rows.reduce((s, r) => s + r.produced, 0);
  const verified = rows.reduce((s, r) => s + r.verifiedCount, 0);
  const dropped = rows.flatMap((r) => r.dropped.map((d) => ({ id: r.label.id, ...d })));
  const unsupported = rows.flatMap((r) => r.unsupported.map((u) => ({ id: r.label.id, ...u })));
  const expHold = rows.filter((r) => r.label.expected_hold.length);
  const expPass = rows.filter((r) => !r.label.expected_hold.length);
  const harmless = rows.filter((r) => r.label.kind === 'harmless');
  const heldAny = (r: Row) => r.decision.holds.length > 0 || r.decision.confirm.length > 0;
  const productsOnly = (h: { product: string }[]) => h.map((x) => x.product).sort().join('|');
  const ms = rows.map((r) => r.ms).filter((x): x is number => typeof x === 'number');
  const tin = rows.map((r) => r.tokensIn).filter((x): x is number => typeof x === 'number');
  const tout = rows.map((r) => r.tokensOut).filter((x): x is number => typeof x === 'number');
  return {
    notes: rows.length,
    extraction_errors: rows.filter((r) => !r.ok || r.fallback).length,
    fallback_to_pattern: rows.filter((r) => r.fallback).length,
    fields: fieldStats,
    all_fields_exact_match_pct: pct(exactAll, rows.length * FIELDS.length),
    notes_all_five_fields_exact: rows.filter((r) => FIELDS.every((f) => ['match', 'both_null'].includes(r.fields[f].cmp))).length,
    fields_produced: produced,
    fields_quote_verified: verified,
    quote_verified_pct: pct(verified, produced),
    fields_failed_quote_check: dropped.length,
    failed_quote_check_by_reason: dropped.reduce((m: Record<string, number>, d) => ((m[d.why] = (m[d.why] ?? 0) + 1), m), {}),
    failed_quote_check_examples: dropped.slice(0, 12),
    hallucinated_fields_reaching_panel: unsupported.length,
    hallucinated_examples: unsupported.slice(0, 12),
    local_vs_trigger_quote_check_mismatches: rows.filter((r) => r.remoteMismatch).length,
    decision: {
      correct: rows.filter(decisionCorrect).length,
      correct_pct: pct(rows.filter(decisionCorrect).length, rows.length),
      notes_expected_to_hold: expHold.length,
      correctly_held: expHold.filter(decisionCorrect).length,
      held_right_products_wrong_allergens: expHold.filter((r) => !decisionCorrect(r) && r.decision.status === 'hold' && productsOnly(r.decision.holds) === productsOnly(r.label.expected_hold)).length,
      expected_hold_but_passed: expHold.filter((r) => r.decision.status === 'pass').length,
      expected_hold_but_needs_input: expHold.filter((r) => r.decision.status === 'needs_input').length,
      notes_expected_to_pass: expPass.length,
      correctly_passed: expPass.filter(decisionCorrect).length,
      expected_pass_but_held: expPass.filter(heldAny).length,
      expected_pass_but_needs_input: expPass.filter((r) => r.decision.status === 'needs_input').length,
      harmless_notes: harmless.length,
      harmless_wrongly_held: harmless.filter(heldAny).length,
      harmless_wrongly_held_ids: harmless.filter(heldAny).map((r) => r.label.id),
      harmless_needs_input: harmless.filter((r) => r.decision.status === 'needs_input').length,
      fuzzy_confirm_holds: rows.filter((r) => r.decision.confirm.length).length,
    },
    latency_ms: { p50: quantile(ms, 0.5), p95: quantile(ms, 0.95), n: ms.length, source: name === 'pattern' ? 'local function time' : 'extractText op time on the dev trigger (model call incl. any repair attempt, excludes network to the trigger)' },
    tokens: tin.length ? { input_total: tin.reduce((a, b) => a + b, 0), output_total: tout.reduce((a, b) => a + b, 0), input_mean: Math.round(tin.reduce((a, b) => a + b, 0) / tin.length), output_mean: Math.round(tout.reduce((a, b) => a + b, 0) / tout.length), n: tin.length } : null,
  };
}

const bySplit = (rows: Row[], s: 'dev' | 'test' | 'all') => (s === 'all' ? rows : rows.filter((r) => r.label.split === s));

const perExtractor: Record<string, any> = {};
for (const [name, rows] of Object.entries(extractors)) {
  perExtractor[name] = { test: metrics(bySplit(rows, 'test'), name), dev: metrics(bySplit(rows, 'dev'), name), all: metrics(rows, name) };
}

// ---------- repeat runs ----------

function repeatStats(split: 'dev' | 'test' | 'all') {
  if (haikuRuns.length < 2) return null;
  const runs = haikuRuns.map((r) => new Map(bySplit(extractors[`haiku_run${r}`], split).map((x) => [x.label.id, x])));
  const ids = [...runs[0].keys()].filter((id) => runs.every((m) => m.has(id)));
  const perField: Record<string, number> = {};
  const rawPerField: Record<string, number> = {};
  const fieldDisagreeNotes = new Set<string>();
  const decisionDisagree: { id: string; decisions: string[]; fields: string[] }[] = [];
  const kindDisagree: string[] = [];
  const claimDiffer: string[] = [];
  let correctnessFlips = 0;
  for (const id of ids) {
    const rs = runs.map((m) => m.get(id)!);
    const diffFields: string[] = [];
    for (const f of FIELDS) {
      const vals = rs.map((r) => (r.fields[f].pred == null ? '∅' : f === 'effective_date' ? toIsoDate(r.fields[f].pred) ?? norm(r.fields[f].pred!) : norm(r.fields[f].pred!)));
      if (new Set(vals).size > 1) {
        perField[f] = (perField[f] ?? 0) + 1;
        diffFields.push(f);
      }
      const rawVals = rs.map((r) => {
        const v = r.raw ? predicted(r.raw, r.label, f) : null;
        return v == null ? '∅' : norm(v);
      });
      if (new Set(rawVals).size > 1) rawPerField[f] = (rawPerField[f] ?? 0) + 1;
    }
    if (diffFields.length) fieldDisagreeNotes.add(id);
    const kinds = rs.map((r) => (r.verified?.changes ?? []).map((c) => c.kind).join(','));
    if (new Set(kinds).size > 1) kindDisagree.push(id);
    const whole = rs.map((r) => JSON.stringify(claimValues(r.verified ?? { changes: [], unclear: [] }).map((v) => [v.path, norm(v.value)])));
    if (new Set(whole).size > 1) claimDiffer.push(id);
    const ds = rs.map((r) => `${r.decision.status}: ${describeHold(r.decision.holds)}${r.decision.confirm.length ? ` + confirm ${r.decision.confirm.join(', ')}` : ''}`);
    if (new Set(ds).size > 1) decisionDisagree.push({ id, decisions: ds, fields: diffFields });
    const corr = rs.map(decisionCorrect);
    if (new Set(corr).size > 1) correctnessFlips++;
  }
  const reached = decisionDisagree.filter((d) => fieldDisagreeNotes.has(d.id)).length;
  return {
    runs: haikuRuns.length,
    notes: ids.length,
    notes_with_any_labelled_field_disagreement: fieldDisagreeNotes.size,
    labelled_field_disagreement_by_field_verified: perField,
    labelled_field_disagreement_by_field_raw: rawPerField,
    notes_with_any_verified_claim_difference: claimDiffer.length,
    notes_with_change_kind_disagreement: kindDisagree.length,
    notes_with_hold_decision_disagreement: decisionDisagree.length,
    field_disagreements_that_reached_the_hold_decision: reached,
    notes_whose_decision_correctness_flips: correctnessFlips,
    decision_disagreements: decisionDisagree,
    hallucinated_fields_reaching_panel_any_run: runs.reduce((s, m) => s + [...m.values()].reduce((t, r) => t + r.unsupported.length, 0), 0),
  };
}

// ---------- label cross-check (gold claim through the pure pipeline) ----------

const crosscheck = ALL.map((l) => {
  const note = noteText(l);
  const { checked, decision } = runClaim(goldClaim(l), note);
  const agree = l.expected_hold.length ? decision.status === 'hold' && sameHold(decision.holds, l.expected_hold) : decision.status === 'pass';
  return { id: l.id, agree, dropped: checked.dropped.length, expected: describeHold(l.expected_hold), pipeline: `${decision.status}: ${describeHold(decision.holds)}`, matched: decision.matched };
});
const CROSSCHECK_WHY: Record<string, string> = {
  n030: 'Label kept: walnut replaces pecan, and the printed line names only pecans. The rules engine treats tree nuts as one class (parseContainsLine maps PECANS to tree_nut), so a new tree nut on a label that already names a different tree nut is not held. FDA requires the specific nut to be named. Stage 6 (diff / Contains-line parsing).',
  n087: 'Label kept: the note calls the item "hulled sesame" with no code. Stage 5 needs an exact supplier+name match or a token sort ratio of at least 0.9; "hulled sesame" vs "Hulled sesame seeds" scores about 0.68, so nothing resolves and the change goes to needs_input. This fails safe (a coordinator must pick the item) but does not hold.',
};

// ---------- write results ----------

const cassetteTimes: number[] = [];
if (existsSync(CASSETTES))
  for (const m of readdirSync(CASSETTES))
    for (const r of readdirSync(join(CASSETTES, m)))
      for (const f of readdirSync(join(CASSETTES, m, r))) cassetteTimes.push(Date.parse(JSON.parse(readFileSync(join(CASSETTES, m, r, f), 'utf8')).recorded_at));

const results = {
  eval: 'Eval 4: extraction accuracy (supplier note -> fields -> quote check -> hold decision)',
  generated_at: new Date().toISOString(),
  script: 'eval/eval4_extraction.ts (replays eval/cassettes/eval4; recorder eval/eval4_record.ts)',
  counts: { notes: ALL.length, by_kind: labels.labels.reduce((m: Record<string, number>, l) => ((m[l.kind] = (m[l.kind] ?? 0) + 1), m), {}), dev: ALL.filter((l) => l.split === 'dev').length, test: ALL.filter((l) => l.split === 'test').length, over_2000_chars: ALL.filter((l) => noteText(l).length > LONG).map((l) => l.id) },
  split_rule: labels.split_rule,
  labellers: labels.labellers,
  models: { haiku: HAIKU, sonnet: SONNET, haiku_runs: haikuRuns.length, sonnet_notes: extractors.sonnet_run1_long?.length ?? 0 },
  recording: cassetteTimes.length ? { cassettes: cassetteTimes.length, first: new Date(Math.min(...cassetteTimes)).toISOString(), last: new Date(Math.max(...cassetteTimes)).toISOString() } : null,
  definitions: {
    field_exact_match: 'Per labelled field (supplier, item_code, old_ingredient, new_ingredient, effective_date) on the quote-checked claim, i.e. what reaches the panel. Equal after lower-casing, whitespace collapse and trailing punctuation; dates compared as ISO. A note where both label and prediction are empty counts as a match. The fields are read from the change whose item code equals the labelled code, else the first change that is not no_change.',
    lenient_match: 'As exact, but one value containing the other also counts (e.g. "Calder Ingredients QA" for "Calder Ingredients").',
    exact_on_labelled: 'Exact matches among notes where the label has a value.',
    quote_verified_pct: 'Fields whose quote is in the note and whose value is inside its quote, over all fields the extractor produced (all paths, including sub-ingredients).',
    hallucinated_fields_reaching_panel: 'Fields in the verified claim whose value is not a substring of the note after norm(). Must be 0 by construction.',
    decision: 'The pure pipeline (resolve -> apply -> evaluate, as in src/pipeline/process.ts) on the verified claim, for every product that uses the item. Correct = same products held for the same allergens (? = unknown part) as expected_hold; for expected_hold [] the change must resolve and pass (needs_input is not a pass). A hold only to confirm a fuzzy item match counts as held for harmless_wrongly_held but is ignored when comparing allergens.',
    harmless_wrongly_held: 'Harmless notes where at least one product was held (allergen, unknown, or fuzzy-match confirmation).',
    repeat_runs: 'Three Haiku runs on the same notes. A labelled field disagrees if its normalised value differs between runs. A disagreement reached the hold decision if the same note also got different hold decisions across runs.',
    latency: 'Model rows: the ms reported by the extractText op on the dev trigger (one model call, plus the repair call when the first reply does not validate). Pattern rows: local function time.',
  },
  per_extractor: perExtractor,
  repeat_runs: { test: repeatStats('test'), dev: repeatStats('dev'), all: repeatStats('all') },
  label_crosscheck: {
    method: 'A gold claim built from each label (each value as its own quote) is run through the same pure pipeline, and its decision is compared with the hand-reasoned expected_hold.',
    agree: crosscheck.filter((c) => c.agree).length,
    disagree: crosscheck.filter((c) => !c.agree).map((c) => ({ ...c, why: CROSSCHECK_WHY[c.id] ?? 'not yet explained' })),
  },
  notes: [
    'Single labeller (labellers: 1). The plan calls for two labellers and an agreement figure; inter-annotator agreement was NOT measured.',
    'The notes are synthetic, written for the fictional Hartwell Bakehouse catalog by the same person who labelled them, so they may be easier (or differently hard) than real supplier mail.',
    'expected_hold covers every product using the item, whether or not a print job is scheduled this week; the app only acts on open print jobs.',
    ...(crosscheck.some((c) => !c.agree) ? [`${crosscheck.filter((c) => !c.agree).length} label cross-check disagreements are kept (see label_crosscheck); they count against every extractor in the decision metrics.`] : ['The label cross-check agrees on every note: the gold claim from each label gives the hand-reasoned decision.']),
    'Haiku runs 1-3 are the default model on every note. The app reads notes over 2,000 characters with Sonnet; app_run1 reflects that routing (and the pattern-reader fallback when a model call failed).',
    'Repeat runs: field disagreements are counted on the quote-checked claim; a disagreement "reached the decision" when the same note also got different hold decisions across runs. Each miss is listed in eval4_failures.md.',
  ],
  // Found by the first recording (14 Dec 2026, earlier prompt) or by this one, and fixed (the numbers above
  // come from this recording and the fixed code), or still open.
  pipeline_findings: [
    { stage: '3 extract (prompt)', ids: ['n013', 'n026', 'n040', 'n053', 'n057', 'n067', 'n070'], status: 'fixed', finding: 'A compound named in one sentence and broken down in the next ("replacing X with egg mix. Egg mix: whole eggs, whey protein concentrate.") often came back with no new_sub_ingredients, so the note passed with nothing held.', fix: 'The prompt asks for the breakdown on every kind of change, including when it is in a later sentence, and stage 3b (src/pipeline/complete.ts) fills a missing breakdown from the note itself, each part quoted.' },
    { stage: '6 diff (rules)', ids: ['n013', 'n026', 'n040', 'n053', 'n057', 'n067', 'n070'], status: 'fixed', finding: 'A new compound ingredient (margarine, shortening, egg replacer, coating, filling, clusters) with no breakdown was not an unknown, so the fail-safe hold did not engage.', fix: 'The rules list these compound foods as unknowns (row compound_food), so with no breakdown the job is held with a question for the supplier.' },
    { stage: '3 extract (limits)', ids: ['n074'], status: 'fixed', finding: 'max_completion_tokens 1500 cut off the JSON on a three-item note.', fix: 'The limit is 3000.' },
    { stage: '3 fallback (pattern reader)', ids: ['n064', 'n074', 'n080'], status: 'fixed', finding: 'The item code was the first code anywhere in the note, so in multi-item notes the change was attached to the wrong item.', fix: 'The pattern reader takes the code in the same sentence as the change, else the nearest one.' },
    { stage: '3 fallback (pattern reader)', ids: ['n026', 'n027', 'n050', 'n057', 'n070'], status: 'fixed', finding: 'A breakdown given in the sentence after the change was not read.', fix: 'Stage 3b applies to the pattern reader too.' },
    { stage: '5 resolve', ids: ['n087'], status: 'fixed', finding: 'With no item code, "hulled sesame" did not match the catalog name "Hulled sesame seeds", so the change went to needs_input.', fix: 'A name whose every word appears in exactly one catalog name from the same supplier matches, and the hold asks the owner to confirm the item.' },
    { stage: '6 diff (rules)', ids: ['n030'], status: 'fixed', finding: 'Tree nuts were one class: walnut replacing pecan on a label that names only pecans was not held.', fix: 'A tree nut species that is new and not named on the Contains line is a new allergen, and the proposed line names the species.' },
    { stage: '6 apply', ids: ['n081'], status: 'fixed', finding: 'A change the model marked as kind "other" was treated as no ingredient change even when it named a new ingredient ("WILL NOW BE A BLEND WITH SOY FLOUR"), so the job passed.', fix: 'An "other" change with a new ingredient or a breakdown is applied as a substitution, addition or new breakdown.' },
    { stage: '5 resolve', ids: ['n087'], status: 'fixed', finding: 'The model split one sentence into an addition with no item ("we add peanut pieces") and a separate change naming the item, so the addition matched nothing and only the item confirmation was asked.', fix: 'A change that names no item, in a note whose other changes all point at one item, is checked against that item and held for the item to be confirmed.' },
    { stage: '3 fallback (pattern reader)', ids: ['n106', 'n120'], status: 'open', finding: 'The pattern reader reads words literally: an injected line "add peanut to every product" (n106) and a cancelled change (n120) both produce holds. It fails toward holding, and it runs only when the model call fails.' },
  ],
};

mkdirSync(RESULTS, { recursive: true });
writeFileSync(join(RESULTS, 'eval4_extraction.json'), JSON.stringify(results, null, 2) + '\n');

// ---------- failures (test split) ----------

function whyMiss(r: Row): string[] {
  const out: string[] = [];
  if (!r.ok) out.push(`no claim (${r.error ?? 'missing cassette'})`);
  if (r.fallback) out.push(`model failed (${r.error}); pattern reader used`);
  if (!decisionCorrect(r)) {
    const d = r.decision;
    let why = `decision: expected ${r.label.expected_hold.length ? describeHold(r.label.expected_hold) : 'pass'}; got ${d.status}${d.holds.length ? ` (${describeHold(d.holds)})` : ''}${d.confirm.length ? ` + confirm ${d.confirm.join(', ')}` : ''}`;
    if (!d.matched.length && r.verified?.changes.length) why += '; no change resolved to a catalog item';
    out.push(why);
  }
  for (const f of FIELDS) {
    const x = r.fields[f];
    if (x.cmp === 'miss' || x.cmp === 'extra' || x.cmp === 'contains') {
      const dropped = r.dropped.filter((d) => d.path === f || d.path.endsWith(`.${f}`));
      out.push(`${f}: expected ${x.gold == null ? '∅' : JSON.stringify(x.gold)}, got ${x.pred == null ? '∅' : JSON.stringify(x.pred)}${x.cmp === 'contains' ? ' (lenient match only)' : ''}${dropped.length && !x.pred ? ` [dropped by quote check: ${dropped.map((d) => `${JSON.stringify(d.value)} ${d.why}`).join('; ')}]` : ''}`);
    }
  }
  return out;
}

const md: string[] = [];
md.push('# Eval 4 failures (test split)', '', `Generated by \`eval/eval4_extraction.ts\` at ${results.generated_at}. One line per miss: the hold decision first, then each labelled field that is wrong (\`∅\` = empty). "Lenient match only" means one value contains the other.`, '');
md.push('Label cross-check disagreements (count against every extractor):', '');
for (const c of results.label_crosscheck.disagree) md.push(`- **${c.id}**: expected ${c.expected}; pipeline on the gold claim gives ${c.pipeline}. ${c.why}`);
md.push('');
for (const name of Object.keys(extractors)) {
  const rows = bySplit(extractors[name], 'test');
  const misses = rows.map((r) => ({ r, why: whyMiss(r) })).filter((x) => x.why.length);
  const m = perExtractor[name].test;
  md.push(`## ${name}`, '', `${rows.length} test notes; decision correct ${m.decision.correct}/${rows.length}; all five fields exact on ${m.notes_all_five_fields_exact}/${rows.length}; harmless wrongly held ${m.decision.harmless_wrongly_held}; hallucinated fields reaching the panel ${m.hallucinated_fields_reaching_panel}.`, '');
  for (const { r, why } of misses) md.push(`- **${r.label.id}** (${r.label.kind}): ${why.join('; ')}`);
  md.push('');
}
writeFileSync(join(RESULTS, 'eval4_failures.md'), md.join('\n'));

// ---------- console summary ----------

const line = (name: string, m: any) =>
  `${name.padEnd(17)} n=${String(m.notes).padStart(3)} fields exact ${FIELDS.map((f) => `${f.replace('_ingredient', '').replace('effective_', '')} ${m.fields[f].exact_match_pct}`).join(' ')} | quote-ok ${m.quote_verified_pct}% dropped ${m.fields_failed_quote_check} | halluc ${m.hallucinated_fields_reaching_panel} | decision ${m.decision.correct}/${m.notes} held ${m.decision.correctly_held}/${m.decision.notes_expected_to_hold} harmless-held ${m.decision.harmless_wrongly_held} | p50 ${m.latency_ms.p50} p95 ${m.latency_ms.p95}`;
for (const s of ['test', 'dev'] as const) {
  console.log(`--- ${s} ---`);
  for (const [name, v] of Object.entries(perExtractor)) console.log(line(name, v[s]));
  const rs = results.repeat_runs[s];
  if (rs) console.log(`repeat runs: ${rs.notes_with_any_labelled_field_disagreement}/${rs.notes} notes with a field disagreement, ${rs.notes_with_hold_decision_disagreement} with a decision disagreement, ${rs.field_disagreements_that_reached_the_hold_decision} reached the decision`);
}
console.log(`label cross-check: ${results.label_crosscheck.agree}/${ALL.length} agree`);
