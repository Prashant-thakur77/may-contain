// Pure logic for stages 5 to 7: resolve the changed ingredient, apply the change to its label text,
// and decide per product whether the printed label still declares every allergen.
// No Forge imports: unit-tested in test/evaluate.test.ts.
import { analyze, declarationText, diff, parseContainsLine, formatContainsLine, declaresByEmphasis, emphasizeAllergens, speciesIn, speciesLabel, speciesOf, withSpecies, ALLERGENS, type AnalyzeOptions, type AllergenId, type Hit, type Unknown } from '@may-contain/rules';
import type { ChangeClaim, Change } from '../llm/schema';
import { norm, type DroppedField } from './verify';

export interface IngredientLike {
  id: string;
  name: string;
  item_code: string;
  label_text: string;
  supplier_name?: string;
  supplier_code?: string;
}

export type MatchHow = 'code' | 'supplier_name' | 'fuzzy' | 'none';

export interface Resolved {
  changeIndex: number;
  change: Change;
  ingredient: IngredientLike | null;
  how: MatchHow;
  score?: number;
}

function tokens(s: string): string[] {
  return norm(s).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean).sort();
}

/** Token sort ratio in [0, 1] (similarity of the sorted token strings, Levenshtein based). */
export function tokenSortRatio(a: string, b: string): number {
  const x = tokens(a).join(' ');
  const y = tokens(b).join(' ');
  if (!x && !y) return 1;
  const d = levenshtein(x, y);
  return 1 - d / Math.max(x.length, y.length);
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function head(label: string): string {
  const i = label.indexOf('(');
  return (i >= 0 ? label.slice(0, i) : label).trim();
}

/** Stage 5: exact code → supplier + name → fuzzy (≥ 0.9, needs a person to confirm). */
export function resolveChanges(claim: ChangeClaim, ingredients: IngredientLike[]): Resolved[] {
  const resolved = resolveEach({ ...claim, changes: claim.changes.map(asWritten) }, ingredients);
  // A change that names no item ("we add peanut pieces"), in a note whose other changes all point at one
  // item, is about that item. Held for a person to confirm the item, like any likely match.
  const items = [...new Set(resolved.filter((r) => r.ingredient).map((r) => r.ingredient!.id))];
  if (items.length !== 1) return resolved;
  const only = resolved.find((r) => r.ingredient)!.ingredient!;
  return resolved.map((r) => {
    const c = r.change;
    const namesNothing = !c.item_code?.value && !c.item_name?.value && !c.old_ingredient?.value;
    const hasContent = !!c.new_ingredient?.value || !!(c.new_sub_ingredients ?? []).length;
    return !r.ingredient && c.kind !== 'no_change' && namesNothing && hasContent ? { ...r, ingredient: only, how: 'fuzzy' as MatchHow, score: 0.9 } : r;
  });
}

const hasNew = (c: Change): boolean => !!c.new_ingredient?.value || !!(c.new_sub_ingredients ?? []).length;

/**
 * The kind is the reader's opinion; the quoted fields are the note's words. When they disagree the words win:
 * "no change" that names a new ingredient is a change, and so is a "removal" that puts something else in.
 */
export function asWritten(c: Change): Change {
  if (!hasNew(c)) return c;
  if (c.kind === 'no_change') return { ...c, kind: 'other' };
  if (c.kind === 'remove') return { ...c, kind: c.old_ingredient?.value || !c.new_ingredient?.value ? 'substitute' : 'add' };
  return c;
}

export interface Gap {
  code: 'no_item' | 'nothing_new' | 'dropped' | 'simple_reader' | 'unread' | 'no_text' | 'no_label';
  text: string;
}

/**
 * What the check could not cover. A change with a gap is never a pass: a person finishes it (fixes a field,
 * pastes the missing text, or says they checked it by hand).
 */
export function readingGaps(resolved: Resolved[], dropped: DroppedField[], opts: { simpleReader?: boolean; confirmed?: boolean } = {}): Gap[] {
  const gaps: Gap[] = [];
  const what = (c: Change) => c.new_ingredient?.value ?? c.new_sub_ingredients?.[0]?.value ?? c.item_name?.value ?? c.old_ingredient?.value ?? c.item_code?.value;
  for (const { change: c, ingredient } of resolved) {
    const about = what(c);
    if (c.kind !== 'no_change' && !ingredient) {
      gaps.push({ code: 'no_item', text: about ? `The change about "${about}" does not match an ingredient on file. Fix the item code or the name.` : 'A change in this note does not say which ingredient it is about.' });
      continue;
    }
    if (['substitute', 'add', 'reformulate'].includes(c.kind) && !hasNew(c)) {
      const item = ingredient ? `${ingredient.name} (${ingredient.item_code})` : 'an ingredient';
      gaps.push({ code: 'nothing_new', text: c.kind === 'reformulate' ? `The note says ${item} is reformulated but gives no new breakdown. Ask the supplier for it.` : `The note changes ${item} but the new ingredient was not read. Fill it in, or ask the supplier.` });
    }
  }
  for (const d of dropped.filter((x) => /\.new_(?:ingredient|sub_ingredients\.\d+)$/.test(x.path)))
    gaps.push({ code: 'dropped', text: `"${d.value}" was read as a new ingredient, but those words are not in the note. Check what the note says is new.` });
  if (opts.simpleReader && !opts.confirmed) gaps.push({ code: 'simple_reader', text: 'The language model was unavailable, so a simple pattern reader read this note. It can miss a second change: compare the fields with the note, then confirm the reading.' });
  return [...new Map(gaps.map((g) => [g.text, g])).values()];
}

function resolveEach(claim: ChangeClaim, ingredients: IngredientLike[]): Resolved[] {
  const supplier = claim.supplier?.value ? norm(claim.supplier.value) : '';
  const sameSupplier = (name: string) => supplier.includes(norm(name)) || norm(name).includes(supplier);
  const fromSupplier = supplier ? ingredients.filter((i) => i.supplier_name && sameSupplier(i.supplier_name)) : [];
  return claim.changes.map((change, changeIndex) => {
    if (change.kind === 'no_change') return { changeIndex, change, ingredient: null, how: 'none' as MatchHow };
    const code = change.item_code?.value?.trim();
    if (code) {
      // Two suppliers can use the same code: theirs wins, and a code on another known supplier's item is asked.
      const hits = ingredients.filter((i) => norm(i.item_code) === norm(code));
      const theirs = supplier ? hits.filter((i) => i.supplier_name && sameSupplier(i.supplier_name)) : [];
      if (theirs.length) return { changeIndex, change, ingredient: theirs[0]!, how: 'code' as MatchHow };
      if (hits.length === 1) return { changeIndex, change, ingredient: hits[0]!, how: (fromSupplier.length ? 'fuzzy' : 'code') as MatchHow, ...(fromSupplier.length ? { score: 0.9 } : {}) };
      if (hits.length > 1) return { changeIndex, change, ingredient: null, how: 'none' as MatchHow };
    }
    const names = [change.item_name?.value, change.old_ingredient?.value].filter(Boolean) as string[];
    for (const n of names) {
      const hit = fromSupplier.find((i) => norm(i.name) === norm(n) || norm(head(i.label_text)) === norm(n));
      if (hit) return { changeIndex, change, ingredient: hit, how: 'supplier_name' as MatchHow };
    }
    // Every word of the note's name is in one catalog name from this supplier ("hulled sesame" → "Hulled
    // sesame seeds"): a likely match, held for a person to confirm like any fuzzy match.
    for (const n of names) {
      const words = norm(n).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
      if (!words.length || norm(n).length < 5) continue;
      const hits = fromSupplier.filter((i) => {
        const have = new Set(`${norm(i.name)} ${norm(head(i.label_text))}`.split(/[^a-z0-9]+/));
        return words.every((w) => have.has(w) || have.has(`${w}s`) || (w.endsWith('s') && have.has(w.slice(0, -1))));
      });
      if (hits.length === 1) return { changeIndex, change, ingredient: hits[0], how: 'fuzzy' as MatchHow, score: 0.9 };
    }
    let best: { ing: IngredientLike; score: number } | null = null;
    for (const n of names) {
      for (const i of fromSupplier.length ? fromSupplier : ingredients) {
        const score = Math.max(tokenSortRatio(n, i.name), tokenSortRatio(n, head(i.label_text)));
        if (!best || score > best.score) best = { ing: i, score };
      }
    }
    if (best && best.score >= 0.9) return { changeIndex, change, ingredient: best.ing, how: 'fuzzy' as MatchHow, score: best.score };
    return { changeIndex, change, ingredient: null, how: 'none' as MatchHow };
  });
}

const up = (s: string) => s.trim().toUpperCase();

function withSubs(name: string, subs: string[]): string {
  return subs.length ? `${up(name)} (${subs.map(up).join(', ')})` : up(name);
}

function addInside(label: string, item: string): string {
  const t = label.trim();
  if (t.endsWith(')')) return `${t.slice(0, -1)}, ${item})`;
  return `${t} (${item})`;
}

function replaceCI(text: string, find: string, repl: string): string | null {
  const i = text.toUpperCase().indexOf(find.toUpperCase());
  if (i < 0) return null;
  return text.slice(0, i) + repl + text.slice(i + find.length);
}

export interface Applied {
  before: string;
  after: string;
  summary: string; // "roasted soy nuts → roasted peanuts"
  quote: string; // the note's words for the change
  /** The new ingredient and breakdown as the note words them, apart from what the recipe on file already says. */
  stated?: string;
}

/** Apply one verified change to the ingredient's label text. */
export function applyChange(ing: IngredientLike, c: Change): Applied {
  const stated = c.kind === 'remove' ? '' : [c.new_ingredient?.value, ...(c.new_sub_ingredients ?? []).map((s) => s.value)].filter(Boolean).join(', ');
  return { ...applied(ing, c), ...(stated ? { stated } : {}) };
}

/**
 * The note's own words for one question. A note that lists a breakdown has a quote per part, so the question
 * shows the part that carries the allergen ("whey powder (milk)"), not whichever part came first.
 */
export function quoteFor(c: Change, words: readonly string[], fallback: string): string {
  const fields = [c.new_ingredient, ...(c.new_sub_ingredients ?? [])].filter((f) => !!f?.quote);
  const want = words.map(norm).filter(Boolean);
  for (const text of [(f: (typeof fields)[number]) => f!.quote, (f: (typeof fields)[number]) => f!.value]) {
    const hit = fields.find((f) => want.some((w) => norm(text(f)).includes(w)));
    if (hit) return hit.quote;
  }
  return fallback;
}

function applied(ing: IngredientLike, c: Change): Applied {
  const before = ing.label_text;
  const subs = (c.new_sub_ingredients ?? []).map((s) => s.value);
  const quote = c.new_ingredient?.quote ?? c.old_ingredient?.quote ?? c.new_sub_ingredients?.[0]?.quote ?? c.item_code?.quote ?? '';
  const oldName = c.old_ingredient?.value ?? ing.name;
  const breakdown = (name: string) => `${up(name)} (${subs.map(up).join(', ')})`;
  switch (c.kind) {
    case 'substitute': {
      const nu = c.new_ingredient?.value;
      if (!nu) return subs.length ? { before, after: breakdown(head(before)), summary: `new breakdown for ${ing.name}`, quote } : { before, after: before, summary: `${oldName} → (not given)`, quote };
      const old = c.old_ingredient?.value;
      const subsNotInName = subs.filter((s) => !norm(nu).includes(norm(s)));
      const replacement = withSubs(nu, subsNotInName);
      let after: string | null = null;
      if (!old || norm(head(before)) === norm(old) || norm(ing.name) === norm(old)) after = replacement;
      else after = replaceCI(before, old, replacement) ?? replacement;
      return { before, after, summary: `${old ?? ing.name} → ${nu}`, quote };
    }
    case 'add': {
      const nu = c.new_ingredient?.value ?? subs[0];
      if (!nu) return { before, after: before, summary: 'addition (not given)', quote };
      const extra = c.new_ingredient ? subs.filter((s) => norm(s) !== norm(nu)) : subs.slice(1);
      return { before, after: addInside(before, withSubs(nu, extra)), summary: `adds ${nu}`, quote };
    }
    case 'remove': {
      const old = c.old_ingredient?.value;
      if (!old) return { before, after: before, summary: 'removal (not given)', quote };
      const after = (replaceCI(before, `, ${old}`, '') ?? replaceCI(before, `${old}, `, '') ?? before).trim();
      return { before, after, summary: `removes ${old}`, quote };
    }
    case 'reformulate': {
      if (subs.length) {
        // The new name counts too: "now a peanut blend (sugar, salt)"
        const nu = c.new_ingredient?.value;
        const named = nu && norm(nu) !== norm(head(before)) && norm(nu) !== norm(ing.name) ? nu : null;
        return { before, after: breakdown(named ?? head(before)), summary: named ? `${ing.name} → ${named}` : `new breakdown for ${ing.name}`, quote };
      }
      if (c.new_ingredient) return { before, after: up(c.new_ingredient.value), summary: `${ing.name} → ${c.new_ingredient.value}`, quote };
      return { before, after: before, summary: `reformulation of ${ing.name} (no breakdown given)`, quote };
    }
    case 'new_supplier_same_item': {
      const nu = c.new_ingredient?.value ?? ing.name;
      const same = !c.new_ingredient || norm(nu) === norm(ing.name) || norm(nu) === norm(head(before));
      // "Same item" from another site, with its own breakdown: the breakdown is what will be in the bag.
      if (same && subs.length) return { before, after: breakdown(head(before)), summary: `new breakdown for ${ing.name}`, quote };
      return { before, after: same ? before : withSubs(nu, subs), summary: `${ing.name.toLowerCase()} → ${nu.toLowerCase()}`, quote };
    }
    case 'other': {
      // The reader could not name the kind, but if the note names a new ingredient or a breakdown, that is
      // what gets checked: an unnamed kind is not a reason to pass.
      if (c.new_ingredient?.value) return applied(ing, { ...c, kind: c.old_ingredient?.value ? 'substitute' : 'add' });
      if (subs.length) return applied(ing, { ...c, kind: 'reformulate' });
      return { before, after: before, summary: 'no ingredient change', quote };
    }
    default:
      return { before, after: before, summary: 'no ingredient change', quote };
  }
}

export interface ProductLike {
  id: string;
  name: string;
  line: string;
  gtin: string;
}

export interface LabelLike {
  ingredients_text: string;
  contains_line: string;
  version: number;
}

export interface ProductVerdict {
  productId: string;
  newAllergens: AllergenId[]; // added by this change and not on the printed Contains line → hold
  alreadyDeclared: AllergenId[]; // added by this change but already declared → no hold
  removedAllergens: AllergenId[]; // no longer in the recipe but still declared (noted, not held)
  unknowns: Unknown[]; // vague new parts → hold as "unknown"
  hitsByAllergen: Record<string, Hit[]>; // evidence, spans into `ingredientAfter`
  ingredientBefore: string;
  ingredientAfter: string;
  recipeBefore: string;
  recipeAfter: string;
  proposedContainsLine: string;
  /**
   * The ingredient list to print. In the EU and UK, where the declaration is emphasis inside the list, every
   * allergen word is marked as **WORD**; elsewhere it is the recipe as it will be.
   */
  proposedIngredients: string;
  /** How this market declares: a Contains line, or emphasis in the ingredient list (EU, UK). */
  fixForm: 'contains_line' | 'emphasis';
  declared: AllergenId[];
  /** Members of a declared group that the label does not name: a nut, and in the US a fish or crustacean. */
  newSpecies?: Partial<Record<AllergenId, string[]>>;
}

/** Recipe text is joined from ingredients bought separately, so the rules never read one into the next. */
export const recipeOptions = (opts: AnalyzeOptions): AnalyzeOptions => ({ ...opts, separateItems: true });
export const recipeText = (labels: string[]): string => 'INGREDIENTS: ' + labels.join(', ') + '.';

/** Stage 6 for one product: compare the recipe as it will be with what the printed label declares. */
export function evaluateProduct(recipeLabels: string[], changedIndex: number, applied: Applied, label: LabelLike, opts: AnalyzeOptions): Omit<ProductVerdict, 'productId'> {
  const ingDiff = diff(applied.before, applied.after, opts);
  const recipeOpts = recipeOptions(opts);
  const recipeBefore = recipeText(recipeLabels);
  const afterLabels = recipeLabels.slice();
  afterLabels[changedIndex] = applied.after;
  const recipeAfter = recipeText(afterLabels);
  const declared = parseContainsLine(label.contains_line, opts.market ?? 'US');
  const afterAll = analyze(recipeAfter, recipeOpts);
  const beforeAll = analyze(recipeBefore, recipeOpts);
  const addedByChange = ingDiff.added.map((a) => a.allergen);
  // The recipe on file may have this change already (an earlier label update, or a recipe file loaded first) while
  // this product's label does not: what the note names is compared with the label, not only with the recipe.
  const afterIng = analyze(applied.after, opts);
  const named = applied.stated ? analyze(applied.stated, opts) : null;
  const undeclared = (named?.allergens ?? []).filter((a) => afterIng.allergens.includes(a) && !declared.includes(a) && !addedByChange.includes(a));
  const newAllergens = [...addedByChange.filter((a) => !declared.includes(a)), ...undeclared];
  const alreadyDeclared = addedByChange.filter((a) => declared.includes(a));
  const removedAllergens = beforeAll.allergens.filter((a) => !afterAll.allergens.includes(a) && declared.includes(a));
  const hitsByAllergen: Record<string, Hit[]> = {};
  for (const a of ingDiff.added) hitsByAllergen[a.allergen] = a.hits;
  for (const a of undeclared) hitsByAllergen[a] = afterIng.hits.filter((h) => h.allergen === a);
  // Nuts, fish and crustaceans are declared by member ("Contains: tree nuts (pecans)"), and the EU and UK name
  // the cereal. A new member of an already declared group is still a new allergen on the label.
  const [was, now, onLabel, inNote] = [applied.before, applied.after, declarationText(label.contains_line), applied.stated ?? ''].map((t) => speciesIn(t, opts));
  const newSpecies: Partial<Record<AllergenId, string[]>> = {};
  for (const [a, set] of now) {
    const fresh = [...set].filter((sp) => (!was.get(a)?.has(sp) || inNote.get(a)?.has(sp)) && !onLabel.get(a)?.has(sp));
    if (!fresh.length) continue;
    newSpecies[a] = fresh;
    if (newAllergens.includes(a)) continue;
    newAllergens.push(a);
    const i = alreadyDeclared.indexOf(a);
    if (i >= 0) alreadyDeclared.splice(i, 1);
    hitsByAllergen[a] = afterIng.hits.filter((h) => h.allergen === a && fresh.includes(speciesOf(h) ?? ''));
  }
  // Keep the printed order, drop what is gone, append what is new
  const ordered = [...declared.filter((a) => afterAll.allergens.includes(a)), ...afterAll.allergens.filter((a) => !declared.includes(a))];
  const proposed = formatContainsLine(ordered, opts.market ?? 'US');
  if (proposed.line) proposed.line = withSpecies(proposed.line, recipeAfter, recipeOpts);
  return {
    newAllergens,
    alreadyDeclared,
    removedAllergens,
    unknowns: ingDiff.unknownAdded,
    hitsByAllergen,
    ingredientBefore: applied.before,
    ingredientAfter: applied.after,
    recipeBefore,
    recipeAfter,
    proposedContainsLine: proposed.line ?? proposed.note ?? '',
    proposedIngredients: declaresByEmphasis(opts.market ?? 'US') ? emphasizeAllergens(recipeAfter, recipeOpts).text : recipeAfter,
    fixForm: declaresByEmphasis(opts.market ?? 'US') ? 'emphasis' : 'contains_line',
    declared,
    newSpecies: Object.keys(newSpecies).length ? newSpecies : undefined,
  };
}

/** One open change to one ingredient, as a hold's evidence keeps it. */
export interface OpenChange {
  ingredientId: string;
  ingredientAfter: string;
  change?: Change;
}

/**
 * The recipe with every open change in it, oldest first. Two changes to one ingredient are applied one after
 * the other (a whole replacement before an addition), so a label fix answers for all of them.
 */
export function recipeWith(recipe: IngredientLike[], changes: OpenChange[]): { labels: string[]; text: string; after: Map<string, string> } {
  const after = new Map<string, string>();
  const labels = recipe.map((ing) => {
    const seen = new Set<string>();
    const mine = changes.filter((c) => c.ingredientId === ing.id && c.ingredientAfter && !seen.has(c.ingredientAfter) && !!seen.add(c.ingredientAfter));
    if (!mine.length) return ing.label_text;
    const isAdd = (c: OpenChange) => (c.change?.kind === 'add' ? 1 : 0);
    // A label update on another job may have put this addition in the recipe already
    const alreadyIn = (c: OpenChange, t: string) => !!isAdd(c) && !!c.change?.new_ingredient?.value && norm(t).includes(norm(c.change.new_ingredient.value));
    let text = ing.label_text;
    if (mine.length === 1) text = mine[0].ingredientAfter;
    else for (const c of [...mine].sort((x, y) => isAdd(x) - isAdd(y))) if (!alreadyIn(c, text)) text = c.change ? applyChange({ ...ing, label_text: text }, asWritten(c.change)).after : c.ingredientAfter;
    after.set(ing.id, text);
    return text;
  });
  return { labels, text: recipeText(labels), after };
}

/** "tree nuts (pine nut)" for a question about a member of a group. */
export const speciesList = (species: string[] | undefined): string => (species?.length ? ` (${species.map(speciesLabel).join(', ')})` : '');

export function allergenLabel(id: string, market: string = 'US'): string {
  if (id === '?') return 'Unknown';
  const a = (ALLERGENS as any)[id];
  return a?.names?.[market] ?? a?.names?.US ?? Object.values(a?.names ?? {})[0] ?? id;
}
