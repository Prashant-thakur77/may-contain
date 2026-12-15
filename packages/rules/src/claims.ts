// Checks a printed label against today's recipe: the Contains line, the precautionary ("may contain")
// line and any free-from claims. Every finding names the rule and its source. Pure: no I/O.
import { analyze, citation, marketAllergens } from './engine.js';
import { allergensNamed, isPrecautionaryOnly, parseContainsLine, parseEmphasis, readEmphasis } from './label.js';
import { speciesIn, speciesLabel } from './species.js';
import { TABLE } from './generated/table.js';
import type { AllergenId, Analysis, AnalyzeOptions, Citation, Hit, Market } from './types.js';

export type LabelFindingKind =
  | 'missing'
  | 'species'
  | 'not_emphasised'
  | 'emphasis_unchecked'
  | 'pal_only'
  | 'not_in_recipe'
  | 'unknown'
  | 'pal_on_ingredient'
  | 'pal_blanket'
  | 'pal_no_reason'
  | 'free_from_conflict'
  | 'gluten_free_source'
  | 'gluten_free_test'
  | 'emphasis_market'
  | 'refined_oil';

export type Severity = 'red' | 'amber' | 'info';

export interface LabelFinding {
  kind: LabelFindingKind;
  severity: Severity;
  allergen?: AllergenId;
  /** The words in the recipe that raised it (an unknown's term, a gluten source). */
  term?: string;
  message: string;
  hits: Hit[];
  ruleId: string;
  citation: Citation;
}

export interface LabelCheckInput {
  /** Today's recipe as an ingredient list ("INGREDIENTS: A, B (C, D)."). */
  recipe: string;
  /** The printed Contains statement, if any. */
  containsLine: string | null;
  /**
   * The printed ingredient list, with emphasised words as **WORD** when known. Where the list is the
   * declaration (EU, UK), it is compared with the recipe.
   */
  printedIngredients?: string | null;
  /** The emphasis in `printedIngredients` is known, so a word that is not marked is reported. */
  emphasisKnown?: boolean;
  /** The printed precautionary statement, if any ("May contain peanuts"). */
  precautionary: string | null;
  /** Printed claims such as "Gluten-free" or "Peanut free". */
  claims?: string | null;
  /** The recorded reason for the precautionary statement (shared line, cross-contact source). */
  palReason?: string | null;
  /** When true, a precautionary statement with no recorded reason is flagged. */
  checkPalReason?: boolean;
}

export interface LabelCheckResult {
  status: 'red' | 'amber' | 'green';
  market: Market;
  recipeAllergens: AllergenId[];
  declared: AllergenId[];
  precautionaryAllergens: AllergenId[];
  claimedFree: AllergenId[];
  glutenFreeClaim: boolean;
  findings: LabelFinding[];
  analysis: Analysis;
}

const name = (a: AllergenId, m: Market): string => TABLE.allergens[a].names[m] ?? TABLE.allergens[a].names.US ?? a;

const PAL_SOURCE: Record<Market, string> = { US: 'fda_qa', EU: 'eu_art21', UK: 'fsa_pal', CA: 'cfia', ANZ: 'fsanz' };
const LAW_SOURCE: Record<Market, string> = { US: 'fda_allergies', EU: 'eu_annex2', UK: 'uk_annex2', CA: 'cfia', ANZ: 'fsanz' };

// Words a free-from claim uses for an allergen that the Contains-line parser does not read.
const CLAIM_WORDS: Record<string, AllergenId[]> = {
  DAIRY: ['milk'],
  LACTOSE: ['milk'],
  NUT: ['tree_nut', 'peanut'],
  NUTS: ['tree_nut', 'peanut'],
  'TREE NUT': ['tree_nut'],
  'TREE NUTS': ['tree_nut'],
  SOYA: ['soy'],
  SULFITE: ['sulphite'],
  SULPHITE: ['sulphite'],
};

export interface Claims {
  /** Allergens a free-from claim says are absent. */
  freeFrom: AllergenId[];
  glutenFree: boolean;
}

/** Read free-from claims: "Gluten-free", "Peanut free", "Free from milk and egg", "Nut-free". */
export function parseClaims(text: string | null | undefined): Claims {
  const t = (text ?? '').toUpperCase().replace(/[‐-―]/g, '-');
  const freeFrom = new Set<AllergenId>();
  let glutenFree = false;
  const add = (words: string): void => {
    for (const part of words.split(/,|&|\/|\bAND\b|\bOR\b/)) {
      const w = part.trim();
      if (!w) continue;
      if (/^GLUTEN$/.test(w)) {
        glutenFree = true;
        continue;
      }
      const mapped = CLAIM_WORDS[w] ?? allergensNamed(w);
      for (const a of mapped) freeFrom.add(a);
    }
  };
  for (const m of t.matchAll(/\b((?:TREE\s+)?[A-Z]+)\s*-?\s*FREE\b/g)) add(m[1] as string);
  for (const m of t.matchAll(/\bFREE\s+FROM\s+([A-Z ,&/]+?)(?=[.;:!\n]|$)/g)) add(m[1] as string);
  for (const m of t.matchAll(/\bNO\s+([A-Z]+)\s+INGREDIENTS?\b/g)) add(m[1] as string);
  return { freeFrom: [...freeFrom], glutenFree };
}

