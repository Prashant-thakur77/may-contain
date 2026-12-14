// Eval 5: recall replay.
// For each openFDA food enforcement event whose reason for recall says "undeclared" and names a
// supplier or vendor, write the smallest supplier note the reason supports, run it through the same
// pure pipeline stages the app uses (pattern reader -> quote check -> resolve -> apply -> rules),
// and record whether the pipeline would have held the label.
//   npx vite-node eval/eval5_fetch_openfda.ts   (once; saves raw JSON under eval/data/openfda/)
//   npx vite-node -c eval/vite.eval.config.ts eval/eval5_recalls.ts   (offline; reads the saved JSON)
// Output: eval/results/eval5_recalls.json and eval/results/eval5_recalls.md
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, RULES_VERSION, type AllergenId } from '@may-contain/rules';
import { patternExtract } from '../src/llm/extract';
import { verifyClaim } from '../src/pipeline/verify';
import { resolveChanges, applyChange, evaluateProduct, allergenLabel, type IngredientLike } from '../src/pipeline/evaluate';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, 'data', 'openfda');
const resultsDir = join(here, 'results');

// ---------- the hand-written replay table ----------
//
// How each row was written (by reading reason_for_recall only, nothing else):
// - A note is written only when the reason names the supplied ingredient that carried the allergen
//   (the "carrier") or the component that brought it, AND says the allergen was present as a fact.
// - The note says no more than the reason: "we are adding <component> to <carrier>", or
//   "we are replacing <old> with <new>" when the reason names both. When the reason gives only the
//   allergen word (e.g. "milk in dark chocolate"), the component is that word.
// - A placeholder item code (ING-001) links the note to the one-ingredient recipe, the way a real
//   note's item code links it to the ingredient on file. It is not from the recall record.
// - No note is written when the reason names no ingredient, when it says only "may contain",
//   "potential" or "residue" (cross-contact, not a recipe change), or when it describes a mix-up
//   (the supplier shipped a different product). Nothing is invented for these rows.

type NoNoteWhy = 'no_ingredient_named' | 'possible_presence_only' | 'supplier_mix_up';

interface NoteRow {
  note: true;
  allergens: AllergenId[]; // the undeclared allergen(s) the reason names
  cause: string; // what the reason says happened, in a few words
  carrier: string; // the supplied ingredient (or a generic name when the reason gives only the component)
  carrierLabel: string; // how that ingredient reads on the recipe before the change
  kind: 'add' | 'substitute';
  component: string; // what the reason says the carrier now contains (or the substitute)
  old?: string; // for substitute: what it replaced
  componentFrom: 'component named' | 'allergen word only';
  noteRealistic: string; // would a supplier plausibly have sent such a note?
}

interface NoNoteRow {
  note: false;
  allergens: AllergenId[];
  cause: string;
  why: NoNoteWhy;
  detail: string;
}

type Curated = NoteRow | NoNoteRow;

const CHEESE_PREMIX: NoteRow = {
  note: true,
  allergens: ['wheat'],
  cause: 'supplier used a wheat product instead of whey in the cheese premix (inadvertent)',
  carrier: 'cheese premix',
  carrierLabel: 'CHEESE PREMIX (WHEY)',
  kind: 'substitute',
  old: 'whey',
  component: 'a wheat product',
  componentFrom: 'component named',
  noteRealistic: 'No: an inadvertent supplier error, not a planned change. A note would exist only as a corrective notice after the fact.',
};

const DARK_CHOC_WAVE = (detail: string): NoNoteRow => ({
  note: false,
  allergens: ['milk'],
  cause: "follows a supplier's recall for undeclared milk",
  why: 'no_ingredient_named',
  detail,
});

