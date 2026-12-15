// Recall watch: which FDA undeclared-allergen recalls touch an ingredient you buy. The recalls
// reported in the 90 days before a release ship inside the app (scripts/recall-snapshot.mjs), so the
// app makes no outside calls; a pasted recall notice (any country, any sender) is checked the same way.
// Pure functions only (no Forge calls), so the UI mocks and the tests use the same code.
// A recall matches an ingredient when
//   - the recall names the ingredient's supplier (firm, product or reason text), or
//   - the recalled product is the same kind of ingredient (every significant word of the
//     ingredient's name is in the product description) AND the recall's allergen is one the
//     ingredient's statement on file does not declare.
// Allergens come from the rule table reading the recall's reason text; nothing is guessed.
// A match is a reason to ask the supplier, not a finding about the supplier.
import { analyze, ALLERGENS, type AllergenId, type Market } from '@may-contain/rules';
import type { SiteData, SiteIngredient } from './registerTypes';

export interface FdaRecall {
  recallNumber: string;
  eventId: string;
  /** Recall initiation date, YYYY-MM-DD. */
  date: string;
  firm: string;
  product: string;
  reason: string;
  classification: string;
  status: string;
}

export interface RecallMatch {
  recall: FdaRecall;
  why: 'supplier' | 'ingredient';
  /** The words in the recall that made the match. */
  matchedWords: string;
  /** Allergens the recall's reason names (rule table). */
  allergens: { id: AllergenId; label: string }[];
  /** Of those, the ones the ingredient's statement on file does not declare. */
  notOnStatement: { id: AllergenId; label: string }[];
  ingredient: { id: string; name: string; itemCode: string; supplierName: string };
  products: string[];
  /** An open reconfirmation request for this ingredient, if any. */
  requestKey?: string;
}

export interface RecallWatchView {
  source: string;
  fetchedAt: string | null;
  windowDays: number;
  recallsChecked: number;
  allergenRecalls: number;
  matches: RecallMatch[];
  /** The newest allergen recalls checked, so the page shows what the watch reads even with no match. */
  recent: { recall: FdaRecall; allergens: { id: AllergenId; label: string }[] }[];
  canRequest: boolean;
}

/** The result of checking a pasted recall notice. */
export interface PastedRecallView {
  recall: FdaRecall;
  allergens: { id: AllergenId; label: string }[];
  matches: RecallMatch[];
}

export const WINDOW_DAYS = 90;
const ENDPOINT = 'https://api.fda.gov/food/enforcement.json';
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

/** The openFDA query: a date window and the word "undeclared". Nothing about the site is sent. */
export function feedUrl(now = new Date(), skip = 0): string {
  const from = new Date(now.getTime() - WINDOW_DAYS * 86400000);
  const search = `reason_for_recall:undeclared AND report_date:[${ymd(from)} TO ${ymd(now)}]`;
  return `${ENDPOINT}?${new URLSearchParams({ search, limit: '1000', skip: String(skip) }).toString()}`;
}
export const SOURCE = 'openFDA food enforcement reports (US FDA), shipped with this app version';

const CORP = new Set(['inc', 'incorporated', 'llc', 'l', 'c', 'ltd', 'limited', 'co', 'corp', 'corporation', 'company', 'the', 'dba', 'plc', 'gmbh', 'sa', 'bv', 'usa', 'us', 'and']);
const STOP = new Set(['and', 'with', 'the', 'of', 'for', 'in', 'a', 'an', 'organic', 'natural', 'style', 'pure', 'fine', 'grade', 'premium', 'bulk', 'kg', 'lb', 'lbs', 'oz', 'g']);

export const normalise = (s: string) =>
  ` ${s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()} `;

const words = (s: string, drop: Set<string>) => normalise(s).trim().split(' ').filter((w) => w && !drop.has(w));

/** Whole-word phrase match on normalised text; a trailing "s" or "es" is allowed on the last word. */
function hasPhrase(hay: string, phrase: string[]): boolean {
  if (!phrase.length) return false;
  const last = phrase[phrase.length - 1];
  const head = phrase.slice(0, -1).join(' ');
  const forms = [last, `${last}s`, `${last}es`, last.replace(/s$/, '')];
  return forms.some((f) => hay.includes(` ${head ? `${head} ` : ''}${f} `));
}

