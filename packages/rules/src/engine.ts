// The allergen rules engine. Given ingredient text and a market, analyze() returns every allergen the
// text contains, each with the exact words, their position in the ingredient tree, the rule row that fired
// and that rule's source. No model and no I/O: the same text always gives the same answer.
//
// How analyze() works:
//   1. parseTreeInternal() turns "Cookie (flour (wheat), butter), salt" into a tree of sub-ingredients, so a
//      hit knows its parent ("whey" inside "seasoning").
//   2. One regex per allergen per market is built from the rule table (generated/table.ts): every name,
//      hidden name ("tahini" -> sesame) and exception, each in its own capture group, longest first, so
//      "peanut butter" beats "butter" and the matched group tells us which row fired. Word boundaries are
//      Unicode lookarounds (text.ts), so "butternut" is not butter.
//   3. Each match is filtered: "block" rows are exceptions ("wheat glucose syrup" where the market exempts
//      it), compound rows only count on a leaf with no breakdown, node-only rows (additive codes) must be the
//      whole sub-ingredient under a matching parent.
//   4. Soy and peanut inside a highly refined oil become a note instead of a hit where the market exempts
//      them, unless the site turns "declare refined oils" on (oilContext() recognises three oil shapes).
//   5. Vague terms with no breakdown ("spice blend", "natural flavour") become unknowns, not passes. In the
//      app an unknown holds the print job and the hold asks its owner to get a breakdown from the supplier;
//      the app sends nothing to the supplier by itself.
// diff(before, after) compares two analyses; that difference is what a supplier change is judged on.
import { TABLE } from './generated/table.js';
import { B_END, B_START, escapeRegex, normaliseTerm } from './text.js';
import { locate, ownText, parseTreeInternal, scanText, type ParsedNode } from './tree.js';
import type {
  AllergenId,
  Analysis,
  AnalyzeOptions,
  Citation,
  CustomSynonym,
  Hit,
  Market,
  Note,
  TableAllergen,
  TableException,
  TableRow,
  Unknown,
} from './types.js';
import { ALLERGEN_IDS } from './types.js';

export function citation(key: string): Citation {
  const c = TABLE.sources[key];
  if (!c) throw new Error(`unknown citation key ${key}`);
  return { label: c.label, url: c.url };
}

/** Allergens that apply in a market, in table order. */
export function marketAllergens(market: Market): AllergenId[] {
  return ALLERGEN_IDS.filter((a) => TABLE.allergens[a].markets.includes(market));
}

// ---------------------------------------------------------------------------------------------
// Matchers: one regex per allergen per market. Every alternative is its own capture group, so the
// group that matched says which row (or exception) it was. Alternatives are ordered longest first,
// which gives leftmost-longest matching ("peanut butter" beats "butter").

type Alt =
  | { kind: 'term'; source: string; sortLen: number; priority: number; row: TableRow; owner: TableAllergen }
  | { kind: 'custom'; source: string; sortLen: number; priority: number; term: string }
  | { kind: 'block'; source: string; sortLen: number; priority: number; exc: TableException };

interface Matcher {
  allergen: AllergenId;
  regex: RegExp;
  alts: Alt[];
}

const literalSource = (term: string): string => term.split(' ').map(escapeRegex).join('[\\s\\-]+');
const applies = (markets: Market[] | null, market: Market): boolean => markets === null || markets.includes(market);

