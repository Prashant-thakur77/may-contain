// Reading and writing what is printed on a label, apart from the ingredient list itself:
//   - parseContainsLine / formatContainsLine: "Contains: wheat, milk, soy" to allergen ids and back, in
//     each market's wording (the EU and UK fix is emphasis in the ingredient list, not a Contains line).
//   - emphasize / emphasizeAllergens / parseEmphasis: the allergen words to set in bold where the declaration
//     is emphasis inside the list (EU, UK, ANZ), written as **WORD** in stored text, and reading them back.
//   - isPrecautionaryOnly / splitLabel: tell a declaration ("Contains") from precautionary wording ("may
//     contain", "made in a facility that also handles") and split a whole panel into its parts.
//   - checkProposedLabelFix: refuse a fix that only adds "may contain" for an allergen in the recipe, or
//     that leaves an allergen undeclared (off the Contains line, or not emphasised in an EU/UK list).
import { analyze, citation, marketAllergens } from './engine.js';
import { TABLE } from './generated/table.js';
import type { AllergenId, AnalyzeOptions, Citation, Hit, Market, Span } from './types.js';

// ---------------------------------------------------------------------------------------------
// Contains lines

const TREE_NUTS = new Set(['ALMOND', 'PECAN', 'WALNUT', 'CASHEW', 'HAZELNUT', 'FILBERT', 'PISTACHIO', 'MACADAMIA', 'BRAZIL', 'PINE', 'HEARTNUT', 'PIGNOLI', 'PIGNOLIA', 'PINON', 'QUEENSLAND', 'BUSH']);
const FISH = new Set('FISH ANCHOVY ANCHOVIES SALMON TUNA COD POLLOCK TILAPIA CATFISH HADDOCK TROUT SARDINE SARDINES MACKEREL HAKE SWAI SWORDFISH HALIBUT FLOUNDER SOLE BASA HERRING SNAPPER GROUPER MAHI BONITO WHITEFISH PANGASIUS'.split(' '));
const CRUSTACEANS = new Set('SHELLFISH CRUSTACEAN CRUSTACEANS SHRIMP SHRIMPS CRAB CRABS LOBSTER LOBSTERS CRAYFISH CRAWFISH PRAWN PRAWNS KRILL LANGOUSTINE LANGOUSTINES SCAMPI'.split(' '));
const MOLLUSCS = new Set('MOLLUSC MOLLUSCS MOLLUSK MOLLUSKS MOLLUSCAN CLAM CLAMS OYSTER OYSTERS SCALLOP SCALLOPS MUSSEL MUSSELS SQUID OCTOPUS CALAMARI SNAIL SNAILS ABALONE CUTTLEFISH WHELK WHELKS COCKLE COCKLES'.split(' '));
const GLUTEN = new Set('GLUTEN BARLEY RYE OAT OATS SPELT KAMUT TRITICALE'.split(' '));

function tokenToAllergen(token: string): AllergenId | null {
  const w = token.trim();
  const base = w.replace(/ NUTS?$/, '').replace(/S$/, '');
  if (w.startsWith('MILK')) return 'milk';
  if (w.startsWith('EGG')) return 'egg';
  if (w === 'WHEAT') return 'wheat';
  if (w.startsWith('SOY')) return 'soy';
  if (w === 'TREENUT' || w === 'TREENUTS') return 'tree_nut';
  if (w.startsWith('PEANUT') || w === 'GROUNDNUT' || w === 'GROUNDNUTS') return 'peanut';
  if (w === 'SESAME') return 'sesame';
  if (TREE_NUTS.has(base) || TREE_NUTS.has(w.replace(/ NUTS?$/, ''))) {
    // "PINE" and "BRAZIL" only count with "NUT(S)"; the rest count on their own
    if ((base === 'PINE' || base === 'BRAZIL' || base === 'QUEENSLAND' || base === 'BUSH') && !/ NUTS?$/.test(w)) return null;
    return 'tree_nut';
  }
  if (CRUSTACEANS.has(w)) return 'crustacean';
  if (MOLLUSCS.has(w)) return 'mollusc';
  if (FISH.has(w)) return 'fish';
  if (GLUTEN.has(w)) return 'gluten';
  if (w === 'CELERY' || w === 'CELERIAC') return 'celery';
  if (w === 'MUSTARD') return 'mustard';
  if (w === 'LUPIN' || w === 'LUPINS' || w === 'LUPINE') return 'lupin';
  if (/^(?:SULPHITES?|SULFITES?|METABISULPHITES?|METABISULFITES?)$/.test(w)) return 'sulphite';
  return null;
}

/**
 * Allergens named anywhere in a statement (port of eval/build_set.py `norm()`, in v2 ids), whatever it says
 * about them. Use it for precautionary lines; for what a label declares, use parseContainsLine().
 * Tree nut names, fish species, crustaceans and molluscs map to their group; "TREE NUTS (COCONUT)"
 * declares nothing. With a market, ids are mapped to that market (wheat counts as cereals containing
 * gluten in the EU/UK) and allergens the market does not regulate are dropped.
 */
