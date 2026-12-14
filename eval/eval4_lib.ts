// Eval 4 shared code: load the hand-labelled supplier notes, build a gold claim from the labels, and run
// the pure pipeline (verify -> resolve -> apply -> evaluate) on a claim to get the end-to-end hold decision.
// No Forge imports and no network: used by eval/eval4_extraction.ts and test/eval4.test.ts.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { INGREDIENTS, PRODUCTS, SUPPLIERS } from '../src/shared/catalog';
import { verifyClaim, norm, type CheckedClaim } from '../src/pipeline/verify';
import { completeClaim } from '../src/pipeline/complete';
import { resolveChanges, applyChange, evaluateProduct, type IngredientLike } from '../src/pipeline/evaluate';
import type { ChangeClaim, Change, Field } from '../src/llm/schema';

export const ROOT = join(__dirname, '..');
export const NOTES_DIR = join(ROOT, 'fixtures/notes');
export const CASSETTES = join(ROOT, 'eval/cassettes/eval4');
export const RESULTS = join(ROOT, 'eval/results');

export interface HoldRow {
  product: string;
  allergens: string[];
}

export interface ExtraChange {
  ck: Change['kind'];
  item_code?: string;
  new?: string;
  subs?: string[];
}

export interface Label {
  id: string;
  file: string;
  kind: 'clear' | 'messy' | 'harmless';
  split: 'dev' | 'test';
  supplier: string | null;
  item_code: string | null;
  old_ingredient: string | null;
  new_ingredient: string | null;
  effective_date: string | null;
  expected_hold: HoldRow[];
  notes: string;
  change_kind: Change['kind'];
  item_name: string | null;
  new_sub_ingredients: string[];
  new_supplier: string | null;
  new_item_code: string | null;
  extra_changes: ExtraChange[];
  chars: number;
}

export interface LabelFile {
  labellers: number;
  split_rule: string;
  labels: Label[];
}

export function loadLabels(): LabelFile {
  return JSON.parse(readFileSync(join(NOTES_DIR, 'labels.json'), 'utf8'));
}

/** The note exactly as it is sent to the model (file text without the trailing newline). */
export function noteText(l: Label): string {
  return readFileSync(join(NOTES_DIR, l.file), 'utf8').replace(/\s+$/, '');
}

export const sha1 = (s: string) => createHash('sha1').update(s).digest('hex');

// ---------- gold claim ----------

const F = (v: string | null | undefined): Field | null => (v ? { value: v, quote: v } : null);

/** A claim built from the hand labels, with each value as its own quote. */
export function goldClaim(l: Label): ChangeClaim {
  const main: Change = {
    kind: l.change_kind,
    item_code: F(l.item_code),
    item_name: F(l.item_name),
    old_ingredient: F(l.old_ingredient),
    new_ingredient: F(l.new_ingredient),
    new_supplier: F(l.new_supplier),
    new_item_code: F(l.new_item_code),
    new_sub_ingredients: l.new_sub_ingredients.map((s) => F(s)!),
  };
  const extra: Change[] = l.extra_changes.map((e) => ({ kind: e.ck, item_code: F(e.item_code), new_ingredient: F(e.new), new_sub_ingredients: (e.subs ?? []).map((s) => F(s)!) }));
  return { supplier: F(l.supplier), effective_date: null, changes: [main, ...extra], unclear: [] };
}

// ---------- pipeline decision ----------

export const ingredients: IngredientLike[] = INGREDIENTS.map((i) => {
  const s = SUPPLIERS.find((x) => x.id === i.supplierId)!;
  return { id: i.id, name: i.name, item_code: i.itemCode, label_text: i.label, supplier_name: s.name, supplier_code: s.code };
});

export interface Decision {
  /** hold: at least one product held; pass: resolved, nothing held; needs_input: nothing matched a known ingredient. */
  status: 'hold' | 'pass' | 'needs_input';
  holds: HoldRow[]; // allergens are rule ids, '?' for an unknown part
  confirm: string[]; // products held only to confirm a fuzzy ingredient match
  matched: { changeIndex: number; ingredient: string; how: string }[];
}

/** Stages 5-7 on an already verified claim, mirroring src/pipeline/process.ts (every product, print job or not). */
export function decide(verified: ChangeClaim): Decision {
  const resolved = resolveChanges(verified, ingredients);
  const byProduct = new Map<string, Set<string>>();
  const confirm = new Set<string>();
  const matched: Decision['matched'] = [];
  for (const r of resolved) {
    if (!r.ingredient) continue;
    matched.push({ changeIndex: r.changeIndex, ingredient: r.ingredient.item_code, how: r.how });
    const applied = applyChange(r.ingredient, r.change);
    for (const p of PRODUCTS.filter((x) => x.recipe.includes(r.ingredient!.id))) {
      const labels = p.recipe.map((id) => ingredients.find((i) => i.id === id)!.label_text);
      const v = evaluateProduct(labels, p.recipe.indexOf(r.ingredient.id), applied, { ingredients_text: labels.join(', '), contains_line: p.contains, version: p.labelVersion }, { market: 'US' });
      const set = byProduct.get(p.name) ?? new Set<string>();
      for (const a of v.newAllergens) set.add(a);
      if (v.unknowns.length) set.add('?');
      byProduct.set(p.name, set);
      if (r.how === 'fuzzy') confirm.add(p.name);
    }
  }
  const holds = [...byProduct.entries()].filter(([, s]) => s.size).map(([product, s]) => ({ product, allergens: [...s].sort() }));
  for (const c of [...confirm]) if (holds.some((h) => h.product === c)) confirm.delete(c);
  const anyResolved = resolved.some((r) => r.ingredient);
  const status: Decision['status'] = !anyResolved && !verified.changes.some((c) => c.kind === 'no_change') ? 'needs_input' : holds.length || confirm.size ? 'hold' : 'pass';
  return { status, holds: holds.sort((a, b) => a.product.localeCompare(b.product)), confirm: [...confirm].sort(), matched };
}