function buildMatcher(allergen: AllergenId, market: Market, customs: readonly CustomSynonym[]): Matcher {
  const a = TABLE.allergens[allergen];
  const alts: Alt[] = [];
  const seen = new Set<string>();
  const ownTerms: string[] = [];

  const addTerm = (row: TableRow, owner: TableAllergen, priority: number): void => {
    if (!applies(row.markets, market)) return;
    for (const p of row.patterns) {
      if (seen.has(`p:${p}`)) continue;
      seen.add(`p:${p}`);
      alts.push({ kind: 'term', source: p, sortLen: Number.MAX_SAFE_INTEGER, priority, row, owner });
    }
    for (const t of row.terms) {
      if (seen.has(t)) continue;
      seen.add(t);
      alts.push({ kind: 'term', source: literalSource(t), sortLen: t.length, priority, row, owner });
    }
  };

  for (const c of customs) {
    if (c.allergen !== allergen) continue;
    const t = normaliseTerm(c.term);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    alts.push({ kind: 'custom', source: literalSource(t), sortLen: t.length, priority: 0, term: t });
  }
  for (const row of a.rules) {
    addTerm(row, a, 1);
    if (applies(row.markets, market)) ownTerms.push(...row.terms);
  }
  for (const inc of a.includes) for (const row of TABLE.allergens[inc].rules) addTerm(row, TABLE.allergens[inc], 2);

  // Inherited exceptions are dropped when they name one of this allergen's own terms:
  // "barley flour" is not wheat, but it is a cereal containing gluten.
  const ownWord = ownTerms.length ? new RegExp(`${B_START}(?:${ownTerms.map(literalSource).join('|')})${B_END}`, 'iu') : null;
  const addBlock = (exc: TableException, inherited: boolean): void => {
    if (!applies(exc.markets, market)) return;
    for (const t of exc.terms) {
      if (seen.has(t)) continue;
      if (inherited && ownWord?.test(t)) continue;
      seen.add(t);
      alts.push({ kind: 'block', source: literalSource(t), sortLen: t.length, priority: 3, exc });
    }
  };
  for (const exc of a.exceptions) addBlock(exc, false);
  for (const inc of a.includes) for (const exc of TABLE.allergens[inc].exceptions) addBlock(exc, true);

  alts.sort((x, y) => y.sortLen - x.sortLen || x.priority - y.priority);
  const body = alts.map((alt) => `(${alt.source})`).join('|');
  return { allergen, regex: new RegExp(`${B_START}(?:${body})${B_END}`, 'giu'), alts };
}

const baseMatchers = new Map<Market, Matcher[]>();
const customMatchers = new Map<string, Matcher[]>();

function matchersFor(market: Market, customs: readonly CustomSynonym[]): Matcher[] {
  if (customs.length === 0) {
    let m = baseMatchers.get(market);
    if (!m) {
      m = marketAllergens(market).map((a) => buildMatcher(a, market, []));
      baseMatchers.set(market, m);
    }
    return m;
  }
  const key = `${market}|${JSON.stringify(customs.map((c) => [c.allergen, normaliseTerm(c.term)]))}`;
  let m = customMatchers.get(key);
  if (!m) {
    m = marketAllergens(market).map((a) => buildMatcher(a, market, customs));
    if (customMatchers.size >= 32) customMatchers.delete(customMatchers.keys().next().value as string);
    customMatchers.set(key, m);
  }
  return m;
}

