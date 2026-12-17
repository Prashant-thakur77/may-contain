// Goods-in check: the label on a delivered bag against the statement on file for that ingredient. It finds the
// change nobody sent a notice about. The claim it builds goes through the same pipeline as a supplier note, so
// what this page previews is what the pipeline holds. No model is involved: every field is copied from the bag.
import { analyze, checkPanel, cleanText, parseContainsLine, speciesIn, type AnalyzeOptions } from '@may-contain/rules';
import { applyChange, evaluateProduct, speciesList, type IngredientLike } from '../pipeline/evaluate';
import { norm } from '../pipeline/verify';
import type { Change, ChangeClaim, Field } from '../llm/schema';
import type { SiteData, SiteIngredient } from './registerTypes';
import { allergenName, analyzeOptions, recipeOf } from './registers';
import { unprinted } from './jobStatus';

/** Shown where a change panel names its reader. */
export const GOODS_IN_READER = 'goods-in check';

export type BagVerdict = 'unread' | 'new_allergen' | 'ask' | 'different' | 'matches';

export interface BagAllergen {
  id: string;
  label: string;
  /** The words on the bag that name it. */
  words: string[];
  /** Only in the bag's Contains line, not in its list. */
  containsOnly: boolean;
}

export interface BagProduct {
  productId: string;
  product: string;
  line: string;
  containsLine: string;
  newAllergens: string[];
  printJobs: { issueKey: string; status: string }[];
}

export interface BagCheck {
  verdict: BagVerdict;
  headline: string;
  ingredient: { id: string; name: string; itemCode: string; supplier: string; onFile: string };
  bag: { list: string; containsLine: string; mayContain: string; name: string };
  added: BagAllergen[];
  /** Vague parts the statement on file does not have. */
  vague: string[];
  /** On file, but not on this bag. */
  missing: string[];
  /** Named only in a "may contain" sentence: shown, never held. */
  mayContain: string[];
  products: BagProduct[];
  /** Labels that already miss an allergen the statement on file has. Not news from this bag: the label check's job. */
  labelGaps: string[];
  /** The bag prints another ingredient's item code. */
  otherCode?: { itemCode: string; name: string };
  /** A supplier change can be opened from this bag. */
  canOpen: boolean;
  note: string;
}

const NOTE = 'It compares the words printed on the bag with the statement on file. It does not test what is in the bag.';

// What starts a line or sentence on a bag that is not part of its list
const OTHER_PRINT = /^\s*(?:LOT|BATCH|NET\s+(?:WT|WEIGHT)|GROSS|STORE|KEEP\s+(?:COOL|DRY|REFRIGERATED|FROZEN|IN|AWAY|OUT)|BEST\s+(?:BEFORE|BY)|USE\s+BY|EXP(?:IRY|IRES)?\b|PROD(?:UCTION)?\s+DATE|DISTRIBUTED|MANUFACTURED\s+(?:FOR|BY)|PACKED\s+(?:FOR|BY)|PRODUCED\s+(?:FOR|BY)|PRODUCT\s+OF|COUNTRY|ORIGIN|NUTRITION|ITEM\b|SKU|PO\b|KOSHER|HALAL|REV(?:ISION)?\b|TEL\b|WWW\b)/i;
const HEADING = /\bINGREDIENTS?\b\s*:?/i;

/** The panel on a bag: from its "Ingredients" heading, without lot, weight, storage and address lines. */
export function bagPanel(text: string): string {
  const t = cleanText(text).trim();
  const at = t.search(HEADING);
  const body = at >= 0 ? t.slice(at) : t;
  return body
    .split(/(?<=\.)\s+|\n+/)
    .filter((s, i) => (i === 0 && at >= 0) || !OTHER_PRINT.test(s))
    .join('\n')
    .trim();
}

/** Split on commas that are not inside brackets. */
export function topParts(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of list) {
    if ('([{'.includes(ch)) depth += 1;
    else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === ';') && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((p) => p.trim().replace(/[.\s]+$/, '')).filter(Boolean);
}

const code = (s: string) => s.replace(/[^A-Za-z0-9]/g, '');

/** Ingredients whose item code is printed in the text, spacing and dashes aside. */
export function codesIn(text: string, ingredients: readonly SiteIngredient[]): SiteIngredient[] {
  return ingredients.filter((i) => {
    const c = code(i.itemCode);
    if (c.length < 4 || !/\d/.test(c)) return false;
    return new RegExp(`(?<![A-Za-z0-9])${[...c].join('[\\s\\-\\u2010-\\u2015._/]*')}(?![A-Za-z0-9])`, 'i').test(text);
  });
}