// Words that make a product something other than a plain ingredient: "chocolate covered raisins",
// "sea salt crackers". A kind match is refused when the product name has one of these.
const COMPOUND = new Set(['covered', 'coated', 'dipped', 'filled', 'flavored', 'flavoured', 'with', 'mix', 'trail', 'topped', 'stuffed', 'glazed', 'swirl', 'and',
  'cracker', 'crackers', 'bar', 'bars', 'pretzel', 'pretzels', 'cookie', 'cookies', 'cake', 'cakes', 'bread', 'muffin', 'muffins', 'pie', 'pies', 'sauce', 'dressing',
  'candy', 'candies', 'snack', 'snacks', 'stick', 'sticks', 'soup', 'salad', 'sandwich', 'pizza', 'pasta', 'ravioli', 'granola', 'cereal', 'fudge', 'caramels',
  'truffle', 'truffles', 'brownie', 'brownies', 'wafer', 'wafers', 'kit', 'meal', 'dip', 'spread', 'jerky', 'sausage', 'links', 'ice', 'yogurt', 'bites', 'clusters',
  'marinade', 'rub', 'blend']);
const singular = (w: string) => w.replace(/(?:es|s)$/, '');

/**
 * Same kind of ingredient: the ingredient's name has at least two significant words ("ground
 * ginger", "dark brown sugar"; a one-word name such as "Butter" matches by supplier only), those
 * words end the product's name, and the product is not a compound such as "dark chocolate raisins"
 * or "sea salt crackers".
 */
export function sameKind(productRaw: string[], ingredient: string[], wholeName: string[] = productRaw): boolean {
  if (ingredient.length < 2 || productRaw.length < ingredient.length) return false;
  const ing = new Set(ingredient.map(singular));
  if (wholeName.some((w) => COMPOUND.has(w) && !ing.has(singular(w)))) return false;
  const tail = productRaw.slice(-ingredient.length).map(singular);
  if (!ingredient.map(singular).every((w, i) => w === tail[i])) return false;
  // "Peanut butter chocolate chunk" is not chocolate chunks: an allergen named before the
  // ingredient's words makes it a different product.
  const before = productRaw.slice(0, -ingredient.length).join(' ');
  const own = new Set(analyze(ingredient.join(' ')).allergens);
  return !analyze(before).allergens.some((a) => !own.has(a));
}

/** The product's name: the description before any ingredient list or packaging detail. */
export function productName(description: string): string {
  return description.split(/\bingred|\bcontains\s*:|---|\bnet w(?:t|eight)\b|\bupc\b|\blot\b/i)[0].slice(0, 160);
}

export function supplierWords(name: string): string[] {
  const w = words(name, CORP);
  // A one-word supplier name must be long enough not to match ordinary words ("Gold", "Best").
  return w.length >= 2 || (w[0]?.length ?? 0) >= 6 ? w : [];
}

export function ingredientWords(name: string): string[] {
  return words(name, STOP).filter((w) => w.length >= 3 && !/^\d+$/.test(w));
}

const label = (id: AllergenId, market: Market) => ALLERGENS[id]?.names[market] ?? ALLERGENS[id]?.names.US ?? id;

export function recallAllergens(r: FdaRecall, market: Market = 'US'): AllergenId[] {
  return [...new Set(analyze(r.reason, { market, declareRefinedOils: true }).hits.map((h) => h.allergen))].sort() as AllergenId[];
}