export function allergensNamed(line: string, market?: Market): AllergenId[] {
  const t = line.toUpperCase().replace(/SULPHUR DIOXIDE|SULFUR DIOXIDE/g, 'SULPHITES');
  const found: AllergenId[] = [];
  const add = (a: AllergenId): void => {
    if (!found.includes(a)) found.push(a);
  };
  for (const w of t.match(/[A-Z]+(?: NUTS?)?/g) ?? []) {
    const a = tokenToAllergen(w);
    if (a) add(a);
  }
  if (t.includes('TREE NUT')) {
    const paren = /TREE ?NUTS?\s*\(([^)]*)\)/.exec(t);
    const inside = paren ? new Set((paren[1] as string).match(/[A-Z]+/g) ?? []) : null;
    const coconutOnly = inside !== null && [...inside].every((x) => x === 'COCONUT' || x === 'AND');
    if (!coconutOnly) add('tree_nut');
  }
  if (!market) return found;
  const out: AllergenId[] = [];
  const keep = new Set(marketAllergens(market));
  const push = (a: AllergenId): void => {
    if (keep.has(a) && !out.includes(a)) out.push(a);
  };
  for (const a of found) {
    if (a === 'wheat') {
      push('wheat');
      push('gluten'); // wheat is a cereal containing gluten wherever gluten is regulated
    } else push(a);
  }
  return out;
}

/**
 * Allergens a printed "Contains" statement declares. Wording that declares nothing is left out first, so
 * "May contain peanuts", "made in a facility that also handles peanuts" and "peanut free" are not read as
 * declaring peanut.
 */
export function parseContainsLine(line: string, market?: Market): AllergenId[] {
  return allergensNamed(declarationText(line), market);
}

export interface ContainsLineFormat {
  market: Market;
  /** The statement to print, or null where the declaration is emphasis inside the list (EU/UK). */
  line: string | null;
  note: string | null;
  citation: Citation;
}

const SPECIES_NOTE = 'Name the specific tree nut, fish or crustacean species (FDA Q&A C.5-C.6).';

/** Build the "Contains" statement for a market, keeping the order given. */
export function formatContainsLine(allergens: readonly AllergenId[], market: Market): ContainsLineFormat {
  const keep = new Set(marketAllergens(market));
  const ids = [...new Set(allergens)].filter((a) => keep.has(a));
  const names = ids.map((a) => TABLE.allergens[a].names[market] as string);
  switch (market) {
    case 'US':
      return {
        market,
        line: names.length ? `Contains: ${names.join(', ')}` : null,
        note: ids.some((a) => a === 'tree_nut' || a === 'fish' || a === 'crustacean') ? SPECIES_NOTE : null,
        citation: citation('fda_qa'),
      };
    case 'CA':
      return { market, line: names.length ? `Contains: ${names.join(', ')}` : null, note: null, citation: citation('cfia') };
    case 'ANZ':
      return {
        market,
        line: names.length ? `Contains ${names.map((n) => n.toLowerCase()).join(', ')}` : null,
        note: 'PEAL: print this statement in bold next to the ingredient list, and bold each allergen inside the list too.',
        citation: citation('fsanz'),
      };
    case 'EU':
    case 'UK':
      return {
        market,
        line: null,
        note:
          'No separate Contains line when there is an ingredient list: emphasise each allergen inside the list ' +
          '(bold, for example), as Regulation (EU) 1169/2011 Article 21 requires.',
        citation: citation(market === 'EU' ? 'eu_art21' : 'fsa_guidance'),
      };
  }
}

export interface Emphasis {
  /** The text with each matched allergen word wrapped as **WORD**. */
  text: string;
  /** The merged spans that were emphasised, in order. */
  spans: Span[];
}