function whichAlt(m: RegExpExecArray, alts: Alt[]): Alt | undefined {
  for (let g = 1; g < m.length; g++) if (m[g] !== undefined) return alts[g - 1];
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Refined-oil policy

const OIL = TABLE.refinedOils;
const OIL_VOCAB = new Set(OIL.vocabulary);
const OIL_WORDS = new Set(OIL.oilWords);
const NEVER_EXEMPT = new RegExp(`${B_START}(?:${OIL.neverExempt.terms.map(literalSource).join('|')})${B_END}`, 'iu');
const TOKEN = /[\p{L}\p{N}]+/gu;

const tokens = (s: string): string[] => (s.match(TOKEN) ?? []).map((t) => t.toLowerCase());
const isVocab = (t: string): boolean => OIL_VOCAB.has(t) || OIL_WORDS.has(t);

/** Tokens of an ingredient's own text after any "contains one or more of the following:" lead-in. */
function ownTokens(text: string, node: ParsedNode): string[] {
  const own = ownText(text, node).replace(/\|+/g, ' ');
  const colon = own.lastIndexOf(':');
  return tokens(colon >= 0 ? own.slice(colon + 1) : own);
}

interface OilContext {
  inOil: boolean;
  neverExempt: boolean;
}

/**
 * Is this soy/peanut match the source of an oil? Three shapes are recognised:
 * a phrase ("partially hydrogenated soybean and/or canola oil"), a sub-ingredient of an oil
 * ("vegetable oil (soybean, canola)"), and a run of list items ending in oil ("soybean, canola oil").
 */
function oilContext(text: string, scan: string, start: number, end: number, chain: ParsedNode[], siblings: ParsedNode[], separateItems: boolean): OilContext {
  const matched = tokens(scan.slice(start, end));
  if (matched.length === 0 || !matched.every((t) => OIL_VOCAB.has(t))) return { inOil: false, neverExempt: false };
  const phrase: string[] = [...matched];
  let inOil = false;

  // 1. phrase: walk right, then left, over oil vocabulary joined only by spaces, slashes, '&' or '-'
  const right = /^[\s/&-]*([\p{L}\p{N}]+)/u;
  let pos = end;
  for (;;) {
    const m = right.exec(scan.slice(pos));
    if (!m) break;
    const t = (m[1] as string).toLowerCase();
    if (OIL_WORDS.has(t)) {
      inOil = true;
      phrase.push(t);
      break;
    }
    if (!OIL_VOCAB.has(t)) break;
    phrase.push(t);
    pos += m[0].length;
  }
  const left = /([\p{L}\p{N}]+)[\s/&-]*$/u;
  pos = start;
  for (;;) {
    const m = left.exec(scan.slice(0, pos));
    if (!m) break;
    const t = (m[1] as string).toLowerCase();
    if (!OIL_VOCAB.has(t)) break;
    phrase.unshift(t);
    pos = m.index;
  }

  const node = chain[chain.length - 1];
  const parent = chain[chain.length - 2];
  if (!inOil && node) {
    const mine = ownTokens(text, node);
    const allVocab = mine.length > 0 && mine.every(isVocab);
    // 2. sub-ingredient of an oil
    if (allVocab && parent && tokens(ownText(text, parent)).some((t) => OIL_WORDS.has(t))) {
      inOil = true;
      phrase.push(...tokens(ownText(text, parent)), ...mine);
    }
    // 3. a run of list items that ends in "oil" (never across a recipe's own items: "peanut" next to "canola oil"
    // there is two things in two bags)
    if (!inOil && allVocab && !(separateItems && !parent)) {
      const idx = siblings.indexOf(node);
      for (let j = idx + 1; j >= 1 && j < siblings.length; j++) {
        const sib = ownTokens(text, siblings[j] as ParsedNode);
        if (sib.length === 0 || !sib.every(isVocab)) break;
        phrase.push(...sib);
        if (OIL_WORDS.has(sib[sib.length - 1] as string)) {
          inOil = true;
          break;
        }
      }
    }
  }
  return { inOil, neverExempt: inOil && NEVER_EXEMPT.test(phrase.join(' ')) };
}

// ---------------------------------------------------------------------------------------------
// Unknowns

const UNKNOWN_ALTS = TABLE.unknowns.flatMap((u) => [
  ...u.patterns.map((p) => ({ u, source: p, sortLen: Number.MAX_SAFE_INTEGER })),
  ...u.terms.map((t) => ({ u, source: literalSource(t), sortLen: t.length })),
]).sort((x, y) => y.sortLen - x.sortLen);
const UNKNOWN_RX = new RegExp(`${B_START}(?:${UNKNOWN_ALTS.map((x) => `(${x.source})`).join('|')})${B_END}`, 'giu');
const QUALIFIERS = new Map(
  TABLE.unknowns.map((u) => [
    u.id,
    u.qualifiers.length ? new RegExp(`${B_START}(?:${u.qualifiers.map(literalSource).join('|')})${B_END}`, 'iu') : null,
  ]),
);

// ---------------------------------------------------------------------------------------------

function siblingsOf(tree: ParsedNode[], chain: ParsedNode[]): ParsedNode[] {
  const parent = chain[chain.length - 2];
  return parent ? parent.children : tree;
}

const byPosition = <T extends { span: [number, number] }>(x: T, y: T): number => x.span[0] - y.span[0] || x.span[1] - y.span[1];

/** Find allergens in an ingredient list for one market, with evidence for every finding. */
export function analyze(text: string, opts: AnalyzeOptions = {}): Analysis {
  const market: Market = opts.market ?? 'US';
  const declareRefinedOils = opts.declareRefinedOils ?? false;
  const tree = parseTreeInternal(text);
  const scan = scanText(text);
  const hits: Hit[] = [];
  const notes: Note[] = [];
  const exempt = OIL.exempt[market];

  for (const matcher of matchersFor(market, opts.customSynonyms ?? [])) {
    const a = TABLE.allergens[matcher.allergen];
    matcher.regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = matcher.regex.exec(scan)) !== null) {
      const alt = whichAlt(m, matcher.alts);
      if (!alt || alt.kind === 'block') continue;
      const span: [number, number] = [m.index, m.index + m[0].length];
      const chain = locate(tree, span[0]);
      const node = chain[chain.length - 1];
      const path = node ? [...node.path] : [];
      const base = {
        allergen: matcher.allergen,
        market,
        matched_text: text.slice(span[0], span[1]),
        span,
        path_in_tree: path,
      };

      if (alt.kind === 'custom') {
        const law = citation(a.law[market] as string);
        hits.push({
          ...base,
          rule_id: `custom.${matcher.allergen}.${alt.term.replace(/ /g, '_')}`,
          citation: { label: `Site synonym for ${a.names[market]}; legal basis: ${law.label}`, url: law.url },
          custom: true,
        });
        continue;
      }

      const row = alt.row;
      if (row.compound && node && node.children.length > 0) continue;
      if (row.node_only) {
        // e.g. "Preservative (223)": the code must be the whole sub-ingredient, under a matching parent
        const parent = chain[chain.length - 2];
        const own = node ? ownText(text, node).replace(/\|/g, '').trim() : '';
        if (!node || own.length !== m[0].length || !parent || !row.parent) continue;
        if (!new RegExp(`${B_START}(?:${row.parent})${B_END}`, 'iu').test(ownText(text, parent))) continue;
      }

      const cite = citation(row.cite ?? (a.law[market] as string));
      let reason = a.reason[market];
      if (matcher.allergen === 'soy' || matcher.allergen === 'peanut') {
        const oil = oilContext(text, scan, span[0], span[1], chain, siblingsOf(tree, chain), opts.separateItems ?? false);
        if (oil.inOil && oil.neverExempt) {
          reason = OIL.neverExempt.why;
        } else if (oil.inOil && exempt?.allergens.includes(matcher.allergen)) {
          if (!declareRefinedOils) {
            notes.push({
              kind: 'refined_oil',
              ...base,
              rule_id: `${matcher.allergen}.refined_oil`,
              reason: exempt.why,
              citation: citation(exempt.cite),
            });
            continue;
          }
          reason = 'Highly refined oil, flagged because "declare refined oils" is on.';
        }
      }
      hits.push({ ...base, rule_id: row.rule_id, citation: cite, ...(reason ? { reason } : {}) });
    }
  }

  const unknowns: Unknown[] = [];
  UNKNOWN_RX.lastIndex = 0;
  let u: RegExpExecArray | null;
  while ((u = UNKNOWN_RX.exec(scan)) !== null) {
    let row = null;
    for (let g = 1; g < u.length; g++) {
      if (u[g] !== undefined) {
        row = UNKNOWN_ALTS[g - 1]?.u ?? null;
        break;
      }
    }
    if (!row) continue;
    const span: [number, number] = [u.index, u.index + u[0].length];
    const chain = locate(tree, span[0]);
    const node = chain[chain.length - 1];
    if (node && node.children.length > 0) continue; // resolved by its breakdown
    const q = QUALIFIERS.get(row.id);
    if (node && q && q.test(ownText(text, node))) continue; // the source is named
    unknowns.push({
      allergen: '?',
      term: text.slice(span[0], span[1]),
      span,
      path_in_tree: node ? [...node.path] : [],
      reason: 'needs sub-ingredients',
      rule_id: row.rule_id,
      citation: citation(row.cite),
    });
  }

  hits.sort((x, y) => byPosition(x, y) || ALLERGEN_IDS.indexOf(x.allergen) - ALLERGEN_IDS.indexOf(y.allergen));
  notes.sort(byPosition);
  unknowns.sort(byPosition);
  const allergens = [...new Set(hits.map((h) => h.allergen))].sort();
  return { market, allergens, hits, unknowns, notes, tree: stripTree(tree) };
}