export function matchRecalls(recalls: FdaRecall[], data: Pick<SiteData, 'ingredients' | 'products' | 'statements' | 'market'>): RecallMatch[] {
  const market = data.market ?? 'US';
  const onFile = new Map<string, Set<AllergenId>>();
  const allergensOnFile = (ing: SiteIngredient) => {
    if (!onFile.has(ing.id)) onFile.set(ing.id, new Set(analyze(`${ing.statement} ${ing.labelText}`, { market, declareRefinedOils: true }).allergens));
    return onFile.get(ing.id)!;
  };
  const out: RecallMatch[] = [];
  for (const r of recalls) {
    const ids = recallAllergens(r, market);
    if (!ids.length) continue;
    const firmText = normalise(r.firm);
    const allText = normalise(`${r.firm} ${r.product} ${r.reason}`);
    const productWhole = normalise(productName(r.product)).trim().split(' ');
    const productHead = normalise(productName(r.product).split(/[;,(]/)[0] ?? '').trim().split(' ').filter((w) => w && !/^\d/.test(w) && !['oz', 'lb', 'lbs', 'kg', 'g', 'ct'].includes(w));
    for (const ing of data.ingredients) {
      const sw = supplierWords(ing.supplierName);
      const iw = ingredientWords(ing.name);
      const declared = allergensOnFile(ing);
      const missing = ids.filter((a) => !declared.has(a));
      let why: RecallMatch['why'] | null = null;
      let matched = '';
      if (sw.length && (hasPhrase(firmText, sw) || hasPhrase(allText, sw))) {
        why = 'supplier';
        matched = sw.join(' ');
      } else if (iw.length && missing.length && sameKind(productHead, iw, productWhole)) {
        why = 'ingredient';
        matched = iw.join(' ');
      }
      if (!why) continue;
      out.push({
        recall: r,
        why,
        matchedWords: matched,
        allergens: ids.map((id) => ({ id, label: label(id, market) })),
        notOnStatement: missing.map((id) => ({ id, label: label(id, market) })),
        ingredient: { id: ing.id, name: ing.name, itemCode: ing.itemCode, supplierName: ing.supplierName },
        products: data.products.filter((p) => p.recipe.includes(ing.id)).map((p) => p.name),
        requestKey: data.statements.find((s) => s.ingredientId === ing.id && s.requestKey && !s.reconfirmedAt)?.requestKey ?? undefined,
      });
    }
  }
  // When a recall names a supplier and also one of that supplier's ingredients, keep only the
  // ingredients it names; otherwise every ingredient from that supplier is listed.
  const named = (m: RecallMatch) => {
    const iw = ingredientWords(m.ingredient.name);
    const t = normalise(`${m.recall.product} ${m.recall.reason}`);
    return iw.length > 0 && iw.every((w) => hasPhrase(t, [w]));
  };
  const narrowed = out.filter((m) => {
    if (m.why !== 'supplier' || named(m)) return true;
    return !out.some((o) => o !== m && o.why === 'supplier' && o.recall.recallNumber === m.recall.recallNumber && o.ingredient.supplierName === m.ingredient.supplierName && named(o));
  });
  const rank = (m: RecallMatch) => (m.why === 'supplier' ? 0 : 1);
  return narrowed.sort((a, b) => rank(a) - rank(b) || b.recall.date.localeCompare(a.recall.date) || a.ingredient.name.localeCompare(b.ingredient.name));
}

export function recentAllergenRecalls(recalls: FdaRecall[], market: Market = 'US', n = 12): RecallWatchView['recent'] {
  return recalls
    .map((r) => ({ recall: r, allergens: recallAllergens(r, market).map((id) => ({ id, label: label(id, market) })) }))
    .filter((x) => x.allergens.length)
    .sort((a, b) => b.recall.date.localeCompare(a.recall.date))
    .slice(0, n);
}

/** Turn one openFDA enforcement record into the fields the watch keeps. */
export function fromOpenFda(r: any): FdaRecall {
  const d = String(r?.recall_initiation_date ?? '');
  return {
    recallNumber: String(r?.recall_number ?? ''),
    eventId: String(r?.event_id ?? ''),
    date: /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d,
    firm: String(r?.recalling_firm ?? '').slice(0, 160),
    product: String(r?.product_description ?? '').replace(/\s+/g, ' ').slice(0, 400),
    reason: String(r?.reason_for_recall ?? '').replace(/\s+/g, ' ').slice(0, 500),
    classification: String(r?.classification ?? ''),
    status: String(r?.status ?? ''),
  };
}

/** A pasted recall notice, read as one recall: the first line is the product, the whole text the reason. */
export function pastedRecall(text: string): FdaRecall {
  const clean = text.replace(/\r/g, '').trim().slice(0, 4000);
  const first = clean.split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return { recallNumber: 'pasted', eventId: '', date: new Date().toISOString().slice(0, 10), firm: '', product: first.slice(0, 200), reason: clean.replace(/\s+/g, ' '), classification: '', status: '' };
}

export function checkPasted(text: string, data: Pick<SiteData, 'ingredients' | 'products' | 'statements' | 'market'>): PastedRecallView {
  const r = pastedRecall(text);
  const market = data.market ?? 'US';
  return { recall: r, allergens: recallAllergens(r, market).map((id) => ({ id, label: label(id, market) })), matches: matchRecalls([r], data) };
}

/** Text added to a reconfirmation request opened from a recall match. */
export function recallNote(m: Pick<RecallMatch, 'recall' | 'why' | 'notOnStatement' | 'allergens'>): string {
  const al = (m.notOnStatement.length ? m.notOnStatement : m.allergens).map((a) => a.label.toLowerCase()).join(', ');
  const which = m.recall.recallNumber === 'pasted' ? 'A recall notice we received' : `FDA recall ${m.recall.recallNumber} (${m.recall.date})`;
  return `Why we are asking now: ${which} ${m.why === 'supplier' ? 'names your company' : 'is for the same kind of ingredient'}, for undeclared ${al}. We are not saying it affects what you send us; please confirm whether it does.`;
}
