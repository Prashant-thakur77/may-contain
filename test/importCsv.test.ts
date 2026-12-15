// CSV import validation: every row checked before anything is written.
import { describe, expect, it } from 'vitest';
import { parseCsv, validateImport, contextFrom, TEMPLATES, IMPORT_ORDER } from '../src/shared/importCsv';
import { demoSiteData } from '../src/shared/demoSiteData';

const ctx = () => contextFrom(demoSiteData('2026-12-15'));

describe('parseCsv', () => {
  it('reads quoted fields, doubled quotes and CRLF or LF', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\nz,\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"'], ['z', '']]);
  });
});

describe('validateImport', () => {
  it('accepts every sample against the demo data in order', () => {
    expect(IMPORT_ORDER).toEqual(['ingredients', 'products', 'recipes', 'labels']);
    const ing = validateImport('ingredients', TEMPLATES.ingredients.sample, ctx());
    expect(ing.preview.errors).toEqual([]);
    expect(ing.preview).toMatchObject({ rows: 3, valid: 3, creates: 3, updates: 0 });
    expect(ing.ops.filter((o) => o.kind === 'supplier').map((o) => (o as any).name)).toEqual(['Northfield Grain', 'Dale Dairy']);
    expect(validateImport('products', TEMPLATES.products.sample, ctx()).preview.errors).toEqual([]);
  });

  it('reports a missing column on the header and stops', () => {
    const v = validateImport('products', 'gtin,name\r\n12345678,Bar\r\n', ctx());
    expect(v.preview.errors).toEqual([{ row: 0, column: 'line', message: 'Missing column "line".' }]);
    expect(v.ops).toEqual([]);
  });

  it('gives each bad row its own error with the column', () => {
    const v = validateImport('products', 'gtin,name,line\r\n12AB,Bar,Bars\r\n12345678,,Bars\r\n12345678,Bar,Bars\r\n', ctx());
    expect(v.preview.errors).toEqual([
      { row: 1, column: 'gtin', message: '"12AB" is not 8 to 14 digits.' },
      { row: 2, column: 'name', message: '"name" is required.' },
      { row: 3, column: 'gtin', message: '12345678 appears twice in this file.' },
    ]);
  });

  it('updates an existing item code and warns that an import does not hold print jobs', () => {
    const v = validateImport('ingredients', 'item_code,name,supplier,ingredient_statement\r\nCAL-441,Roasted peanuts,Calder Ingredients,ROASTED PEANUTS\r\n', ctx());
    expect(v.preview).toMatchObject({ valid: 1, creates: 0, updates: 1 });
    expect(v.ops).toEqual([expect.objectContaining({ kind: 'ingredient', id: 'ing-soynuts', labelText: 'ROASTED PEANUTS', create: false })]);
    expect(v.preview.warnings.join(' ')).toMatch(/does not hold print jobs/);
  });

  it('a new label version retires the current one', () => {
    const v = validateImport('labels', 'gtin,version,printed_ingredients,contains_line\r\n2004011001320,9,"INGREDIENTS: FLOUR.",CONTAINS: WHEAT.\r\n', ctx());
    expect(v.preview.errors).toEqual([]);
    const op = v.ops[0] as any;
    expect(op).toMatchObject({ kind: 'label', productId: 'prd-ginger', version: 9, create: true });
    expect(op.retire).toMatch(/^lbl-ginger-v\d+$/);
  });

  it('refuses a label version older than the current one', () => {
    const v = validateImport('labels', 'gtin,version,printed_ingredients\r\n2004011001320,1,"INGREDIENTS: FLOUR."\r\n', ctx());
    expect(v.preview.errors[0]!.message).toMatch(/^Version 1 is older than the current label \(v\d+\)\.$/);
  });

  it('refuses more rows than the limit', () => {
    const big = 'gtin,name,line\r\n' + Array.from({ length: 2001 }, (_, i) => `${10000000 + i},P${i},Bars`).join('\r\n');
    expect(validateImport('products', big, ctx()).preview.errors[0]!.message).toMatch(/At most 2000 rows/);
  });
});