interface Read {
  list: string;
  containsLine: string;
  mayContain: string;
  name: string;
  parts: string[];
  /** Words of the Contains line whose allergen the list does not name. */
  fromContains: string[];
  panel: ReturnType<typeof checkPanel>;
}

function readBag(text: string, name: string, opts: AnalyzeOptions): Read {
  const panel = checkPanel(bagPanel(text), opts);
  const named = new Set(panel.analysis.allergens);
  const fromContains = (panel.containsLine ?? '')
    .replace(/^\s*CONTAINS?\s*:?\s*/i, '')
    .split(/[,;&]|\band\b/i)
    .map((x) => x.trim().replace(/[.\s]+$/, ''))
    .filter((x) => x && parseContainsLine(`CONTAINS: ${x}`, opts.market).some((a) => !named.has(a)));
  return { list: panel.ingredients, containsLine: panel.containsLine ?? '', mayContain: panel.precautionary ?? '', name: name.trim(), parts: topParts(panel.ingredients), fromContains, panel };
}

const likeRow = (ing: SiteIngredient): IngredientLike => ({ id: ing.id, name: ing.name, item_code: ing.itemCode, label_text: ing.labelText, supplier_name: ing.supplierName });

/** The bag as a supplier change. Every value is quoted from the note text, so the quote check still applies. */
export function bagClaim(ing: SiteIngredient, text: string, printedName: string, opts: AnalyzeOptions): { note: string; subject: string; claim: ChangeClaim } {
  const r = readBag(text, printedName, opts);
  const subject = `Goods-in check: ${ing.name} (${ing.itemCode})`;
  const itemLine = `Item: ${ing.itemCode} ${ing.name}`;
  // One plain name is the ingredient itself ("ROASTED PEANUTS"); a list is what it is made of.
  const single = r.parts.length === 1 && !r.name;
  const nameLine = `Name printed on the bag: ${r.name}`;
  const note = [
    `Subject: ${subject}`,
    'Read from the label on a delivered bag, not from a supplier notice.',
    [`Supplier: ${ing.supplierName}`, itemLine, ...(r.name ? [nameLine] : [])].join('\n'),
    [`The label on the bag lists: ${r.list}`, ...(r.containsLine ? [`It also states: ${r.containsLine}`] : []), ...(r.mayContain ? [`It also warns: ${r.mayContain}`] : [])].join('\n'),
    `On file for this item: ${ing.labelText}`,
  ].join('\n\n');
  const part = (value: string, i: number): Field => ({ value, quote: i === 0 ? r.list : value });
  const change: Change = {
    kind: 'reformulate',
    item_code: { value: ing.itemCode, quote: itemLine },
    item_name: { value: ing.name, quote: itemLine },
    ...(single ? { new_ingredient: { value: r.list, quote: r.list } } : r.name ? { new_ingredient: { value: r.name, quote: nameLine } } : {}),
    new_sub_ingredients: [...(single ? [] : r.parts.map(part)), ...r.fromContains.map((value) => ({ value, quote: r.containsLine }))],
  };
  return { note, subject, claim: { supplier: ing.supplierName ? { value: ing.supplierName, quote: `Supplier: ${ing.supplierName}` } : null, changes: [change], unclear: [] } };
}

const low = (xs: string[]) => {
  const l = xs.map((x) => x.toLowerCase());
  return l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
};

