// The recipe a held print job will really print: today's ingredients with every supplier change that has an
// open question on the job. A label fix is proposed from it and checked against it, so one answer can never
// leave out what another open change adds.
import { analyze, declaresByEmphasis, emphasizeAllergens, type AllergenId, type AnalyzeOptions, type Market } from '@may-contain/rules';
import * as repo from '../db/repo';
import { proposedLine } from '../shared/registers';
import { recipeOptions, recipeWith, type OpenChange } from './evaluate';

export const OPEN_STATES = ['open', 'awaiting_label', 'escalated'];
export const isOpen = (h: Pick<repo.HoldRowDb, 'state'>): boolean => OPEN_STATES.includes(h.state);

export interface JobRecipe {
  text: string;
  allergens: AllergenId[];
  /** Ingredient id → its text once these changes are in. */
  after: Map<string, string>;
  containsLine: string;
  /** The list with each allergen marked **like this** where the market declares by emphasis. */
  ingredients: string;
}

export async function jobRecipe(productId: string, holds: repo.HoldRowDb[], opts: AnalyzeOptions & { market: Market }): Promise<JobRecipe | null> {
  const p = await repo.product(productId);
  const recipe = p?.recipe_id ? await repo.recipeIngredients(p.recipe_id) : [];
  const evidence = [...holds].sort((a, b) => String(a.opened_at).localeCompare(String(b.opened_at))).map((h) => repo.safeJson<any>(h.evidence_json, {}));
  let text: string;
  let after = new Map<string, string>();
  if (recipe.length) {
    const r = recipeWith(recipe as any, evidence.filter((ev) => ev.ingredientId && ev.ingredientAfter).map((ev): OpenChange => ({ ingredientId: ev.ingredientId, ingredientAfter: ev.ingredientAfter, change: ev.change })));
    text = r.text;
    after = r.after;
  } else {
    text = evidence.find((ev) => ev.recipeAfter)?.recipeAfter ?? '';
    if (!text) return null;
  }
  const ro = recipeOptions(opts);
  const label = await repo.currentLabel(productId);
  return {
    text,
    after,
    allergens: analyze(text, ro).allergens,
    containsLine: proposedLine(text, label?.contains_line ?? '', { ...ro, market: opts.market }),
    ingredients: declaresByEmphasis(opts.market) ? emphasizeAllergens(text, ro).text : text,
  };
}