/** Emphasise the hits inside an ingredient list (the EU/UK and ANZ declaration form). */
export function emphasize(text: string, hits: readonly Pick<Hit, 'span'>[]): Emphasis {
  const sorted = hits.map((h) => [h.span[0], h.span[1]] as Span).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const spans: Span[] = [];
  for (const s of sorted) {
    const last = spans[spans.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else spans.push([s[0], s[1]]);
  }
  let out = '';
  let pos = 0;
  for (const [s, e] of spans) {
    out += `${text.slice(pos, s)}**${text.slice(s, e)}**`;
    pos = e;
  }
  return { text: out + text.slice(pos), spans };
}

/** True where the market declares allergens by emphasis inside the ingredient list, with no Contains line (EU, UK). */
export function declaresByEmphasis(market: Market): boolean {
  return market === 'EU' || market === 'UK';
}

/** Emphasise every allergen the rules find in an ingredient list (site synonyms included when given). */
export function emphasizeAllergens(text: string, opts: AnalyzeOptions = {}): Emphasis {
  return emphasize(text, analyze(text, opts).hits);
}

/**
 * Read **WORD** emphasis back: the text without the markers and the emphasised spans in it. A marker with
 * no partner is dropped and emphasises nothing.
 */
export function parseEmphasis(text: string): Emphasis {
  const parts = text.split('**');
  const paired = parts.length % 2 === 1 ? parts.length : parts.length - 1;
  let plain = '';
  const spans: Span[] = [];
  parts.forEach((part, i) => {
    if (i % 2 === 1 && i < paired && part.length) spans.push([plain.length, plain.length + part.length]);
    plain += part;
  });
  return { text: plain, spans };
}

// ---------------------------------------------------------------------------------------------
// Precautionary wording and panels

const PRECAUTIONARY_SOURCE =
  '\\bMAY\\s+(?:ALSO\\s+)?CONTAIN\\b' +
  '|\\b(?:PRODUCED|MANUFACTURED|MADE|PROCESSED|PACKED|PACKAGED|PREPARED|BAKED)\\s+(?:IN|ON|AT|USING)\\s+(?:AN?\\s+|OUR\\s+|THE\\s+(?:SAME\\s+)?)?(?:FACILITY|FACTORY|PLANT|SITE|KITCHEN|BAKERY|SHARED|EQUIPMENT|LINES?)\\b' +
  '|\\b(?:MADE|PRODUCED|MANUFACTURED)\\s+ON\\s+SHARED\\s+EQUIPMENT\\b' +
  '|\\bSHARED\\s+(?:EQUIPMENT|FACILITY)\\b' +
  '|\\bNOT\\s+SUITABLE\\s+FOR\\s+(?:PEOPLE|CONSUMERS|THOSE|ANYONE)\\s+WITH\\b' +
  '|\\bTRACES?\\s+OF\\b';
const PRECAUTIONARY = new RegExp(PRECAUTIONARY_SOURCE, 'i');
// "Contains" as a declaration, not "may contain" and not "a facility that also contains"
const DECLARATION = /(?<!\b(?:THAT|WHICH)\s+(?:ALSO\s+)?)\bCONTAINS\b/i;

// Wording that names an allergen without declaring it: precautionary sentences, other sites' habits, and "free
// from". Wider than PRECAUTIONARY on purpose: it is only used on a statement that should be a declaration, where
// leaving a word out costs a question and counting it would let an undeclared allergen through.
const NOT_DECLARED = new RegExp(
  PRECAUTIONARY_SOURCE +
    '|\\bMAY\\s+(?:ALSO\\s+)?(?:BE|HAVE|INCLUDE)\\b' +
    '|\\b(?:PEUT\\s+CONTENIR|PUEDE\\s+CONTENER)\\b' +
    '|\\b(?:FACILITY|FACTORY|PLANT|SITE|KITCHEN|BAKERY|EQUIPMENT|LINES?)\\s+(?:THAT|WHICH|WHERE)\\b' +
    '|\\bALSO\\s+(?:HANDLES?|PROCESS(?:ES)?|USES?|PACKS?|MAKES?|PRODUCES?|STORES?)\\b' +
    '|\\bFREE\\s+(?:FROM|OF)\\b' +
    "|\\b(?:CONTAINS?\\s+NO|DOES\\s+NOT|DO\\s+NOT|DOESN'T|NOT|NO|WITHOUT)\\b",
  'i',
);
const DECLARES = /(?<!\b(?:THAT|WHICH)\s+(?:ALSO\s+)?)\bCONTAINS\b(?!\s+NO\b)/i;
const X_FREE = /\b(?:[A-Z]+\s+(?:AND|OR|&)\s+)*(?:TREE\s+NUT|[A-Z]+)[\s-]+FREE\b(?![\s-]*(?:RANGE|FROM\b|OF\b))/gi;

/** The part of a statement that declares something: each sentence up to wording that declares nothing. */
export function declarationText(statement: string): string {
  const out: string[] = [];
  for (const sentence of statement.replace(X_FREE, ' ').split(/(?<=[.;!])\s+|\n+/)) {
    let rest = sentence;
    for (let m = NOT_DECLARED.exec(rest); m; m = NOT_DECLARED.exec(rest)) {
      out.push(rest.slice(0, m.index).replace(LEAD_BEFORE, ''));
      // "May contain nuts, contains milk": a declaration can start again in the same sentence
      const tail = rest.slice(m.index + m[0].length);
      const again = DECLARES.exec(tail);
      rest = again ? tail.slice(again.index) : '';
    }
    out.push(rest);
  }
  return out.map((x) => x.trim()).filter(Boolean).join(' ');
}

/** True when the text uses precautionary ("may contain") wording and declares nothing outright. */
export function isPrecautionaryOnly(text: string): boolean {
  return PRECAUTIONARY.test(text) && !DECLARATION.test(text);
}

export interface SplitLabel {
  ingredients: string;
  containsLine: string | null;
  precautionary: string | null;
}

const INGREDIENTS_PREFIX = /\bINGREDIENTS?\s*(?::|-|–|—)\s*/i;
const CONTAINS_SOURCE = '(?:ALLERGENS?(?:\\s+INFORMATION)?\\s*:\\s*(?:CONTAINS\\b\\s*:?\\s*)?|CONTAINS\\b\\s*:?\\s*)';
// Global and sticky regexes keep state in lastIndex, so each helper makes its own.
const containsG = (): RegExp => new RegExp(`\\b${CONTAINS_SOURCE}`, 'gi');
const CONTAINS_AT = new RegExp(CONTAINS_SOURCE, 'iy');
// What may come before precautionary wording in the same sentence: a heading ("ALLERGY ADVICE:"), a
// reason clause ("DUE TO PROCESSING ON SHARED EQUIPMENT, MAY CONTAIN …") and "THIS PRODUCT IS/WAS".
const PRECAUTIONARY_LEAD =
  '(?:(?:ALLERG(?:Y|EN)S?\\s+(?:ADVICE|INFORMATION|WARNING|STATEMENT)|WARNING|NOTE|CAUTION)\\s*:?\\s*)?' +
  '(?:(?:DUE\\s+TO|BECAUSE\\s+OF|AS\\s+A\\s+RESULT\\s+OF)\\b[^.;!\\n]{0,100}?)?' +
  '(?:(?:THIS\\s+)?PRODUCT\\s+(?:IS\\s+|WAS\\s+)?|IT\\s+(?:IS\\s+|WAS\\s+))?';
const PRECAUTIONARY_AT = new RegExp(`${PRECAUTIONARY_LEAD}(?:${PRECAUTIONARY_SOURCE})`, 'iy');
const LEAD_BEFORE = new RegExp(`${PRECAUTIONARY_LEAD}$`, 'i');

// Sentences after the statements that are neither ingredients nor allergen statements ("CAUTION: STEMS
// MAY BE HARD", "STORE IN A COOL, DRY PLACE", "DISTRIBUTED BY …"). They may follow the statements that
// close a panel, as long as they name no allergen.
const ADVISORY_AT =
  /(?:CAUTION|WARNING|NOTE|IMPORTANT|STORE|STORAGE|KEEP|REFRIGERATE|FREEZE|ONCE\s+OPENED|AFTER\s+OPENING|BEST\s+(?:BEFORE|BY)|USE\s+BY|SELL\s+BY|ENJOY\s+BY|SHAKE|DISTRIBUTED|(?:MANUFACTURED|PACKED|PACKAGED|PRODUCED|MADE|IMPORTED|BOTTLED)\s+(?:FOR|BY)|(?:MADE|PRODUCED|PACKED)\s+IN\s+(?!AN?\b|OUR\b|THE\b|SHARED\b)|PRODUCT\s+OF|NET\s+(?:WT|WEIGHT)|SERVING|NUTRITION|CHOKING|QUESTIONS|COMMENTS)\b/iy;
// "BAKED IN A PEANUT FREE FACILITY": says what is not there
const FREE_FROM = /^(?:THIS\s+PRODUCT\s+(?:IS\s+|WAS\s+)?)?(?:MADE|PRODUCED|MANUFACTURED|PROCESSED|PACKED|PACKAGED|PREPARED|BAKED)\s+(?:IN|ON|AT)\b[^.\n]*\bFREE\s+(?:FACILITY|FACTORY|PLANT|SITE|KITCHEN|BAKERY|ENVIRONMENT|PREMISES|EQUIPMENT|LINES?)\b/i;
const ALLERGEN_POINTER = /^FOR\s+ALLERGENS?\b[^.]*\bSEE\b/i;

/** An advisory sentence starting exactly at `pos` that names no allergen, or null. */
function advisoryAt(text: string, pos: number): Span | null {
  ADVISORY_AT.lastIndex = pos;
  const isPointer = ALLERGEN_POINTER.test(text.slice(pos, pos + 200));
  const end = statementEnd(text, pos, false);
  const isFreeFrom = FREE_FROM.test(text.slice(pos, end));
  if (!isPointer && !isFreeFrom && !ADVISORY_AT.test(text)) return null;
  const sentence = isFreeFrom ? text.slice(pos, end).replace(X_FREE, ' ') : text.slice(pos, end);
  if (isPointer) return [pos, end];
  if (allergensNamed(sentence).length > 0 || analyze(sentence).allergens.length > 0) return null;
  return [pos, end];
}

/** End of a statement starting at `from`: a newline, a full stop followed by space or the end, or new precautionary wording. */
function statementEnd(text: string, from: number, stopAtPrecautionary: boolean): number {
  const re = /\n|\.(?=\s|$)/g;
  re.lastIndex = from;
  const m = re.exec(text);
  let end = m ? m.index : text.length;
  if (stopAtPrecautionary) {
    const pg = new RegExp(PRECAUTIONARY_SOURCE, 'gi');
    pg.lastIndex = from;
    const p = pg.exec(text);
    if (p && p.index < end) end = p.index;
  }
  return end;
}

/** True when the text closes a bracket it never opened, i.e. it sits inside an ingredient's brackets. */
function closesUnopened(s: string): boolean {
  let depth = 0;
  for (const ch of s) {
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth -= 1;
      if (depth < 0) return true;
    }
  }
  return false;
}