const TABLE: Record<string, Curated> = {
  '62781': { note: false, allergens: ['milk'], cause: "supplier's recall in Canada of the finished cookies (the firm is a distributor)", why: 'no_ingredient_named', detail: 'The supplier recalled the finished product; no ingredient is named.' },
  '65618': { note: false, allergens: ['sulphite'], cause: 'supplier mixed dark chocolate strawberries (with sulfites) into dark chocolate cherries', why: 'supplier_mix_up', detail: 'A different product got into the pack; the recipe did not change. Sulfites are also not one of the nine US major allergens, so US rules would not flag them.' },
  '67644': CHEESE_PREMIX,
  '67573': CHEESE_PREMIX,
  '67642': CHEESE_PREMIX,
  '67676': CHEESE_PREMIX,
  '67670': CHEESE_PREMIX,
  '67683': CHEESE_PREMIX,
  '70139': { note: false, allergens: ['peanut'], cause: 'supplier said ingredients contained undeclared peanuts', why: 'no_ingredient_named', detail: '"ingredients used by the recalling firm" are not named.' },
  '72067': { note: false, allergens: ['peanut'], cause: 'one lot of cumin potentially produced with peanut protein', why: 'possible_presence_only', detail: 'Cumin is named, but only as "potentially been produced with" peanut protein: contamination of one lot, not a recipe change.' },
  '74024': { note: false, allergens: ['peanut'], cause: "may contain peanuts after a supplier's recall", why: 'no_ingredient_named', detail: 'No ingredient named, and only "may contain".' },
  '74407': { note: false, allergens: ['peanut'], cause: "potential for peanut after a supplier's recall of flour", why: 'possible_presence_only', detail: 'Flour is named, but only "potential for" peanut: a residue recall, not a recipe change.' },
  '74453': { note: false, allergens: ['peanut'], cause: "potential peanut residue after a supplier's recall of graham cracker crumbs", why: 'possible_presence_only', detail: 'Graham cracker crumbs are named, but the reason says "potential ... residue".' },
  '74748': { note: false, allergens: ['tree_nut'], cause: "may contain pecans after a supplier's recall", why: 'no_ingredient_named', detail: 'No ingredient named, and only "may contain".' },
  '75931': {
    note: true,
    allergens: ['milk'],
    cause: 'bulk chocolate chips from the supplier contained milk',
    carrier: 'chocolate chips',
    carrierLabel: 'CHOCOLATE CHIPS',
    kind: 'add',
    component: 'milk',
    componentFrom: 'allergen word only',
    noteRealistic: 'Possible: a corrected specification for the chips would say this. The reason does not say why the chips contained milk.',
  },
  '76030': { note: false, allergens: ['tree_nut'], cause: 'may contain walnuts from the layer cake supplier', why: 'possible_presence_only', detail: 'The layer cake is named, but only "may contain" walnuts.' },
  '77612': { note: false, allergens: ['milk'], cause: "supplier's recall of a raw ingredient for undeclared milk", why: 'no_ingredient_named', detail: '"a raw ingredient" is not named.' },
  '76785': { note: false, allergens: ['peanut'], cause: 'product mix-up by the supplier', why: 'supplier_mix_up', detail: 'A mix-up, not a recipe change; no ingredient named.' },
  '78432': DARK_CHOC_WAVE('Dark chocolate peanuts; the recalled supplier item is not named.'),
  '78417': {
    note: true,
    allergens: ['milk'],
    cause: 'the supplier recalled the dark chocolate almonds it supplied, for undeclared milk (the firm repacks them)',
    carrier: 'dark chocolate almonds',
    carrierLabel: 'DARK CHOCOLATE ALMONDS',
    kind: 'add',
    component: 'milk',
    componentFrom: 'allergen word only',
    noteRealistic: 'Possible: the supplied item is the whole product (repacked), so a corrected item specification is the note.',
  },
  '78408': DARK_CHOC_WAVE('Dark chocolate almonds, cashews and coffee beans; the recalled supplier item is not named.'),
  '78434': {
    note: true,
    allergens: ['milk'],
    cause: "supplier's recall of undeclared milk in dark chocolate",
    carrier: 'dark chocolate',
    carrierLabel: 'DARK CHOCOLATE',
    kind: 'add',
    component: 'milk',
    componentFrom: 'allergen word only',
    noteRealistic: 'Possible: a corrected specification for the dark chocolate would say this.',
  },
  '78436': DARK_CHOC_WAVE('"an ingredient that the firm purchase and repackage" is not named.'),
  '78584': DARK_CHOC_WAVE('Dark chocolate covered espresso beans; the recalled supplier item is not named.'),
  '78433': DARK_CHOC_WAVE('Dark chocolate coffee beans, cranberries and peanuts; the recalled supplier item is not named.'),
  '78621': DARK_CHOC_WAVE('Dark chocolate banana chips and almonds; the recalled supplier item is not named.'),
  '78619': DARK_CHOC_WAVE('Dark chocolate almonds, raisins and peanuts; the recalled supplier item is not named.'),
  '78482': DARK_CHOC_WAVE('Dark chocolate almond bark; the recalled supplier item is not named.'),
  '78578': {
    note: true,
    allergens: ['milk'],
    cause: "supplier's recall for undeclared butterfat (milk)",
    carrier: 'supplied ingredient',
    carrierLabel: 'SUPPLIED INGREDIENT',
    kind: 'add',
    component: 'butterfat',
    componentFrom: 'component named',
    noteRealistic: 'Possible, but the reason does not name which supplied ingredient carried the butterfat; the recipe uses a generic name.',
  },
  '78597': DARK_CHOC_WAVE('Dark chocolate cherry and cranberry; the recalled supplier item is not named.'),
  '79569': { note: false, allergens: ['peanut'], cause: 'supplier recalled walnuts for possible peanut residue', why: 'possible_presence_only', detail: 'Walnuts are named, but only "possible presence of ... peanut residue".' },
  '86418': {
    note: true,
    allergens: ['soy'],
    cause: 'an ingredient in the cookie portion contained soy lecithin',
    carrier: 'cookie portion ingredient',
    carrierLabel: 'COOKIE PORTION INGREDIENT',
    kind: 'add',
    component: 'soy lecithin',
    componentFrom: 'component named',
    noteRealistic: 'Possible: adding soy lecithin is a typical formulation change. The reason does not name the cookie ingredient, so the recipe uses a generic name.',
  },
  '87064': { note: false, allergens: ['milk', 'egg'], cause: 'undeclared milk and egg "due to supplier ingredient"', why: 'no_ingredient_named', detail: 'The supplier ingredient is not named.' },
  '87914': {
    note: true,
    allergens: ['milk'],
    cause: 'the MCT supplier said its MCT contained milk',
    carrier: 'medium chain triglycerides',
    carrierLabel: 'MEDIUM CHAIN TRIGLYCERIDES',
    kind: 'add',
    component: 'milk',
    componentFrom: 'allergen word only',
    noteRealistic: 'Possible: a corrected specification for the MCT would say this (MCT powders often use a milk-protein carrier, but the reason does not say so).',
  },
  '95311': { note: false, allergens: ['wheat'], cause: 'supplier failed to put "wheat" on its label', why: 'no_ingredient_named', detail: 'A supplier labelling omission; the ingredient that contains wheat is not named.' },
  '97084': { note: false, allergens: ['peanut'], cause: 'supplier said the product may contain peanuts', why: 'no_ingredient_named', detail: 'No ingredient named, and only "may contain".' },
};

