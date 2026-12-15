// Species: the laws that group allergens still ask a label to name the member. A US label says "Contains: Tree
// nuts (pecans)" and "Fish (cod)", an EU or UK list names the cereal. So cod replaced by anchovy is a new
// allergen on the label although both are "fish". The member is read from the rule that matched.
import { analyze } from './engine.js';
import { TABLE } from './generated/table.js';
import type { AllergenId, AnalyzeOptions, Hit, Market } from './types.js';

const GROUPS: Partial<Record<AllergenId, readonly Market[] | 'all'>> = {
  tree_nut: 'all',
  fish: ['US', 'CA'],
  crustacean: ['US', 'CA'],
  mollusc: ['CA'],
  gluten: ['EU', 'UK', 'CA'],
};

// Rules that name the group, or a food made from an unnamed member: they say nothing about the species.
const UNNAMED = new Set(['tree_nut', 'mixed_nuts', 'nougat', 'nut_paste', 'praline', 'fish', 'fish_sauce', 'isinglass', 'roe', 'surimi', 'crustacean', 'shellfish', 'scampi', 'mollusc', 'gluten']);
const ALIAS: Record<string, string> = { amaretto: 'almond', marzipan: 'almond', frangipane: 'almond', gianduja: 'hazelnut', queensland_nut: 'macadamia', bush_nut: 'macadamia', worcestershire: 'anchovy', caesar_dressing: 'anchovy', prawn: 'shrimp', crayfish: 'crawfish', malt: 'barley' };
const PRINTED: Record<string, string> = { oats: 'oats', mahi: 'mahi mahi' };

/** The species a hit names, or null when the market does not ask for one or the rule does not say. */
export function speciesOf(hit: Pick<Hit, 'allergen' | 'rule_id' | 'market'>): string | null {
  const markets = GROUPS[hit.allergen];
  if (!markets || (markets !== 'all' && !markets.includes(hit.market))) return null;
  const [group, kind, id] = hit.rule_id.split('.');
  if (!id || (kind !== 'name' && kind !== 'derived')) return null;
  // Spelt, kamut, durum and the rest of the wheat rows are kinds of wheat
  if (hit.allergen === 'gluten' && (group === 'wheat' || ['spelt', 'kamut', 'triticale'].includes(id))) return 'wheat';
  return UNNAMED.has(id) ? null : (ALIAS[id] ?? id);
}

/** Every species named in a text, by allergen group. */
export function speciesIn(text: string, opts: AnalyzeOptions = {}): Map<AllergenId, Set<string>> {
  const out = new Map<AllergenId, Set<string>>();
  for (const h of analyze(text, opts).hits) {
    const s = speciesOf(h);
    if (s) out.set(h.allergen, (out.get(h.allergen) ?? new Set()).add(s));
  }
  return out;
}

/** "pine_nut" as printed on a label: "pine nut". */
export const speciesLabel = (s: string): string => PRINTED[s] ?? s.replace(/_/g, ' ');

/** A Contains line with the members each group covers: "Contains: Milk, Fish" becomes "Contains: Milk, Fish (cod)". */
export function withSpecies(line: string, recipe: string, opts: AnalyzeOptions = {}): string {
  let out = line;
  for (const [a, set] of speciesIn(recipe, opts)) {
    const group = TABLE.allergens[a].names[opts.market ?? 'US'];
    if (group) out = out.replace(new RegExp(`\\b${group}\\b(?!\\s*\\()`), `${group} (${[...set].map(speciesLabel).join(', ')})`);
  }
  return out;
}

/** True when the text names this member of the group ("Contains: Fish (anchovies)" names anchovy). */
export function namesSpecies(text: string, allergen: AllergenId, species: string, opts: AnalyzeOptions = {}): boolean {
  return speciesIn(text, opts).get(allergen)?.has(species) ?? false;
}
