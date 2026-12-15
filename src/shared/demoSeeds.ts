// Hartwell Bakehouse, part two: a few label and supplier records that are deliberately not in order, so the
// label check, the allergen matrix, the PAL register and the statement register each have something to
// show right after "Build demo". Only products with no print job this week are touched, so the judge's
// path (peanut note -> LP-1 and LP-2 held) does not change.
import { INGREDIENTS, type DemoIngredient, type DemoProduct } from './catalog';

/** Printed label overrides: the label on file is out of step with today's recipe. */
export const LABEL_SEEDS: Record<string, { contains?: string; pal?: string }> = {
  // Whole eggs are an ingredient, but the label covers egg only with "may contain" (red).
  'prd-ginger': { contains: 'CONTAINS: WHEAT.', pal: 'MAY CONTAIN EGG.' },
  // Soy left the recipe; the label still declares it (amber). Its precautionary line has a recorded reason.
  'prd-oatraisin': { contains: 'CONTAINS: WHEAT, MILK, SOY.', pal: 'MADE ON SHARED EQUIPMENT THAT ALSO PROCESSES PECANS.' },
  // A precautionary line with no reason on record (amber).
  'prd-maple': { pal: 'MAY CONTAIN PEANUTS.' },
};

/** Ingredient overrides: the cheese powder's breakdown includes a vague "natural flavor" (needs a breakdown). */
export const INGREDIENT_SEEDS: Record<string, { label: string; statement: string }> = {
  'ing-cheddar': {
    label: 'CHEDDAR CHEESE POWDER (CHEDDAR CHEESE (MILK, CHEESE CULTURES, SALT, ENZYMES), WHEY, SALT, NATURAL FLAVOR)',
    statement: 'CHEDDAR CHEESE (MILK, CHEESE CULTURES, SALT, ENZYMES), WHEY, SALT, NATURAL FLAVOR',
  },
};

/** PAL register and claims as recorded by the coordinator. */
export const REGISTER_SEEDS: { productId: string; reason: string; source: string; claims: string }[] = [
  { productId: 'prd-oatraisin', reason: 'Bakes on oven line 2 straight after Maple Pecan Bars; pecan pieces can carry over despite the clean-down.', source: 'Shared line: oven line 2 (Maple Pecan Bars)', claims: '' },
  // A gluten-free claim on a recipe with barley malt (red).
  { productId: 'prd-cocoa', reason: '', source: '', claims: 'GLUTEN-FREE' },
];

/** Statement dates relative to the build day: one overdue, one due soon, one with no date, the rest current. */
export function statementSeeds(today: string): { ingredientId: string; statementDate: string | null; reviewBy: string | null }[] {
  const day = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  return INGREDIENTS.map((i, n) => {
    if (i.id === 'ing-cheddar') return { ingredientId: i.id, statementDate: day(-380), reviewBy: day(-15) };
    if (i.id === 'ing-crisprice') return { ingredientId: i.id, statementDate: day(-350), reviewBy: day(12) };
    if (i.id === 'ing-palm') return { ingredientId: i.id, statementDate: null, reviewBy: null };
    return { ingredientId: i.id, statementDate: day(-200 - (n % 7) * 10), reviewBy: day(165 - (n % 7) * 10) };
  });
}

export function seededIngredient(i: DemoIngredient): DemoIngredient {
  const s = INGREDIENT_SEEDS[i.id];
  return s ? { ...i, label: s.label, statement: s.statement } : i;
}

export function seededPrinted(p: DemoProduct): string {
  const byId = new Map(INGREDIENTS.map((i) => [i.id, seededIngredient(i)]));
  return 'INGREDIENTS: ' + p.recipe.map((id) => byId.get(id)!.label).join(', ') + '.';
}

export function seededContains(p: DemoProduct): string {
  return LABEL_SEEDS[p.id]?.contains ?? p.contains;
}

export function seededPal(p: DemoProduct): string {
  return LABEL_SEEDS[p.id]?.pal ?? p.pal ?? '';
}
