// Runs the pure pipeline stages (verify -> resolve -> apply -> evaluate) on the Hartwell catalog
// without Jira, SQL or the model, so tests can check what each sample note would hold.
import { INGREDIENTS, PRODUCTS, SUPPLIERS } from '../src/shared/catalog';
import { verifyClaim } from '../src/pipeline/verify';
import { completeClaim } from '../src/pipeline/complete';
import { resolveChanges, applyChange, evaluateProduct, type IngredientLike } from '../src/pipeline/evaluate';
import type { ChangeClaim } from '../src/llm/schema';

export const ingredients: IngredientLike[] = INGREDIENTS.map((i) => {
  const s = SUPPLIERS.find((x) => x.id === i.supplierId)!;
  return { id: i.id, name: i.name, item_code: i.itemCode, label_text: i.label, supplier_name: s.name, supplier_code: s.code };
});

export interface Outcome {
  product: string;
  newAllergens: string[];
  unknowns: string[];
  proposed: string;
}

export function runPure(claim: ChangeClaim, note: string): { outcomes: Outcome[]; dropped: number; matched: string[] } {
  const checked = verifyClaim(completeClaim(claim, note).claim, note);
  const resolved = resolveChanges(checked.claim, ingredients);
  const outcomes: Outcome[] = [];
  const matched: string[] = [];
  for (const r of resolved) {
    if (!r.ingredient) continue;
    matched.push(r.ingredient.id);
    const applied = applyChange(r.ingredient, r.change);
    for (const p of PRODUCTS.filter((x) => x.recipe.includes(r.ingredient!.id))) {
      const labels = p.recipe.map((id) => ingredients.find((i) => i.id === id)!.label_text);
      const v = evaluateProduct(labels, p.recipe.indexOf(r.ingredient.id), applied, { ingredients_text: labels.join(', '), contains_line: p.contains, version: p.labelVersion }, { market: 'US' });
      outcomes.push({ product: p.name, newAllergens: v.newAllergens, unknowns: v.unknowns.map((u: any) => u.term ?? String(u)), proposed: v.proposedContainsLine });
    }
  }
  return { outcomes, dropped: checked.dropped.length, matched };
}
