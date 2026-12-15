import { describe, expect, it } from 'vitest';
import { checkPasted, feedUrl, fromOpenFda, ingredientWords, matchRecalls, recallNote, supplierWords, type FdaRecall } from '../src/shared/recallWatch';

const recall = (p: Partial<FdaRecall>): FdaRecall => ({
  recallNumber: 'F-0001-2026', eventId: '1', date: '2026-11-02', firm: 'Somebody Else Foods',
  product: 'Snack mix, 12 oz bag', reason: 'Undeclared peanut.', classification: 'Class I', status: 'Ongoing', ...p,
});

const data = {
  market: 'US' as const,
  ingredients: [
    { id: 'i1', name: 'Ground cumin', itemCode: 'SP-01', supplierId: 's1', supplierName: 'Calder Spice Co.', labelText: 'cumin', statement: 'Ground cumin seed. Contains: none.' },
    { id: 'i2', name: 'Dark chocolate chips', itemCode: 'CH-02', supplierId: 's2', supplierName: 'Brightwater Ingredients LLC', labelText: 'dark chocolate chips (sugar, chocolate liquor, cocoa butter, soy lecithin)', statement: 'sugar, chocolate liquor, cocoa butter, soy lecithin' },
    { id: 'i3', name: 'Whole milk powder', itemCode: 'DA-03', supplierId: 's3', supplierName: 'Gold', labelText: 'whole milk powder', statement: 'whole milk powder' },
  ],
  products: [
    { id: 'p1', name: 'Harvest Crunch', gtin: '', line: 'Bars', recipe: ['i1', 'i2'] },
    { id: 'p2', name: 'Oat Rounds', gtin: '', line: 'Cookies', recipe: ['i2'] },
  ],
  statements: [{ ingredientId: 'i2', statementDate: '2026-01-01', reviewBy: '2027-01-01', requestKey: 'SUP-9', requestedAt: '2026-12-01', reconfirmedAt: null }],
};

