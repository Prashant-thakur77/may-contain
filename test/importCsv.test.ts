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
  it('refuses a recipe that lists one item twice, instead of writing half of it', () => {
    const c = ctx();
    const gtin = c.products[0]!.gtin;
    const code = c.ingredients[0]!.itemCode;
    const v = validateImport('recipes', `gtin,position,item_code\n${gtin},1,${code}\n${gtin},2,${code}`, c);
    expect(v.preview.errors.map((e) => e.message).join()).toMatch(/twice. Put it on one row/);
  });
  it('accepts every sample against the demo data in order', () => {
    expect(IMPORT_ORDER).toEqual(['ingredients', 'products', 'recipes', 'labels', 'printjobs']);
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

  it('takes the Contains line and the may-contain sentence out of a whole panel in one column', () => {
    const v = validateImport('labels', 'gtin,version,printed_ingredients\r\n2004011001320,9,"INGREDIENTS: WHEAT FLOUR, SUGAR, EGGS, SALT. CONTAINS: WHEAT, EGG. MAY CONTAIN PEANUTS."\r\n', ctx());
    expect(v.preview.errors).toEqual([]);
    expect(v.ops[0]).toMatchObject({ ingredientsText: 'WHEAT FLOUR, SUGAR, EGGS, SALT', containsLine: 'CONTAINS: WHEAT, EGG', palLine: 'MAY CONTAIN PEANUTS' });
    expect(v.preview.warnings.join(' ')).toMatch(/^1 label has the Contains line/);
  });

  it('refuses a Contains line that disagrees with the one inside the panel', () => {
    const row = (c: string) => validateImport('labels', `gtin,version,printed_ingredients,contains_line\r\n2004011001320,9,"FLOUR, EGGS. CONTAINS: WHEAT, EGG.","${c}"\r\n`, ctx()).preview.errors;
    expect(row('CONTAINS: WHEAT.')[0]).toMatchObject({ column: 'contains_line', message: expect.stringContaining('CONTAINS: WHEAT, EGG') });
    expect(row('Contains egg and wheat')).toEqual([]);
  });

  it('refuses a label version older than the current one', () => {
    const v = validateImport('labels', 'gtin,version,printed_ingredients\r\n2004011001320,1,"INGREDIENTS: FLOUR."\r\n', ctx());
    expect(v.preview.errors[0]!.message).toMatch(/^Version 1 is older than the current label \(v\d+\)\.$/);
  });

  it('refuses more rows than the limit', () => {
    const big = 'gtin,name,line\r\n' + Array.from({ length: 2001 }, (_, i) => `${10000000 + i},P${i},Bars`).join('\r\n');
    expect(validateImport('products', big, ctx()).preview.errors[0]!.message).toMatch(/At most 2000 rows/);
  });

  it('every template has a sample whose header lists exactly its columns', () => {
    for (const k of IMPORT_ORDER) expect(parseCsv(TEMPLATES[k].sample)[0]).toEqual(TEMPLATES[k].columns.map((c) => c.name));
  });
});

describe('print jobs', () => {
  const withProject = () => ({ ...ctx(), printJobs: [{ issueKey: 'LP-1', productId: 'prd-harvest' }], labelPrintKey: 'LP' });

  it('creates a job for a product with a current label, and links an existing one', () => {
    const v = validateImport('printjobs', 'gtin,issue_key,summary\r\n2004011000118,,March run\r\n2004011000224,lp-7,\r\n2004011000118,LP-1,\r\n', withProject());
    expect(v.preview.errors).toEqual([]);
    expect(v.preview).toMatchObject({ valid: 3, creates: 2, updates: 1 });
    const ops = v.ops.filter((o) => o.kind === 'printjob') as any[];
    expect(ops.map((o) => o.issueKey)).toEqual([null, 'LP-7', 'LP-1']);
    expect(ops[0]).toMatchObject({ productId: 'prd-harvest', summary: 'March run', labelVersion: 3 });
  });

  it('refuses unknown products, keys from other projects, bad keys and repeats', () => {
    const v = validateImport('printjobs', 'gtin,issue_key\r\n99999999,\r\n2004011000118,SUP-3\r\n2004011000118,not a key\r\n2004011000224,LP-9\r\n2004011000224,LP-9\r\n', withProject());
    const msgs = v.preview.errors.map((e) => `${e.row}:${e.column}:${e.message}`);
    expect(msgs).toEqual([
      '1:gtin:No product with GTIN 99999999. Import products first.',
      '2:issue_key:SUP-3 is not in the Label print project (LP). Only print jobs there can be held.',
      '3:issue_key:"not a key" is not a work item key like LP-12.',
      '5:issue_key:LP-9 appears twice in this file.',
    ]);
  });

  it('needs the Label print project and a current label', () => {
    expect(validateImport('printjobs', TEMPLATES.printjobs.sample, { ...ctx(), labelPrintKey: null }).preview.errors[0]!.message).toMatch(/no Label print project yet/);
    const noLabel = { ...withProject(), labels: [] };
    expect(validateImport('printjobs', 'gtin\r\n2004011000118\r\n', noLabel).preview.errors[0]!.message).toMatch(/has no current label/);
  });

  it('allows at most 25 rows, because each is a Jira work item', () => {
    const big = 'gtin\r\n' + Array.from({ length: 26 }, () => '2004011000118').join('\r\n');
    expect(validateImport('printjobs', big, withProject()).preview.errors[0]!.message).toMatch(/At most 25 rows/);
  });
});