function finding(kind: LabelFindingKind, severity: Severity, message: string, ruleId: string, cite: string, extra: Partial<LabelFinding> = {}): LabelFinding {
  return { kind, severity, message, ruleId, citation: citation(cite), hits: [], ...extra };
}

/**
 * Compare one printed label with today's recipe. Red: an allergen in the recipe is not declared, is only
 * covered by "may contain", or a free-from claim is contradicted. Amber: something to ask or tidy (an
 * allergen declared but no longer in the recipe, a vague ingredient, a precautionary line with no named
 * allergen or no recorded reason). Green: nothing found. It checks allergen declarations only.
 */
export function checkLabel(input: LabelCheckInput, opts: AnalyzeOptions = {}): LabelCheckResult {
  const market: Market = opts.market ?? 'US';
  const keep = new Set(marketAllergens(market));
  const analysis = analyze(input.recipe, { ...opts, market });
  const recipeAllergens = analysis.allergens;
  const findings: LabelFinding[] = [];

  let containsText = (input.containsLine ?? '').trim();
  let palText = (input.precautionary ?? '').trim();
  // A "Contains" line that only says "may contain" is a precautionary line.
  if (containsText && isPrecautionaryOnly(containsText)) {
    palText = `${palText} ${containsText}`.trim();
    containsText = '';
  }
  const declared = containsText ? parseContainsLine(containsText, market) : [];
  const declaredSet = new Set<AllergenId>(declared);
  if (declaredSet.has('wheat') && keep.has('gluten')) declaredSet.add('gluten');
  const palAllergens = palText ? allergensNamed(palText, market) : [];
  const palSet = new Set(palAllergens);
  const emphasisMarket = (market === 'EU' || market === 'UK') && !containsText;

  if (emphasisMarket) {
    findings.push(
      finding('emphasis_market', 'info', `${TABLE.markets[market].label} labels declare allergens by emphasis in the ingredient list, so there is no Contains line to compare. Check the emphasis on the artwork.`, 'label.emphasis', market === 'EU' ? 'eu_art21' : 'fsa_guidance'),
    );
  }

  const printed = emphasisMarket ? (input.printedIngredients ?? '').trim() : '';
  const inList = new Set<AllergenId>(printed ? analyze(parseEmphasis(printed).text, { ...opts, market }).allergens : []);
  const emphasis = printed && input.emphasisKnown ? readEmphasis(printed, { ...opts, market }) : null;

  const hitsFor = (a: AllergenId): Hit[] => analysis.hits.filter((h) => h.allergen === a);
  for (const a of recipeAllergens) {
    if (declaredSet.has(a)) continue;
    if (palSet.has(a)) {
      findings.push(
        finding('pal_only', 'red', `${name(a, market)} is in the recipe but the label only says "may contain". Precautionary wording is for cross-contact; an allergen used as an ingredient must be declared.`, 'pal.ingredient_only', PAL_SOURCE[market], { allergen: a, hits: hitsFor(a) }),
      );
    } else if (!emphasisMarket) {
      findings.push(finding('missing', 'red', `${name(a, market)} is in the recipe and not on the Contains line.`, 'label.missing', LAW_SOURCE[market], { allergen: a, hits: hitsFor(a) }));
    } else if (printed && !inList.has(a)) {
      findings.push(finding('missing', 'red', `${name(a, market)} is in the recipe and not in the printed ingredient list.`, 'label.missing', LAW_SOURCE[market], { allergen: a, hits: hitsFor(a) }));
    }
  }
  if (emphasis?.gaps.length) {
    if (emphasis.declared.length) {
      for (const g of emphasis.gaps) findings.push(finding('not_emphasised', 'red', `${name(g.allergen, market)} is in the list but not emphasised everywhere it appears (${g.words.join(', ')}).`, 'label.emphasis', LAW_SOURCE[market], { allergen: g.allergen, term: g.words.join(', '), hits: hitsFor(g.allergen) }));
    } else {
      findings.push(finding('emphasis_unchecked', 'amber', `No emphasis is marked in the list, so the declaration was not checked. These words must stand out on the label: ${emphasis.gaps.flatMap((g) => g.words).join(', ')}.`, 'label.emphasis', LAW_SOURCE[market]));
    }
  }
  // The group is declared, but by another member: "Fish (cod)" does not declare the anchovy in the recipe.
  if (containsText) {
    const onLine = speciesIn(containsText, { ...opts, market });
    for (const [a, set] of speciesIn(input.recipe, { ...opts, market })) {
      const named = onLine.get(a);
      const other = named && declaredSet.has(a) ? [...set].filter((s) => !named.has(s)) : [];
      if (other.length) findings.push(finding('species', 'red', `${name(a, market)} on the Contains line names ${[...named!].map(speciesLabel).join(', ')}, but the recipe has ${other.map(speciesLabel).join(', ')}.`, 'label.species', LAW_SOURCE[market], { allergen: a, term: other.map(speciesLabel).join(', '), hits: hitsFor(a) }));
    }
  }
  for (const a of declared) {
    if (a === 'gluten' && declared.includes('wheat')) continue;
    if (!recipeAllergens.includes(a)) {
      findings.push(finding('not_in_recipe', 'amber', `${name(a, market)} is declared but the rules no longer find it in the recipe. Check whether the recipe changed or the line is out of date.`, 'label.not_in_recipe', LAW_SOURCE[market], { allergen: a }));
    }
  }
  for (const a of palAllergens) {
    if (recipeAllergens.includes(a) && declaredSet.has(a)) {
      findings.push(
        finding('pal_on_ingredient', 'amber', `${name(a, market)} is an ingredient and declared, and also named in "may contain". Drop it from the precautionary line: it is not a cross-contact risk but an ingredient.`, 'pal.on_ingredient', PAL_SOURCE[market], { allergen: a, hits: hitsFor(a) }),
      );
    }
  }
  if (palText && palAllergens.length === 0) {
    findings.push(finding('pal_blanket', 'amber', `"${palText}" names no specific allergen. A precautionary statement should name the allergen it warns about.`, 'pal.blanket', 'fsa_pal'));
  }
  if (palText && input.checkPalReason && !(input.palReason ?? '').trim()) {
    findings.push(finding('pal_no_reason', 'amber', 'The precautionary line has no recorded reason (shared line or cross-contact source). Record why it is there.', 'pal.no_reason', 'fsa_pal'));
  }

  const claims = parseClaims(input.claims);
  for (const a of claims.freeFrom.filter((x) => keep.has(x))) {
    if (recipeAllergens.includes(a)) {
      findings.push(finding('free_from_conflict', 'red', `The label claims ${name(a, market).toLowerCase()}-free, but ${name(a, market).toLowerCase()} is in the recipe.`, 'claim.free_from_ingredient', 'fsa_pal', { allergen: a, hits: hitsFor(a) }));
    } else if (palSet.has(a)) {
      findings.push(finding('free_from_conflict', 'red', `The label claims ${name(a, market).toLowerCase()}-free and also says "may contain" ${name(a, market).toLowerCase()}. A free-from claim and a precautionary statement for the same allergen contradict each other.`, 'claim.free_from_pal', 'fsa_pal', { allergen: a }));
    }
  }
  if (claims.glutenFree) {
    const source = market === 'US' ? 'fda_gluten_free' : 'eu_gluten_free';
    const g = analyze(input.recipe, { ...opts, market: 'EU' }).hits.filter((h) => h.allergen === 'gluten');
    const oats = g.filter((h) => h.rule_id === 'gluten.name.oats');
    const grains = g.filter((h) => h.rule_id !== 'gluten.name.oats');
    const words = (hs: Hit[]) => [...new Set(hs.map((h) => h.matched_text.toLowerCase()))].join(', ');
    if (grains.length) {
      findings.push(
        finding('gluten_free_source', 'red', `The label claims gluten-free, but the recipe has a gluten source (${words(grains)}). A gluten-free food must test below 20 ppm gluten, and in the US an unprocessed wheat, rye or barley ingredient rules the claim out.`, 'claim.gluten_free_source', source, { term: words(grains), hits: grains }),
      );
    }
    if (oats.length) {
      findings.push(finding('gluten_free_source', 'amber', `The label claims gluten-free and the recipe has oats (${words(oats)}). Only oats sourced and tested as gluten-free fit the claim.`, 'claim.gluten_free_oats', source, { term: words(oats), hits: oats }));
    }
    findings.push(finding('gluten_free_test', 'info', 'A gluten-free claim needs a test result below 20 ppm gluten on file for this product.', 'claim.gluten_free_test', source));
  }

  for (const u of analysis.unknowns) {
    findings.push({ kind: 'unknown', severity: 'amber', term: u.term, message: `"${u.term}" needs a breakdown from the supplier before the label can be confirmed.`, ruleId: u.rule_id, citation: u.citation, hits: [] });
  }
  for (const n of analysis.notes) {
    findings.push({ kind: 'refined_oil', severity: 'info', allergen: n.allergen, term: n.matched_text, message: n.reason, ruleId: n.rule_id, citation: n.citation, hits: [] });
  }

  const status = findings.some((f) => f.severity === 'red') ? 'red' : findings.some((f) => f.severity === 'amber') ? 'amber' : 'green';
  return { status, market, recipeAllergens, declared, precautionaryAllergens: palAllergens, claimedFree: claims.freeFrom, glutenFreeClaim: claims.glutenFree, findings, analysis };
}