const WHY_TEXT: Record<NoNoteWhy | 'rules_miss' | 'parse_failed', string> = {
  no_ingredient_named: 'The reason names no ingredient, so there is no change for a note to describe',
  possible_presence_only: 'Possible presence only (may contain / potential / residue): cross-contact, not a recipe change',
  supplier_mix_up: 'Supplier mix-up (a different product was shipped): not a recipe change',
  rules_miss: 'The note was read, but the rules did not find the allergen in the new name',
  parse_failed: 'The pattern reader could not read the note',
};

// ---------- the note and the pipeline ----------

const ITEM = 'ING-001';

function writeNote(r: NoteRow): string {
  const body =
    r.kind === 'substitute'
      ? `We are replacing ${r.old} with ${r.component} in the ${r.carrier}.`
      : `We are adding ${r.component} to the ${r.carrier}.`;
  return `Subject: Change to item ${ITEM} (${r.carrier})\n\n${body}`;
}

type Outcome = 'would_hold' | 'would_hold_unknown' | 'would_not_hold';

interface Replay {
  note: string;
  extracted: { kind: string; old?: string; new?: string; item_code?: string } | null;
  dropped_fields: number;
  matched: boolean;
  ingredient_before: string;
  ingredient_after: string;
  new_allergens: AllergenId[];
  unknowns: string[];
  outcome: Outcome;
  why: string;
}