/** "MILK, SOY AND TREE NUTS (ALMONDS)": short items, nearly all of them allergen names. */
function looksLikeAllergenList(content: string): boolean {
  const items = content
    .replace(/\([^)]*\)/g, ' ')
    .split(/,|;|&|\bAND\b|\//i)
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
  if (items.length === 0) return false;
  if (items.some((x) => x.split(/\s+/).length > 4)) return false;
  const named = items.filter((x) => allergensNamed(x).length > 0 || /^COCONUTS?$/i.test(x)).length;
  return allergensNamed(content).length > 0 && named / items.length >= 0.7;
}

/** A Contains statement starting exactly at `pos`, or null. */
function containsAt(text: string, pos: number): Span | null {
  CONTAINS_AT.lastIndex = pos;
  const m = CONTAINS_AT.exec(text);
  if (!m) return null;
  const before = text.slice(Math.max(0, pos - 20), pos);
  if (/\bMAY\s+(?:ALSO\s+)?$/i.test(before) || /\b(?:THAT|WHICH)\s+(?:ALSO\s+)?$/i.test(before)) return null;
  // "MAY CONTAIN THE FOLLOWING ALLERGENS: PEANUTS" declares nothing
  const sentence = /[^.;!\n]*$/.exec(text.slice(0, pos))?.[0] ?? '';
  if (!/CONTAINS/i.test(m[0]) && /\bMAY\s+(?:ALSO\s+)?CONTAIN\b/i.test(sentence)) return null;
  const contentStart = pos + m[0].length;
  const end = statementEnd(text, contentStart, true);
  const content = text.slice(contentStart, end);
  if (closesUnopened(content)) return null; // e.g. "FLAVORING (CONTAINS MILK)": part of an ingredient
  if (/^\s*(?:\d|LESS\b|ONE\b|NO\b|NOT\b|UP\b|ANY\b)/i.test(content)) return null;
  if (!looksLikeAllergenList(content)) return null;
  return [pos, end];
}

