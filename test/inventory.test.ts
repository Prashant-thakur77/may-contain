// Taking one imported item out: refused while anything depends on it. Reading a product from a job's text.
import { describe, expect, it } from 'vitest';
import { inventory, removable } from '../src/shared/inventory';
import { productInText } from '../src/shared/jobProduct';
import { labelCheck } from '../src/shared/registers';
import type { SiteData } from '../src/shared/registerTypes';

const data = (over: Partial<SiteData> = {}): SiteData => ({
  market: 'US',
  declareRefinedOils: false,
  synonyms: [],
  suppliers: [],
  ingredients: [
    { id: 'ing-imp-oat', name: 'Oat flour', itemCode: 'NOR-100', supplierId: 's', supplierName: 'Northfield', labelText: 'OAT FLOUR', statement: '' },
    { id: 'ing-imp-old', name: 'Old syrup', itemCode: 'OLD-1', supplierId: 's', supplierName: 'Northfield', labelText: 'CORN SYRUP', statement: '' },
    { id: 'ing-demo', name: 'Demo flour', itemCode: 'D-1', supplierId: 's', supplierName: 'Northfield', labelText: 'WHEAT FLOUR', statement: '' },
  ],
  products: [{ id: 'prd-imp-bar', name: 'Oat Bars', gtin: '2004011009991', line: 'Bars', recipe: ['ing-imp-oat'] }],
  labels: [{ id: 'lbl-1', productId: 'prd-imp-bar', version: 2, ingredientsText: 'INGREDIENTS: OAT FLOUR.', containsLine: '', palLine: '' }],
  pal: [],
  statements: [],
  openHolds: [],
  printJobs: [],
  labelFixes: [],
  ...over,
});

describe('what can be removed', () => {
  it('an unused imported ingredient can; one in a recipe or from the demo cannot', () => {
    expect(removable(data(), 'ingredient', 'ing-imp-old')).toHaveProperty('item');
    expect(removable(data(), 'ingredient', 'ing-imp-oat')).toEqual({ refusal: 'Oat flour was not removed. Still in the recipe of Oat Bars. Import a recipe without it, or remove the product first.' });
    expect(removable(data(), 'ingredient', 'ing-demo')).toEqual({ refusal: expect.stringContaining('Part of the demo') });
    expect(removable(data(), 'ingredient', 'nope')).toHaveProperty('refusal');
    expect(removable(data(), 'product', 'ing-imp-old')).toHaveProperty('refusal');
  });

  it('a product is kept while a question, a label fix or an unprinted job is open', () => {
    const why = (d: SiteData) => inventory(d).find((x) => x.kind === 'product')!.blocked;
    expect(why(data())).toBeNull();
    expect(why(data({ printJobs: [{ productId: 'prd-imp-bar', issueKey: 'LP-3', status: 'Printed' }] }))).toBeNull();
    expect(why(data({ printJobs: [{ productId: 'prd-imp-bar', issueKey: 'LP-3', status: 'Ready' }] }))).toBe('LP-3 has not gone to print. Print or delete it in Jira first.');
    expect(why(data({ labelFixes: [{ productId: 'prd-imp-bar', labelId: 'lbl-1', issueKey: 'LP-8', state: 'open', containsLine: '' }] }))).toContain('LP-8');
    expect(why(data({ openHolds: [{ productId: 'prd-imp-bar', issueKey: 'LP-3', allergen: 'milk', kind: 'allergen', requestKey: 'SUP-1' }] }))).toContain('Answer it first');
  });
});

describe('the label check and a supplier change nobody is asked about', () => {
  const pending = [{ changeId: 'c1', requestKey: 'SUP-7', productId: 'prd-imp-bar', ingredientId: 'ing-imp-oat', ingredientAfter: 'OAT FLOUR (OATS, MILK POWDER)', summary: 'adds milk powder' }];
  it('reads the recipe as it will be, so the label is red and the fix declares it', () => {
    expect(labelCheck(data()).rows[0]!.findings.some((f) => f.severity === 'red')).toBe(false);
    const row = labelCheck(data({ pending })).rows[0]!;
    expect(row.status).toBe('red');
    expect(row.recipe).toContain('MILK POWDER');
    expect(row.proposedContainsLine).toMatch(/milk/i);
    expect(row.fromNotes).toEqual([{ requestKey: 'SUP-7', summary: 'adds milk powder' }]);
  });
});

describe('the product a job names', () => {
  const ps = [
    { id: 'a', name: 'Oat Bars', gtin: '2004011009991' },
    { id: 'b', name: 'Honey Oat Bars', gtin: '02004011000028' },
    { id: 'c', name: 'Ginger Snaps', gtin: '2004011000035' },
  ];
  it.each([
    ['Print run for GTIN 2004011009991', 'a'],
    ['code 2004011000028 rush', 'b'], // leading zero
    ['Labels 2 004011 000035', 'c'], // spaces as printed under a barcode
    ['Honey Oat Bars, 500 labels', 'b'], // the longer name wins
    ['HONEY-OAT BARS reprint', 'b'],
    ['oat bars', 'a'],
  ])('%s', (text, id) => expect(productInText(text, ps)?.id).toBe(id));
  it.each(['Labels for Friday', 'Oat Bars and Ginger Snaps', 'Order 12345678901234567890', '2004011009991 and 2004011000035', 'Oat Barstools'])('%s: not guessed', (text) => expect(productInText(text, ps)).toBeNull());
});