function replay(r: NoteRow): Replay {
  const note = writeNote(r);
  const claim = patternExtract(note);
  const checked = verifyClaim(claim, note);
  const recipeIng: IngredientLike = { id: 'ing-1', name: r.carrier, item_code: ITEM, label_text: r.carrierLabel };
  const c0 = checked.claim.changes[0];
  const extracted = c0 ? { kind: c0.kind, old: c0.old_ingredient?.value, new: c0.new_ingredient?.value, item_code: c0.item_code?.value } : null;
  const base = { note, extracted, dropped_fields: checked.dropped.length };
  if (!c0 || c0.kind === 'no_change') {
    return { ...base, matched: false, ingredient_before: r.carrierLabel, ingredient_after: r.carrierLabel, new_allergens: [], unknowns: [], outcome: 'would_not_hold', why: WHY_TEXT.parse_failed };
  }
  const [res] = resolveChanges(checked.claim, [recipeIng]);
  if (!res?.ingredient) {
    return { ...base, matched: false, ingredient_before: r.carrierLabel, ingredient_after: r.carrierLabel, new_allergens: [], unknowns: [], outcome: 'would_not_hold', why: 'The note could not be linked to the ingredient (stage 5)' };
  }
  const applied = applyChange(res.ingredient, res.change);
  // The recalled product's printed allergens are unknown; assume the undeclared allergen was not
  // declared, i.e. an empty Contains line. Only allergens the change ADDS can hold the label.
  const v = evaluateProduct([res.ingredient.label_text], 0, applied, { ingredients_text: res.ingredient.label_text, contains_line: '', version: 1 }, { market: 'US' });
  const unknowns = v.unknowns.map((u: any) => u.term ?? String(u));
  const caught = r.allergens.filter((a) => v.newAllergens.includes(a));
  let outcome: Outcome;
  let why: string;
  if (caught.length === r.allergens.length) {
    outcome = 'would_hold';
    why = `New allergen found: ${caught.map((a) => allergenLabel(a)).join(', ')} (from "${applied.after}")`;
  } else if (unknowns.length) {
    outcome = 'would_hold_unknown';
    why = `Held as unknown: ${unknowns.join(', ')}`;
  } else {
    outcome = 'would_not_hold';
    why = `${WHY_TEXT.rules_miss} ("${applied.after}")`;
  }
  return { ...base, matched: true, ingredient_before: applied.before, ingredient_after: applied.after, new_allergens: v.newAllergens, unknowns, outcome, why };
}

// ---------- load, group, run, write ----------

async function loadRecords(prefix: string, files: string[]): Promise<any[]> {
  const out: any[] = [];
  for (const f of files.filter((x) => x.startsWith(`${prefix}_records_`))) {
    const j = JSON.parse(await readFile(join(dataDir, f), 'utf8'));
    out.push(...(j.response?.results ?? []));
  }
  return out;
}

const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/[^\x20-\x7E]/g, '').trim();
const ymd = (s: string) => (s && s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s);