/** A precautionary sentence starting exactly at `pos`, or null. */
function precautionaryAt(text: string, pos: number): Span | null {
  PRECAUTIONARY_AT.lastIndex = pos;
  if (!PRECAUTIONARY_AT.test(text)) return null;
  // the sentence runs to its full stop, or to a Contains statement that follows it
  let end = statementEnd(text, pos, false);
  const cg = containsG();
  cg.lastIndex = pos + 1;
  for (let c = cg.exec(text); c && c.index < end; c = cg.exec(text)) {
    if (containsAt(text, c.index)) {
      end = c.index;
      break;
    }
  }
  const sentence = text.slice(pos, end);
  if (closesUnopened(sentence) || sentence.length > 300) return null;
  return [pos, end];
}

/** True when nothing but Contains statements, precautionary sentences, advisory sentences and punctuation follows `pos`. */
function onlyStatementsFrom(text: string, pos: number): boolean {
  for (;;) {
    while (pos < text.length && /[\s.;,:]/.test(text[pos] as string)) pos += 1;
    if (pos >= text.length) return true;
    const next = containsAt(text, pos) ?? precautionaryAt(text, pos) ?? advisoryAt(text, pos);
    if (!next || next[1] <= pos) return false;
    pos = next[1];
  }
}

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim().replace(/[.;,\s]+$/, '');

/** The list without closing sentences that only say what is not there ("PEANUT FREE.", "MADE IN A NUT-FREE FACILITY."). */
function withoutFreeFrom(list: string): string {
  let out = list;
  for (;;) {
    const m = /^([\s\S]*[^\s.;!])\s*[.;!]\s+([^.;!]+)$/.exec(out);
    if (!m) return out;
    const left = (m[2] as string).replace(X_FREE, ' ');
    const says = FREE_FROM.test(m[2] as string) || (left !== m[2] && !/[A-Z]{2,}/i.test(left.replace(/\b(?:AND|OR)\b/gi, '')));
    if (!says || analyze(left).allergens.length > 0) return out;
    out = clean(m[1] as string);
  }
}

/**
 * Split a printed panel into its ingredient list, its "Contains" statement and any precautionary
 * ("may contain", "produced in a facility that…") wording. The statements are the ones that close
 * the panel: a "CONTAINS: MILK" inside a component's ingredient list stays in the ingredients.
 */
export function splitLabel(text: string): SplitLabel {
  const { begin, contains, precautionary } = splitSpans(text);
  const cut = Math.min(contains?.[0] ?? text.length, precautionary?.[0] ?? text.length);
  return {
    ingredients: withoutFreeFrom(clean(text.slice(begin, Math.max(begin, cut)))),
    containsLine: contains ? clean(text.slice(contains[0], contains[1])) : null,
    precautionary: precautionary ? clean(text.slice(precautionary[0], precautionary[1])) || null : null,
  };
}

export interface PanelCheck extends SplitLabel {
  /** The rules on the ingredient list alone. */
  analysis: ReturnType<typeof analyze>;
  /** Allergens the printed Contains line declares. */
  declared: AllergenId[];
  /** In the list but not in the Contains line; empty when the panel has no Contains line. */
  undeclared: AllergenId[];
  /** Allergens the "may contain" wording names. */
  mayContain: AllergenId[];
}

/**
 * Check pasted label text, which may be a bare list or a whole panel. The rules run on the list only, so
 * "may contain peanuts" or "baked in a peanut free facility" is not read as an ingredient.
 */
export function checkPanel(text: string, opts: AnalyzeOptions = {}): PanelCheck {
  const split = splitLabel(text);
  const analysis = analyze(split.ingredients, opts);
  const declared = split.containsLine ? parseContainsLine(split.containsLine, opts.market) : [];
  return {
    ...split,
    analysis,
    declared,
    undeclared: split.containsLine ? analysis.allergens.filter((a) => !declared.includes(a)) : [],
    mayContain: split.precautionary ? allergensNamed(split.precautionary, opts.market) : [],
  };
}