/** Compare a bag with the statement on file. Returns null when the ingredient is not known. */
export function checkBag(data: SiteData, ingredientId: string, text: string, printedName = ''): BagCheck | null {
  const ing = data.ingredients.find((i) => i.id === ingredientId);
  if (!ing) return null;
  const opts = analyzeOptions(data);
  const r = readBag(text, printedName, opts);
  const base = {
    ingredient: { id: ing.id, name: ing.name, itemCode: ing.itemCode, supplier: ing.supplierName, onFile: ing.labelText },
    bag: { list: r.list, containsLine: r.containsLine, mayContain: r.mayContain, name: r.name },
    mayContain: r.panel.mayContain.map((a) => allergenName(a, data.market)),
    note: NOTE,
  };
  if (!/[A-Za-z]{3,}/.test(r.list)) {
    return { ...base, verdict: 'unread', headline: 'No ingredient list was read, so there is no verdict. Type the list from the bag, or take the photo again.', added: [], vague: [], missing: [], products: [], labelGaps: [], canOpen: false };
  }
  const change = bagClaim(ing, text, printedName, opts).claim.changes[0]!;
  const applied = applyChange(likeRow(ing), change);
  const before = analyze(applied.before, opts);
  const after = analyze(applied.after, opts);
  const bagOnly = new Set(r.panel.analysis.allergens);
  const labels = new Map(data.labels.map((l) => [l.productId, l]));
  const words = new Map<string, { words: Set<string>; species: Set<string> }>();
  const name = (a: string) => words.get(a) ?? words.set(a, { words: new Set(), species: new Set() }).get(a)!;
  for (const a of after.allergens.filter((x) => !before.allergens.includes(x))) for (const h of after.hits.filter((x) => x.allergen === a)) name(a).words.add(h.matched_text);
  const vague = new Set(after.unknowns.filter((u) => !before.unknowns.some((b) => b.term.toLowerCase() === u.term.toLowerCase())).map((u) => u.term));
  const products: BagProduct[] = [];
  const labelGaps = new Set<string>();
  const was = speciesIn(applied.before, opts);
  for (const p of data.products.filter((x) => x.recipe.includes(ing.id))) {
    const recipe = recipeOf(data, p);
    const label = labels.get(p.id);
    const v = evaluateProduct(recipe.labels, recipe.parts.findIndex((x) => x.ing.id === ing.id), applied, { ingredients_text: label?.ingredientsText ?? '', contains_line: label?.containsLine ?? '', version: label?.version ?? 0 }, opts);
    const fresh = v.newAllergens.filter((a) => !before.allergens.includes(a) || (v.newSpecies?.[a] ?? []).some((x) => !was.get(a)?.has(x)));
    if (fresh.length < v.newAllergens.length) labelGaps.add(p.name);
    for (const a of fresh) {
      for (const h of v.hitsByAllergen[a] ?? []) name(a).words.add(h.matched_text);
      const sp = speciesList(v.newSpecies?.[a]);
      if (sp) name(a).species.add(sp);
    }
    products.push({
      productId: p.id,
      product: p.name,
      line: p.line,
      containsLine: label?.containsLine ?? '',
      newAllergens: fresh.map((a) => `${allergenName(a, data.market)}${speciesList(v.newSpecies?.[a])}`),
      printJobs: data.printJobs.filter((j) => j.productId === p.id && unprinted(j.status)).map((j) => ({ issueKey: j.issueKey, status: j.status })),
    });
  }
  products.sort((a, b) => b.newAllergens.length - a.newAllergens.length || a.product.localeCompare(b.product));
  const added: BagAllergen[] = [...words].map(([id, w]) => ({ id, label: `${allergenName(id, data.market)}${[...w.species][0] ?? ''}`, words: [...w.words], containsOnly: !bagOnly.has(id as never) }));
  const missing = before.allergens.filter((a) => !bagOnly.has(a) && !r.panel.declared.includes(a)).map((a) => allergenName(a, data.market));
  const others = codesIn(text, data.ingredients).filter((i) => i.id !== ing.id);
  const otherCode = others.length && !codesIn(text, [ing]).length ? { itemCode: others[0]!.itemCode, name: others[0]!.name } : undefined;
  const short = products.filter((p) => p.newAllergens.length);
  const gap = low([...new Set(short.flatMap((p) => p.newAllergens))]);
  const reach = !products.length
    ? 'No product on file uses this ingredient.'
    : !short.length
      ? 'Every label that uses it declares that already.'
      : short.length === 1
        ? `The ${short[0]!.product} label does not declare ${gap}.`
        : `${short.length} of the ${products.length} labels that use it do not declare ${gap}.`;
  const verdict: BagVerdict = added.length ? 'new_allergen' : vague.size ? 'ask' : missing.length || otherCode ? 'different' : 'matches';
  const headline =
    verdict === 'new_allergen'
      ? `New on this bag: ${low(added.map((a) => a.label))}. ${reach}`
      : verdict === 'ask'
        ? `This bag lists ${[...vague].map((v) => `"${v}"`).join(', ')}, which the statement on file does not have. Ask ${ing.supplierName || 'the supplier'} what is in it.`
        : verdict === 'different'
          ? otherCode
            ? `This bag prints item code ${otherCode.itemCode}, which is ${otherCode.name} on file. Check that the right bag was delivered.`
            : `This bag does not name ${low(missing)}, which the statement on file has. Check that it is the right item.`
          : 'This bag matches the statement on file: no new allergen and no new vague part.';
  return { ...base, verdict, headline, added, vague: [...vague], missing, products, labelGaps: [...labelGaps], ...(otherCode ? { otherCode } : {}), canOpen: added.length > 0 || vague.size > 0 };
}

/** Same bag text as before, spacing and case aside. */
export const sameBag = (a: string, b: string): boolean => norm(a) === norm(b);

export const BAG_VERDICT: Record<BagVerdict, string> = { unread: 'Not read', new_allergen: 'New allergen', ask: 'Ask the supplier', different: 'Check the item', matches: 'Matches' };