const holdKey = (h: HoldRow[]) =>
  h
    .map((x) => `${x.product}:${[...x.allergens].sort().join('+')}`)
    .sort()
    .join(' | ');

/** Same products held for the same allergens (a fuzzy-match confirmation hold is not counted here). */
export function sameHold(a: HoldRow[], b: HoldRow[]): boolean {
  return holdKey(a) === holdKey(b);
}
export const describeHold = (h: HoldRow[]) => holdKey(h) || '(nothing)';

export function runClaim(claim: ChangeClaim, note: string): { checked: CheckedClaim; decision: Decision } {
  // Same order as src/pipeline/process.ts: fill a breakdown from a later sentence, then check quotes.
  const checked = verifyClaim(completeClaim(claim, note).claim, note);
  return { checked, decision: decide(checked.claim) };
}

// ---------- field comparison ----------

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Read a date written in the usual supplier-note styles into ISO yyyy-mm-dd; null if it is not a date. */
export function toIsoDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const t = norm(s).replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/,/g, ' ').replace(/\bof\b/g, ' ').replace(/\s+/g, ' ').trim();
  let m = t.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = t.match(/(\d{1,2})[./](\d{1,2})[./](\d{4})/); // day first (the notes are not US-style numeric)
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  const mon = (w: string) => MONTHS.findIndex((x) => x.startsWith(w.slice(0, 3)));
  m = t.match(/(\d{1,2}) ([a-z]+) (\d{4})/);
  if (m && mon(m[2]) >= 0) return `${m[3]}-${pad(mon(m[2]) + 1)}-${pad(+m[1])}`;
  m = t.match(/([a-z]+) (\d{1,2}) (\d{4})/);
  if (m && mon(m[1]) >= 0) return `${m[3]}-${pad(mon(m[1]) + 1)}-${pad(+m[2])}`;
  return null;
}

export const FIELDS = ['supplier', 'item_code', 'old_ingredient', 'new_ingredient', 'effective_date'] as const;
export type FieldName = (typeof FIELDS)[number];

/** The change the labelled fields describe: the one with the labelled item code, else the first change that is not no_change. */
export function primaryChange(claim: ChangeClaim, l: Label): Change | null {
  if (!claim.changes.length) return null;
  const code = l.item_code ? norm(l.item_code) : null;
  if (code) {
    const hit = claim.changes.find((c) => c.item_code?.value && norm(c.item_code.value) === code);
    if (hit) return hit;
  }
  return claim.changes.find((c) => c.kind !== 'no_change') ?? claim.changes[0];
}

export function predicted(claim: ChangeClaim, l: Label, f: FieldName): string | null {
  if (f === 'supplier') return claim.supplier?.value ?? null;
  if (f === 'effective_date') return claim.effective_date?.value ?? null;
  const c = primaryChange(claim, l);
  return (c?.[f] as Field | null | undefined)?.value ?? null;
}

const fieldNorm = (s: string) => norm(s).replace(/[.,;:]+$/, '');

export type Compare = 'match' | 'contains' | 'miss' | 'extra' | 'both_null';

/** match: equal after case/whitespace norm (dates as ISO); contains: one contains the other; miss: wrong or missing; extra: a value where the label has none. */
export function compareField(f: FieldName, gold: string | null, pred: string | null): Compare {
  if (!gold && !pred) return 'both_null';
  if (!gold) return 'extra';
  if (!pred) return 'miss';
  if (f === 'effective_date') return toIsoDate(pred) === gold ? 'match' : 'miss';
  const g = fieldNorm(gold);
  const p = fieldNorm(pred);
  if (g === p) return 'match';
  if (g.includes(p) || p.includes(g)) return 'contains';
  return 'miss';
}

/** Every value in a verified claim, with its path. */
export function claimValues(claim: ChangeClaim): { path: string; value: string }[] {
  const out: { path: string; value: string }[] = [];
  const add = (path: string, f: Field | null | undefined) => f && out.push({ path, value: f.value });
  add('supplier', claim.supplier);
  add('effective_date', claim.effective_date);
  claim.changes.forEach((c, i) => {
    for (const k of ['item_code', 'item_name', 'old_ingredient', 'new_ingredient', 'new_supplier', 'new_item_code'] as const) add(`changes.${i}.${k}`, c[k]);
    (c.new_sub_ingredients ?? []).forEach((s, j) => add(`changes.${i}.new_sub_ingredients.${j}`, s));
  });
  return out;
}

/** A field reaches the panel unsupported if its value is not in the note (after norm). By construction this must be 0. */
export function unsupportedFields(verified: ChangeClaim, note: string): { path: string; value: string }[] {
  const n = norm(note);
  return claimValues(verified).filter((v) => !n.includes(norm(v.value)));
}

// ---------- cassettes ----------

export interface Cassette {
  id: string;
  model: string;
  run: number;
  note_sha1: string;
  recorded_at: string;
  response: {
    model?: string;
    ms?: number;
    usage?: { prompt_tokens?: number; completion_tokens?: number; input_tokens?: number; output_tokens?: number; total_tokens?: number };
    raw?: ChangeClaim;
    claim?: ChangeClaim;
    fields?: unknown[];
    dropped?: unknown[];
    error?: string;
  };
  attempts: number;
}

export const cassettePath = (model: string, run: number, id: string) => join(CASSETTES, model, `run${run}`, `${id}.json`);

export function readCassette(model: string, run: number, id: string): Cassette | null {
  const p = cassettePath(model, run, id);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
}