// After a comma, only "may (also) contain" and "made/produced in a facility / on shared equipment" start a
// precautionary sentence, and never "may contain one or more of …" or a list joined by "and/or": those name
// ingredients that are (or may be) in the product, so they are declarations, not cross-contact wording.
const COMMA_PRECAUTIONARY = /^(?:MAY\s+(?:ALSO\s+)?CONTAIN\b|(?:PRODUCED|MANUFACTURED|MADE|PROCESSED|PACKED|PACKAGED|PREPARED|BAKED)\s+(?:IN|ON|AT|USING)\b)/i;
const AND_OR_LIST = /\bMAY\s+(?:ALSO\s+)?CONTAIN\s*:?\s*(?:ONE\s+OR\s+MORE|ANY\s+(?:ONE\s+)?OF|EITHER|SOME\s+OR\s+ALL|LESS\s+THAN|\d|(?:ONE|TWO|THREE|FOUR)\s+OF|THE\s+FOLLOWING)\b|\bAND\s*\/\s*OR\b/i;

// Words a "may contain" sentence uses around the allergen names ("traces of other nuts", "cereals containing gluten").
const PAL_FILLER = new Set(
  'A AN AND OR OF THE TRACES TRACE OTHER SMALL AMOUNTS AMOUNT PIECES PRODUCTS PRODUCT DERIVATIVES CONTAINING INCLUDING SUCH AS TREE NUTS NUT SEEDS SEED CEREALS CEREAL GRAINS ALSO VARIOUS SOME'.split(' '),
);

// "May contain one or more of …", "… any of the following …": the words of the phrase itself.
const OPTION_FILLER = new Set('ONE MORE ANY EITHER ALL THE FOLLOWING THESE THIS TWO THREE FOUR ALLERGEN ALLERGENS'.split(' '));
const OPTIONS = /\bMAY\s+(?:ALSO\s+)?CONTAIN\s*:?\s*(?:ONE\s+OR\s+MORE|ANY\s+(?:ONE\s+)?OF|EITHER|SOME\s+OR\s+ALL|LESS\s+THAN|UP\s+TO|\d|(?:ONE|TWO|THREE|FOUR)\s+OF|THE\s+FOLLOWING)\b/i;
const AMOUNT = /\bMAY\s+(?:ALSO\s+)?CONTAIN\s*:?\s*(?:LESS\s+THAN|UP\s+TO|\d)/i;

/**
 * A "may contain" sentence that lists ingredients the product may be made with ("may contain one or more of:
 * peanut oil, wheat flour", "may contain less than 2% of milk powder"). It belongs to the list: reading it as
 * cross-contact wording would miss its allergens. One that names only allergens stays cross-contact wording.
 */
function listsPossibleIngredients(sentence: string): boolean {
  const m = OPTIONS.exec(sentence);
  if (!m) return false;
  return AMOUNT.test(sentence) || !namesOnlyAllergens(sentence.slice(m.index).replace(/^MAY\s+(?:ALSO\s+)?CONTAIN/i, ''), OPTION_FILLER);
}

/** True when every word of a "may contain" sentence's content is an allergen name or one of PAL_FILLER. */
function namesOnlyAllergens(content: string, filler: ReadonlySet<string> = new Set()): boolean {
  const t = content.toUpperCase().replace(/SULPHUR DIOXIDE|SULFUR DIOXIDE/g, 'SULPHITES').replace(/\([^)]*\)/g, ' ');
  let named = false;
  for (const tok of t.match(/[A-Z]+(?: NUTS?)?/g) ?? []) {
    if (tokenToAllergen(tok) || /^TREE ?NUTS?$/.test(tok)) named = true;
    else if (!PAL_FILLER.has(tok) && !PAL_FILLER.has(tok.replace(/ NUTS?$/, '')) && !filler.has(tok.replace(/ NUTS?$/, ''))) return false;
  }
  return named;
}

/**
 * A precautionary sentence joined to the list by a comma, starting at `s` (its own wording at `at`). Only
 * "may (also) contain" naming nothing but allergens, and "made/produced in a facility …", count: a "may
 * contain" followed by ingredient names ("may contain wheat flour, eggs") or an and/or list stays in the list.
 */
function precautionaryAfterComma(text: string, s: number, at: number, wording: string): boolean {
  if (!COMMA_PRECAUTIONARY.test(wording)) return false;
  const sentence = text.slice(s, statementEnd(text, s, false));
  if (AND_OR_LIST.test(sentence)) return false;
  if (!/^MAY\b/i.test(wording)) return true;
  return namesOnlyAllergens(text.slice(at + wording.length, statementEnd(text, at, false)));
}

/** Brackets opened and not closed in `s`. */
function openDepth(s: string): number {
  let depth = 0;
  for (const ch of s) {
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if ((ch === ')' || ch === ']' || ch === '}') && depth > 0) depth -= 1;
  }
  return depth;
}