describe('recall watch matching', () => {
  it('matches a recall that names the supplier, with the products that use the ingredient', () => {
    const m = matchRecalls([recall({ firm: 'Brightwater Ingredients, Inc.', product: 'Caramel bits', reason: 'Undeclared milk.' })], data);
    expect(m).toHaveLength(1);
    expect(m[0].why).toBe('supplier');
    expect(m[0].ingredient.id).toBe('i2');
    expect(m[0].products).toEqual(['Harvest Crunch', 'Oat Rounds']);
    expect(m[0].notOnStatement.map((a) => a.id)).toEqual(['milk']);
    expect(m[0].requestKey).toBe('SUP-9');
  });

  it('matches the same kind of ingredient only when the recall allergen is not on the statement', () => {
    const peanutCumin = recall({ product: 'Ground Cumin, 1 lb bag', reason: 'Undeclared peanut protein found in ground cumin.' });
    const m = matchRecalls([peanutCumin], data);
    expect(m.map((x) => [x.why, x.ingredient.id])).toEqual([['ingredient', 'i1']]);
    // Same kind of product, but the allergen is already declared: no match.
    const milkPowder = recall({ product: 'Whole milk powder, 25 kg', reason: 'Undeclared milk.' });
    expect(matchRecalls([milkPowder], data)).toHaveLength(0);
  });

  it('ignores recalls with no allergen in the rule table, and short one-word supplier names', () => {
    expect(matchRecalls([recall({ firm: 'Brightwater Ingredients', reason: 'Undeclared Yellow No. 5.' })], data)).toHaveLength(0);
    expect(supplierWords('Gold')).toEqual([]);
    expect(matchRecalls([recall({ firm: 'Gold Star Bakery', reason: 'Undeclared egg.' })], data)).toHaveLength(0);
  });

  it('reads only the product name, not the ingredient list in the description', () => {
    const r = recall({ product: 'Pear ravioli, 1 lb. Ingredients: flour, ground cumin, shrimp', reason: 'Undeclared shrimp.' });
    expect(matchRecalls([r], data)).toHaveLength(0);
  });

  it('does not match compound products that only start with the ingredient', () => {
    const d = { ...data, ingredients: [{ id: 'r', name: 'Raisins', itemCode: 'R', supplierId: 'x', supplierName: '', labelText: 'raisins', statement: 'raisins' }] };
    expect(matchRecalls([recall({ product: 'Milk Chocolate Covered Raisins; 1 lb bag', reason: 'Undeclared milk.' })], d)).toHaveLength(0);
    // A one-word ingredient name matches by supplier only.
    expect(matchRecalls([recall({ product: 'Organic Thompson Raisins, 30 lb case', reason: 'Undeclared peanut.' })], d)).toHaveLength(0);
    const ginger = { ...data, ingredients: [{ id: 'g', name: 'Ground ginger', itemCode: 'G', supplierId: 'x', supplierName: '', labelText: 'ground ginger', statement: 'ground ginger' }] };
    expect(matchRecalls([recall({ product: 'Organic Ground Ginger, 25 lb', reason: 'Undeclared peanut.' })], ginger)).toHaveLength(1);
    expect(matchRecalls([recall({ product: 'Ginger snap cookies with ground ginger', reason: 'Undeclared peanut.' })], ginger)).toHaveLength(0);
  });

  it('needs every significant word of the ingredient name', () => {
    expect(ingredientWords('Dark chocolate chips, organic')).toEqual(['dark', 'chocolate', 'chips']);
    const m = matchRecalls([recall({ product: 'Milk chocolate chips', reason: 'Undeclared peanut.' })], data);
    expect(m).toHaveLength(0);
  });

  it('turns an openFDA record into the kept fields and writes a careful request line', () => {
    const r = fromOpenFda({ recall_number: 'F-1', event_id: '9', recall_initiation_date: '20261102', recalling_firm: 'X', product_description: 'Y', reason_for_recall: 'Undeclared sesame', classification: 'Class II', status: 'Ongoing', state: 'ignored' });
    expect(r).toEqual({ recallNumber: 'F-1', eventId: '9', date: '2026-11-02', firm: 'X', product: 'Y', reason: 'Undeclared sesame', classification: 'Class II', status: 'Ongoing' });
    const note = recallNote({ recall: r, why: 'supplier', allergens: [{ id: 'sesame', label: 'Sesame' }], notOnStatement: [] });
    expect(note).toContain('F-1');
    expect(note).toContain('not saying it affects');
  });

  it('asks openFDA for a 90-day window and nothing about the site', () => {
    const u = new URL(feedUrl(new Date('2026-12-15T00:00:00Z')));
    expect(u.hostname).toBe('api.fda.gov');
    expect(u.searchParams.get('search')).toBe('reason_for_recall:undeclared AND report_date:[20260916 TO 20261215]');
  });

  it('checks a pasted recall notice from any sender', () => {
    const v = checkPasted('Brightwater Ingredients LLC recalls caramel bits\nThe product may contain undeclared milk.', data);
    expect(v.allergens.map((a) => a.id)).toEqual(['milk']);
    expect(v.matches.map((m) => [m.why, m.ingredient.id, m.recall.recallNumber])).toEqual([['supplier', 'i2', 'pasted']]);
    expect(recallNote(v.matches[0])).toMatch(/^Why we are asking now: A recall notice we received names your company/);
    expect(checkPasted('Ground cumin, 1 lb bag\nUndeclared peanut.', data).matches.map((m) => m.ingredient.id)).toEqual(['i1']);
    // A supplier with two ingredients: a notice naming one of them lists only that one.
    const two = { ...data, ingredients: [...data.ingredients, { ...data.ingredients[1], id: 'i4', name: 'Cocoa powder', itemCode: 'CH-04', statement: 'cocoa', labelText: 'cocoa powder' }] };
    expect(checkPasted('Brightwater Ingredients recalls cocoa powder\nUndeclared milk.', two).matches.map((m) => m.ingredient.id)).toEqual(['i4']);
    expect(checkPasted('Brightwater Ingredients recalls caramel bits\nUndeclared milk.', two).matches.map((m) => m.ingredient.id).sort()).toEqual(['i2', 'i4']);
  });
});
