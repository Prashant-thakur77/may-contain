// Reading and writing what is printed on a label, apart from the ingredient list itself:
//   - parseContainsLine / formatContainsLine: "Contains: wheat, milk, soy" to allergen ids and back, in
//     each market's wording (the EU and UK fix is emphasis in the ingredient list, not a Contains line).
//   - emphasize: the spans to set in bold where the declaration is emphasis inside the list (EU, UK, ANZ).
//   - isPrecautionaryOnly / splitLabel: tell a declaration ("Contains") from precautionary wording ("may
//     contain", "made in a facility that also handles") and split a whole panel into its parts.
//   - checkProposedLabelFix: refuse a fix that only adds "may contain" for an allergen in the recipe.
import { analyze, citation, marketAllergens } from './engine.js';
import { TABLE } from './generated/table.js';
import type { AllergenId, Citation, Hit, Market, Span } from './types.js';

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
 * Allergens named in a printed "Contains" statement (port of eval/build_set.py `norm()`, in v2 ids).
 * Tree nut names, fish species, crustaceans and molluscs map to their group; "TREE NUTS (COCONUT)"
 * declares nothing. With a market, ids are mapped to that market (wheat counts as cereals containing
 * gluten in the EU/UK) and allergens the market does not regulate are dropped.
 */
export function parseContainsLine(line: string, market?: Market): AllergenId[] {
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
const ALLERGEN_POINTER = /^FOR\s+ALLERGENS?\b[^.]*\bSEE\b/i;

/** An advisory sentence starting exactly at `pos` that names no allergen, or null. */
function advisoryAt(text: string, pos: number): Span | null {
  ADVISORY_AT.lastIndex = pos;
  const isPointer = ALLERGEN_POINTER.test(text.slice(pos, pos + 200));
  if (!isPointer && !ADVISORY_AT.test(text)) return null;
  const end = statementEnd(text, pos, false);
  const sentence = text.slice(pos, end);
  if (isPointer) return [pos, end];
  if (parseContainsLine(sentence).length > 0 || analyze(sentence).allergens.length > 0) return null;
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
  const named = items.filter((x) => parseContainsLine(x).length > 0 || /^COCONUTS?$/i.test(x)).length;
  return parseContainsLine(content).length > 0 && named / items.length >= 0.7;
}

/** A Contains statement starting exactly at `pos`, or null. */
function containsAt(text: string, pos: number): Span | null {
  CONTAINS_AT.lastIndex = pos;
  const m = CONTAINS_AT.exec(text);
  if (!m) return null;
  const before = text.slice(Math.max(0, pos - 20), pos);
  if (/\bMAY\s+(?:ALSO\s+)?$/i.test(before) || /\b(?:THAT|WHICH)\s+(?:ALSO\s+)?$/i.test(before)) return null;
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

/**
 * Split a printed panel into its ingredient list, its "Contains" statement and any precautionary
 * ("may contain", "produced in a facility that…") wording. The statements are the ones that close
 * the panel: a "CONTAINS: MILK" inside a component's ingredient list stays in the ingredients.
 */
export function splitLabel(text: string): SplitLabel {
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
    if (!atBoundary) continue;
    const at = precautionaryAt(text, s);
    if (at && onlyStatementsFrom(text, at[1])) {
      precautionary = at;
      break;
    }
  }

  const cut = Math.min(contains?.[0] ?? text.length, precautionary?.[0] ?? text.length);
  return {
    ingredients: clean(text.slice(begin, Math.max(begin, cut))),
    containsLine: contains ? clean(text.slice(contains[0], contains[1])) : null,
    precautionary: precautionary ? clean(text.slice(precautionary[0], precautionary[1])) || null : null,
  };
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
}

export type LabelFixCheck =
  | { ok: true; precautionaryOnly: AllergenId[]; missing: AllergenId[] }
  | { ok: false; reason: string; citation: Citation; precautionaryOnly: AllergenId[]; missing: AllergenId[] };

const PAL_CITATION: Record<Market, string> = { US: 'fda_qa', EU: 'eu_art21', UK: 'fsa_pal', CA: 'cfia', ANZ: 'fsanz' };

/**
 * Refuse a label fix that covers an ingredient allergen only with precautionary wording.
 * "May contain" is for unintentional cross-contact; an allergen in the recipe must be declared.
 */
export function checkProposedLabelFix(fix: ProposedLabelFix, market: Market): LabelFixCheck {
  const keep = new Set(marketAllergens(market));
  let declared: AllergenId[] = [];
  let precautionaryText = fix.proposedPrecautionary ?? '';
  if (typeof fix.proposedContains === 'string') {
    if (isPrecautionaryOnly(fix.proposedContains)) precautionaryText += ` ${fix.proposedContains}`;
    else declared = parseContainsLine(fix.proposedContains, market);
  } else if (fix.proposedContains) {
    declared = [...fix.proposedContains];
  }
  const declaredSet = new Set<AllergenId>(declared);
  // a declared wheat also declares the gluten it carries
  if (declaredSet.has('wheat') && keep.has('gluten')) declaredSet.add('gluten');
  const precautionarySet = new Set(precautionaryText.trim() ? parseContainsLine(precautionaryText, market) : []);

  const recipe = [...new Set(fix.recipeAllergens)].filter((a) => keep.has(a));
  const precautionaryOnly = recipe.filter((a) => !declaredSet.has(a) && precautionarySet.has(a));
  const missing = recipe.filter((a) => !declaredSet.has(a) && !precautionarySet.has(a));
  if (precautionaryOnly.length === 0 && missing.length === 0) return { ok: true, precautionaryOnly, missing };

  const name = (ids: AllergenId[]): string => ids.map((a) => TABLE.allergens[a].names[market] ?? a).join(', ');
  const parts: string[] = [];
  if (precautionaryOnly.length) {
    parts.push(
      `${name(precautionaryOnly)} ${precautionaryOnly.length > 1 ? 'are' : 'is'} in the recipe but only covered by precautionary ("may contain") wording. ` +
        'Precautionary labelling is for unintentional cross-contact; an allergen used as an ingredient must be declared.',
    );
  }
  if (missing.length) parts.push(`${name(missing)} ${missing.length > 1 ? 'are' : 'is'} in the recipe and not declared.`);
  parts.push(
    market === 'US'
      ? 'FDA Q&A D.1/D.6: a Contains statement must list every major allergen in the food; D.14: do not use an advisory statement for an allergen that is an ingredient; D.15: advisory statements cannot replace CGMP.'
      : market === 'EU' || market === 'UK'
        ? 'Regulation (EU) 1169/2011 Article 21: allergens used as ingredients are emphasised in the ingredient list; precautionary wording covers only unintentional presence.'
        : 'Precautionary statements are only for allergens that may be unintentionally present.',
  );
  return { ok: false, reason: parts.join(' '), citation: citation(PAL_CITATION[market]), precautionaryOnly, missing };
}
