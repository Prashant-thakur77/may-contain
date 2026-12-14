import { describe, it, expect, vi } from 'vitest';

vi.mock('@forge/llm', () => ({ chat: async () => { throw new Error('no model in tests'); } }));
import { analyze } from '@may-contain/rules';
import { INGREDIENTS, PRODUCTS, SUPPLIERS } from '../src/shared/catalog';
import { FILM_INGREDIENTS, FILM_PRODUCTS, FILM_NOTES, FILM_HOLD_AGES_MIN, filmPrinted } from '../src/shared/filmCatalog';
import { patternExtract } from '../src/llm/extract';
import { verifyClaim } from '../src/pipeline/verify';
import { completeClaim } from '../src/pipeline/complete';
import { resolveChanges, applyChange, evaluateProduct, type IngredientLike } from '../src/pipeline/evaluate';

const ingredients: IngredientLike[] = [...INGREDIENTS, ...FILM_INGREDIENTS].map((i) => {
  const s = SUPPLIERS.find((x) => x.id === i.supplierId)!;
  return { id: i.id, name: i.name, item_code: i.itemCode, label_text: i.label, supplier_name: s.name, supplier_code: s.code };
});
const products = [...PRODUCTS, ...FILM_PRODUCTS];

function held(note: string) {
  const claim = verifyClaim(completeClaim(patternExtract(note), note).claim, note).claim;
  const out: string[] = [];
  for (const r of resolveChanges(claim, ingredients)) {
    if (!r.ingredient) continue;
    const applied = applyChange(r.ingredient, r.change);
    for (const p of products.filter((x) => x.recipe.includes(r.ingredient!.id) && x.printJob)) {
      const labels = p.recipe.map((id) => ingredients.find((i) => i.id === id)!.label_text);
      const v = evaluateProduct(labels, p.recipe.indexOf(r.ingredient.id), applied, { ingredients_text: labels.join(', '), contains_line: p.contains, version: p.labelVersion }, { market: 'US' });
      for (const a of [...v.newAllergens, ...v.unknowns.map(() => '?')]) out.push(`${p.id}:${a}`);
    }
  }
  return out.sort();
}

describe('film seed', () => {
  it('has 40 products in all with unique ids and GTINs', () => {
    expect(products.length).toBe(40);
    expect(new Set(products.map((p) => p.id)).size).toBe(40);
    expect(new Set(products.map((p) => p.gtin)).size).toBe(40);
  });

  it('every film label declares what the rules find on it today', () => {
    for (const p of FILM_PRODUCTS) {
      const found = analyze(filmPrinted(p.recipe)).allergens;
      for (const a of found) expect(p.contains.toLowerCase(), p.name).toContain(a === 'tree_nut' ? 'tree nut' : a.replace('_', ' '));
    }
  });

  it('the five notes hold nine film print jobs and no base demo product', () => {
    const all = FILM_NOTES.flatMap((n) => held(n.text)).sort();
    expect(all).toEqual([
      'prd-f-caramel-bars:tree_nut', 'prd-f-caramel-cookies:tree_nut', 'prd-f-ginger-thins:milk', 'prd-f-herb-crisps:fish',
      'prd-f-lemon-glazed:egg', 'prd-f-rice-bites:wheat', 'prd-f-rice-crackers:wheat', 'prd-f-savory-crackers:milk', 'prd-f-shortbread-classic:milk',
    ].sort());
    expect(FILM_HOLD_AGES_MIN.length).toBe(all.length);
  });
});