function stripTree(nodes: ParsedNode[]): Analysis['tree'] {
  return nodes.map((n) => ({ text: n.text, span: [n.span[0], n.span[1]], children: stripTree(n.children), path: [...n.path] }));
}

/** Normalised form of an unknown's term, for comparing before and after. */
export function unknownKey(term: string): string {
  return normaliseTerm(term)
    .replace(/flavour/g, 'flavor')
    .replace(/hydrolysed/g, 'hydrolyzed')
    .replace(/&/g, 'and')
    .replace(/s\b/g, '');
}

export interface DiffEntry {
  allergen: AllergenId;
  hits: Hit[];
}

export interface Diff {
  added: DiffEntry[];
  removed: DiffEntry[];
  unchanged: AllergenId[];
  unknownAdded: Unknown[];
  before: Analysis;
  after: Analysis;
}

/** Allergen difference between an old and a new ingredient text, in one market. */
export function diff(before: string, after: string, opts: AnalyzeOptions = {}): Diff {
  const b = analyze(before, opts);
  const a = analyze(after, opts);
  const bSet = new Set(b.allergens);
  const aSet = new Set(a.allergens);
  const entry = (analysis: Analysis, allergen: AllergenId): DiffEntry => ({
    allergen,
    hits: analysis.hits.filter((h) => h.allergen === allergen),
  });
  const known = new Set(b.unknowns.map((x) => unknownKey(x.term)));
  return {
    added: a.allergens.filter((x) => !bSet.has(x)).map((x) => entry(a, x)),
    removed: b.allergens.filter((x) => !aSet.has(x)).map((x) => entry(b, x)),
    unchanged: a.allergens.filter((x) => bSet.has(x)),
    unknownAdded: a.unknowns.filter((x) => !known.has(unknownKey(x.term))),
    before: b,
    after: a,
  };
}