/** Where splitLabel cuts: the start of the list, and the spans of the closing Contains and precautionary statements. */
function splitSpans(text: string): { begin: number; contains: Span | null; precautionary: Span | null } {
  const prefix = INGREDIENTS_PREFIX.exec(text);
  const begin = prefix ? prefix.index + prefix[0].length : 0;

  // Prefer a statement that starts a sentence; ", CONTAINS: MILK" is often a component's own line.
  let contains: Span | null = null;
  for (const needBoundary of [true, false]) {
    const cg = containsG();
    cg.lastIndex = begin;
    for (let m = cg.exec(text); m && !contains; m = cg.exec(text)) {
      if (needBoundary && !/(?:^|[.!\n])\s*$/.test(text.slice(begin, m.index))) continue;
      const at = containsAt(text, m.index);
      if (at && onlyStatementsFrom(text, at[1])) contains = at;
    }
    if (contains) break;
  }

  let precautionary: Span | null = null;
  const pg = new RegExp(PRECAUTIONARY_SOURCE, 'gi');
  pg.lastIndex = begin;
  for (let m = pg.exec(text); m; m = pg.exec(text)) {
    if (contains && m.index >= contains[0] && m.index < contains[1]) continue;
    // step back over a lead-in such as "ALLERGY ADVICE:", "DUE TO … ," or "THIS PRODUCT", to a sentence boundary
    let s = m.index;
    const lead = LEAD_BEFORE.exec(text.slice(begin, s));
    if (lead) s -= lead[0].length;
    const prev = text.slice(begin, s).trimEnd();
    const atBoundary = prev.length === 0 || /[.;!\n]$/.test(prev) || (contains !== null && begin + prev.length <= contains[1] && s >= contains[1]);
    // Typed text often joins the closing "may contain" sentence to the list with a comma ("…, salt, may contain peanuts.")
    const afterComma = !atBoundary && /,$/.test(prev) && openDepth(prev) === 0 && precautionaryAfterComma(text, s, m.index, m[0]);
    if (!atBoundary && !afterComma) continue;
    const at = precautionaryAt(text, s);
    if (at && (!contains || at[0] < contains[0]) && listsPossibleIngredients(text.slice(at[0], at[1]))) continue;
    if (at && onlyStatementsFrom(text, at[1])) {
      precautionary = at;
      // "May contain peanuts. Made in a facility that also handles milk.": keep them all
      for (;;) {
        let next: number = precautionary[1];
        while (next < text.length && /[\s.;,:]/.test(text[next] as string)) next += 1;
        const more: Span | null = next < text.length ? precautionaryAt(text, next) : null;
        if (!more || more[1] <= next) break;
        precautionary = [precautionary[0], more[1]];
      }
      break;
    }
  }

  return { begin, contains, precautionary };
}

// ---------------------------------------------------------------------------------------------
// Proposed label fixes

export interface ProposedLabelFix {
  /** Allergens the recipe contains (from analyze or diff). */
  recipeAllergens: readonly AllergenId[];
  /** The proposed Contains statement (text) or the allergens it declares. */
  proposedContains: string | readonly AllergenId[] | null;
  /** The proposed precautionary statement, e.g. "May contain peanuts". */
  proposedPrecautionary: string | null;
  /**
   * The proposed ingredient list with each allergen emphasised as **WORD** (the EU and UK declaration).
   * When given, the declaration is read from the emphasis in this list and the Contains line is not used.
   */
  proposedIngredients?: string | null;
}

export type LabelFixCheck =
  | { ok: true; precautionaryOnly: AllergenId[]; missing: AllergenId[]; notEmphasised: EmphasisGap[] }
  | { ok: false; reason: string; citation: Citation; precautionaryOnly: AllergenId[]; missing: AllergenId[]; notEmphasised: EmphasisGap[] };

/** An allergen that is in a proposed list but not emphasised everywhere it appears. */
export interface EmphasisGap {
  allergen: AllergenId;
  /** The words naming it that are not emphasised. */
  words: string[];
}

export interface EmphasisReading {
  /** Allergens emphasised wherever the list names them. */
  declared: AllergenId[];
  /** Allergens the list names somewhere without emphasis. */
  gaps: EmphasisGap[];
  /** Precautionary wording that closes the list, if any (it declares nothing). */
  precautionary: string | null;
}

/**
 * Which allergens an ingredient list declares by emphasis. Words are found by the rules (site synonyms
 * included when given); an allergen counts only when every word naming it overlaps a **marked** span.
 * A closing "may contain" or Contains sentence is not part of the list and declares nothing here.
 */
export function readEmphasis(list: string, opts: AnalyzeOptions = {}): EmphasisReading {
  const { text, spans } = parseEmphasis(list);
  const cut = splitSpans(text);
  const end = Math.min(cut.contains?.[0] ?? text.length, cut.precautionary?.[0] ?? text.length);
  const hits = analyze(text.slice(0, end), opts).hits;
  const marked = (h: Hit): boolean => spans.some(([s, e]) => s < h.span[1] && h.span[0] < e);
  const byAllergen = new Map<AllergenId, Hit[]>();
  for (const h of hits) byAllergen.set(h.allergen, [...(byAllergen.get(h.allergen) ?? []), h]);
  const declared: AllergenId[] = [];
  const gaps: EmphasisGap[] = [];
  for (const [a, hs] of byAllergen) {
    const bare = hs.filter((h) => !marked(h));
    if (!bare.length) declared.push(a);
    else gaps.push({ allergen: a, words: [...new Set(bare.map((h) => h.matched_text))] });
  }
  const precautionary = cut.precautionary ? clean(text.slice(cut.precautionary[0], cut.precautionary[1])) || null : null;
  return { declared, gaps, precautionary };
}

