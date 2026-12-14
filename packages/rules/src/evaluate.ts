import { analyze } from './engine.js';
import { parseContainsLine } from './label.js';
import { keyword, type LegacyAllergenId } from './legacy.js';
import { scoreMetrics, type ScoreMetrics } from './score.js';
import type { AllergenId, CustomSynonym } from './types.js';

/** v2 ids -> the frozen evaluation's ids (US): crustacean is "shellfish"; molluscs are not US allergens. */
export function toLegacyIds(ids: Iterable<AllergenId>): Set<LegacyAllergenId> {
  const out = new Set<LegacyAllergenId>();
  for (const a of ids) {
    if (a === 'crustacean') out.add('shellfish');
    else if (a === 'milk' || a === 'egg' || a === 'wheat' || a === 'soy' || a === 'peanut' || a === 'tree_nut' || a === 'fish' || a === 'sesame') out.add(a);
  }
  return out;
}

/** The frozen evaluation's ids -> v2 ids. */
export function fromLegacyIds(ids: Iterable<LegacyAllergenId>): Set<AllergenId> {
  const out = new Set<AllergenId>();
  for (const a of ids) out.add(a === 'shellfish' ? 'crustacean' : a);
  return out;
}

export interface SiteLabel {
  ingredients: string;
  containsLine: string;
}

export interface SiteScore {
  keyword_baseline: ScoreMetrics;
  may_contain_rules: ScoreMetrics;
}

/**
 * Score the keyword baseline and the v2 rules (US) against a site's own labels, using each label's
 * printed Contains line as the answer key. Labels whose Contains line names no US allergen are skipped,
 * as in the frozen evaluation.
 */
export function scoreLabels(
  labels: readonly SiteLabel[],
  opts: { declareRefinedOils?: boolean; customSynonyms?: readonly CustomSynonym[] } = {},
): SiteScore {
  const rows = labels
    .map((l) => ({ ingredients: l.ingredients, truth: parseContainsLine(l.containsLine, 'US') }))
    .filter((r) => r.truth.length > 0);
  const baseline = (t: string): Set<string> => fromLegacyIds(keyword(t));
  const rules = (t: string): Set<string> =>
    new Set(analyze(t, { market: 'US', declareRefinedOils: opts.declareRefinedOils ?? false, customSynonyms: opts.customSynonyms ?? [] }).allergens);
  return {
    keyword_baseline: scoreMetrics(rows, baseline, baseline),
    may_contain_rules: scoreMetrics(rows, rules, baseline),
  };
}