async function main() {
  const index = JSON.parse(await readFile(join(dataDir, 'index.json'), 'utf8'));
  const wild = await loadRecords('wildcard', index.queries.wildcard.files);
  const lit = await loadRecords('literal', index.queries.literal.files);
  const literalEvents = new Set(lit.map((r) => r.event_id));

  const events = new Map<string, any[]>();
  for (const r of [...wild].sort((a, b) => a.report_date.localeCompare(b.report_date) || a.event_id.localeCompare(b.event_id))) {
    if (!events.has(r.event_id)) events.set(r.event_id, []);
    events.get(r.event_id)!.push(r);
  }

  const rows: any[] = [];
  for (const [eventId, recs] of events) {
    const first = recs[0];
    const reasons = [...new Set(recs.map((r) => clean(r.reason_for_recall)))];
    const cur = TABLE[eventId];
    const row: any = {
      event_id: eventId,
      recall_numbers: recs.map((r) => r.recall_number),
      product_records: recs.length,
      in_literal_query: literalEvents.has(eventId),
      report_date: ymd(first.report_date),
      firm: clean(first.recalling_firm),
      product: short(clean(first.product_description), 90),
      reason: short(reasons[0]!, 300),
      undeclared: cur ? cur.allergens.map((a) => allergenLabel(a)) : [],
      cause: cur?.cause ?? null,
    };
    if (!cur) {
      Object.assign(row, { note: null, outcome: 'would_not_hold', why: 'Not reviewed: this event was not in the hand-written table when the script ran' });
    } else if (!cur.note) {
      Object.assign(row, { note: null, outcome: 'would_not_hold', why_code: cur.why, why: `${WHY_TEXT[cur.why]}. ${cur.detail}` });
    } else {
      const rp = replay(cur);
      Object.assign(row, {
        note: rp.note,
        note_component_from: cur.componentFrom,
        note_realistic: cur.noteRealistic,
        extracted: rp.extracted,
        dropped_fields: rp.dropped_fields,
        ingredient_before: rp.ingredient_before,
        ingredient_after: rp.ingredient_after,
        new_allergens: rp.new_allergens.map((a) => allergenLabel(a)),
        unknowns: rp.unknowns,
        outcome: rp.outcome,
        why_code: rp.outcome === 'would_not_hold' ? 'rules_or_reader' : null,
        why: rp.why,
      });
    }
    rows.push(row);
  }

  const missingFromTable = rows.filter((r) => !TABLE[r.event_id]).map((r) => r.event_id);
  const unusedTable = Object.keys(TABLE).filter((k) => !events.has(k));
  const count = (rs: any[]) => {
    const notHold = rs.filter((r) => r.outcome === 'would_not_hold');
    const byWhy: Record<string, number> = {};
    for (const r of notHold) byWhy[r.why_code ?? 'not_reviewed'] = (byWhy[r.why_code ?? 'not_reviewed'] ?? 0) + 1;
    return {
      events: rs.length,
      note_written: rs.filter((r) => r.note).length,
      would_hold: rs.filter((r) => r.outcome === 'would_hold').length,
      would_hold_unknown: rs.filter((r) => r.outcome === 'would_hold_unknown').length,
      would_not_hold: notHold.length,
      would_not_hold_by_reason: byWhy,
    };
  };
  const all = count(rows);
  const literalOnly = count(rows.filter((r) => r.in_literal_query));
  const cheese = rows.filter((r) => TABLE[r.event_id] === CHEESE_PREMIX).length;
  const darkChoc = rows.filter((r) => r.report_date >= '2017-11-01' && r.report_date <= '2017-12-31' && TABLE[r.event_id]?.allergens.join() === 'milk');
  const darkChocNoNote = darkChoc.filter((r) => !r.note).length;
  const withNote = rows.filter((r) => r.note);
  const byWordOnly = withNote.filter((r) => r.note_component_from === 'allergen word only').length;

  const result = {
    eval: 'Eval 5: recall replay',
    source: {
      endpoint: index.endpoint,
      fetched_at: index.fetched_at,
      openfda_last_updated: index.last_updated,
      total_food_enforcement_records: index.total_food_enforcement_records,
      licence: index.licence,
      query_used: index.queries.wildcard.search,
      query_used_counts: { product_records: index.queries.wildcard.records, events: index.queries.wildcard.events },
      literal_query: index.queries.literal.search,
      literal_query_counts: { product_records: index.queries.literal.records, events: index.queries.literal.events },
      query_note:
        'openFDA matches whole words, so the literal query misses "suppliers", "supplier\'s" and "vendors". The wildcard query returns the 36 events the plan expected and contains all 14 literal-query events. Product-level records are grouped into events by event_id.',
      raw_files: 'eval/data/openfda/',
    },
    method: {
      pipeline: 'patternExtract (src/llm/extract.ts) -> verifyClaim (src/pipeline/verify.ts) -> resolveChanges / applyChange / evaluateProduct (src/pipeline/evaluate.ts) -> @may-contain/rules, market US',
      recipe: 'One ingredient: the supplied ingredient the reason names (or a generic name when it names only the component), with the placeholder item code ING-001.',
      declared: 'The recalled product\'s printed Contains line is unknown, so it is taken as empty: the undeclared allergen was not declared.',
      notes: 'Written by hand from reason_for_recall only, in the phrasings the pattern reader handles ("we are adding X to the Y", "we are replacing X with Y"). A note is written only when the reason names the carrier ingredient or the component AND states the allergen as present. Nothing is invented for the other rows. The model extractor (@forge/llm) is not used here.',
      outcomes: {
        would_hold: 'The undeclared allergen is among the allergens the change adds and the (empty) Contains line lacks.',
        would_hold_unknown: 'The allergen is not found, but the change adds a vague term the rules hold as unknown.',
        would_not_hold: 'No note can be written from the reason, or the pipeline does not flag the allergen.',
      },
      rules_version: RULES_VERSION,
    },
    counts: { query_used: all, literal_query_subset: literalOnly },
    caveats: [
      `Small numbers: ${all.events} events. Read the table, not a rate.`,
      `${cheese} of the held events share one reason text word for word (a supplier used a wheat product instead of whey in a cheese premix, 2014); they are probably one supplier incident affecting ${cheese} firms. The records do not name the supplier.`,
      `${darkChoc.length} events from November and December 2017 follow supplier recalls for undeclared milk in dark chocolate products; ${darkChocNoNote} of them name neither the supplied item nor the component, so no note is written for them.`,
      `Of the ${withNote.length} notes, ${byWordOnly} contain the allergen word itself (the reason gives only "milk"), so the rules have an easy job there; the other ${withNote.length - byWordOnly} name a component (a wheat product, butterfat, soy lecithin).`,
      'A hold here means: IF a supplier note saying what the reason says had reached the pipeline, the label would have been held. Several causes are supplier errors (inadvertent substitution) for which no change note would have been sent at the time.',
      'The notes are written in phrasings the pattern reader handles, so this measures the quote check, resolution, change application and rules, not free-text extraction (that is Eval 4).',
    ],
    rows,
    integrity: { events_missing_from_table: missingFromTable, table_entries_not_in_data: unusedTable },
  };

  await mkdir(resultsDir, { recursive: true });
  await writeFile(join(resultsDir, 'eval5_recalls.json'), JSON.stringify(result, null, 1) + '\n');
  await writeFile(join(resultsDir, 'eval5_recalls.md'), markdown(result));
  console.log(JSON.stringify(result.counts, null, 1));
  if (missingFromTable.length || unusedTable.length) console.log('integrity', result.integrity);
}