const PAL_CITATION: Record<Market, string> = { US: 'fda_qa', EU: 'eu_art21', UK: 'fsa_pal', CA: 'cfia', ANZ: 'fsanz' };
const EMPHASIS_CITATION: Partial<Record<Market, string>> = { EU: 'eu_art21', UK: 'fsa_guidance' };

/**
 * Refuse a label fix that covers an ingredient allergen only with precautionary wording, or leaves one
 * undeclared. "May contain" is for unintentional cross-contact; an allergen in the recipe must be declared:
 * on the Contains line, or (with `proposedIngredients`) emphasised in the ingredient list.
 */
export function checkProposedLabelFix(fix: ProposedLabelFix, market: Market, opts: Omit<AnalyzeOptions, 'market'> = {}): LabelFixCheck {
  const keep = new Set(marketAllergens(market));
  let declared: AllergenId[] = [];
  let precautionaryText = fix.proposedPrecautionary ?? '';
  let notEmphasised: EmphasisGap[] = [];
  const byEmphasis = typeof fix.proposedIngredients === 'string' && fix.proposedIngredients.trim() !== '';
  if (byEmphasis) {
    const read = readEmphasis(fix.proposedIngredients as string, { ...opts, market });
    declared = read.declared;
    notEmphasised = read.gaps.filter((g) => keep.has(g.allergen));
    if (read.precautionary) precautionaryText += ` ${read.precautionary}`;
    if (typeof fix.proposedContains === 'string' && isPrecautionaryOnly(fix.proposedContains)) precautionaryText += ` ${fix.proposedContains}`;
  } else if (typeof fix.proposedContains === 'string') {
    if (isPrecautionaryOnly(fix.proposedContains)) precautionaryText += ` ${fix.proposedContains}`;
    else {
      declared = parseContainsLine(fix.proposedContains, market);
      // "Contains milk. May contain peanuts." declares milk; the rest is named only as a precaution
      if (PRECAUTIONARY.test(fix.proposedContains)) precautionaryText += ` ${fix.proposedContains}`;
    }
  } else if (fix.proposedContains) {
    declared = [...fix.proposedContains];
  }
  const declaredSet = new Set<AllergenId>(declared);
  // a declared wheat also declares the gluten it carries
  if (declaredSet.has('wheat') && keep.has('gluten')) declaredSet.add('gluten');
  const precautionarySet = new Set(precautionaryText.trim() ? allergensNamed(precautionaryText, market) : []);

  const recipe = [...new Set(fix.recipeAllergens)].filter((a) => keep.has(a));
  const precautionaryOnly = recipe.filter((a) => !declaredSet.has(a) && precautionarySet.has(a));
  const missing = recipe.filter((a) => !declaredSet.has(a) && !precautionarySet.has(a));
  notEmphasised = notEmphasised.filter((g) => recipe.includes(g.allergen) && !declaredSet.has(g.allergen));
  if (precautionaryOnly.length === 0 && missing.length === 0) return { ok: true, precautionaryOnly, missing, notEmphasised };

  const name = (ids: AllergenId[]): string => ids.map((a) => TABLE.allergens[a].names[market] ?? a).join(', ');
  const are = (ids: unknown[]): string => (ids.length > 1 ? 'are' : 'is');
  const parts: string[] = [];
  if (precautionaryOnly.length) {
    parts.push(
      `${name(precautionaryOnly)} ${are(precautionaryOnly)} in the recipe but only covered by precautionary ("may contain") wording. ` +
        'Precautionary labelling is for unintentional cross-contact; an allergen used as an ingredient must be declared.',
    );
  }
  if (byEmphasis) {
    const gapIds = new Set(notEmphasised.map((g) => g.allergen));
    const unmarked = missing.filter((a) => gapIds.has(a));
    const absent = missing.filter((a) => !gapIds.has(a));
    if (unmarked.length) {
      const words = notEmphasised.filter((g) => unmarked.includes(g.allergen)).flatMap((g) => g.words);
      parts.push(`${name(unmarked)} ${are(unmarked)} in the list but not emphasised everywhere it appears (${[...new Set(words)].join(', ')}). Mark each one as **WORD**.`);
    }
    if (absent.length) parts.push(`${name(absent)} ${are(absent)} in the recipe and not in the proposed ingredient list.`);
  } else if (missing.length) {
    parts.push(`${name(missing)} ${are(missing)} in the recipe and not declared.`);
  }
  parts.push(
    market === 'US'
      ? 'FDA Q&A D.1/D.6: a Contains statement must list every major allergen in the food; D.14: do not use an advisory statement for an allergen that is an ingredient; D.15: advisory statements cannot replace CGMP.'
      : market === 'EU' || market === 'UK'
        ? 'Regulation (EU) 1169/2011 Article 21: allergens used as ingredients are emphasised in the ingredient list; precautionary wording covers only unintentional presence.'
        : 'Precautionary statements are only for allergens that may be unintentionally present.',
  );
  const cite = precautionaryOnly.length || !byEmphasis ? PAL_CITATION[market] : (EMPHASIS_CITATION[market] ?? PAL_CITATION[market]);
  return { ok: false, reason: parts.join(' '), citation: citation(cite), precautionaryOnly, missing, notEmphasised };
}