const OUT_TEXT: Record<Outcome, string> = { would_hold: 'Would hold', would_hold_unknown: 'Would hold (unknown)', would_not_hold: 'Would not hold' };
const cell = (s: string) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ');

function markdown(r: any): string {
  const c = r.counts.query_used;
  const l = r.counts.literal_query_subset;
  const lines: string[] = [];
  lines.push('# Eval 5: recall replay', '');
  lines.push(`openFDA food enforcement, fetched ${r.source.fetched_at} (dataset last updated ${r.source.openfda_last_updated}; ${r.source.total_food_enforcement_records} records in total).`, '');
  lines.push(`- Query used: \`${r.source.query_used}\` → ${r.source.query_used_counts.product_records} product records, **${r.source.query_used_counts.events} events**.`);
  lines.push(`- The literal query \`${r.source.literal_query}\` → ${r.source.literal_query_counts.product_records} records, ${r.source.literal_query_counts.events} events (all included above; openFDA does not match "suppliers", "supplier's" or "vendors" without the wildcard).`);
  lines.push(`- Raw responses: \`eval/data/openfda/\`. Scripts: \`eval/eval5_fetch_openfda.ts\`, \`eval/eval5_recalls.ts\`.`, '');
  lines.push('## Counts', '');
  lines.push('| | All events | Literal-query events |', '| --- | --- | --- |');
  lines.push(`| Events | ${c.events} | ${l.events} |`);
  lines.push(`| A note could be written from the reason | ${c.note_written} | ${l.note_written} |`);
  lines.push(`| Would hold (new allergen found) | ${c.would_hold} | ${l.would_hold} |`);
  lines.push(`| Would hold as unknown | ${c.would_hold_unknown} | ${l.would_hold_unknown} |`);
  lines.push(`| Would not hold | ${c.would_not_hold} | ${l.would_not_hold} |`);
  for (const [k, n] of Object.entries(c.would_not_hold_by_reason)) {
    lines.push(`| … ${cell((WHY_TEXT as any)[k] ?? k)} | ${n} | ${(l.would_not_hold_by_reason as any)[k] ?? 0} |`);
  }
  lines.push('');
  lines.push('## How to read this', '');
  for (const x of r.caveats) lines.push(`- ${x}`);
  lines.push(`- Method: ${r.method.notes}`);
  lines.push(`- Recipe: ${r.method.recipe} Declared allergens: ${r.method.declared}`);
  lines.push(`- Rules version ${r.method.rules_version}.`, '');
  lines.push('## Every event', '');
  lines.push('| # | Event | Date | Firm | Product | Undeclared | Reason (openFDA, truncated) | Note we wrote | Outcome | Why |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  r.rows.forEach((x: any, i: number) => {
    const note = x.note ? x.note.split('\n').filter(Boolean).slice(1).join(' ') : '(none)';
    lines.push(`| ${i + 1} | ${x.event_id}${x.in_literal_query ? '' : '*'} | ${x.report_date} | ${cell(x.firm)} | ${cell(short(x.product, 60))} | ${x.undeclared.join(', ')} | ${cell(x.reason)} | ${cell(note)} | ${OUT_TEXT[x.outcome as Outcome]} | ${cell(x.why)} |`);
  });
  lines.push('', '\\* returned by the wildcard query only.', '');
  lines.push('Where a note was written, the placeholder item code ING-001 links it to the one-ingredient recipe; the full note, the extracted fields and the ingredient before and after are in `eval5_recalls.json`.', '');
  return lines.join('\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
