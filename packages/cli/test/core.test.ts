import { describe, expect, it } from 'vitest';
import { allergenMatrix, matrixCsv, checkChange, checkIngredients, checkLabelAgainstRecipe, planLine, proposeContainsLine, readProducts } from '../src/core.js';

describe('check_ingredients', () => {
  it('finds hidden names with their rule and source', () => {
    const r = checkIngredients('Sugar, whey powder, tahini, semolina, natural flavour');
    expect(r.allergens).toEqual(expect.arrayContaining(['Milk', 'Sesame', 'Wheat']));
    const whey = r.findings.find((f) => f.matched.toLowerCase() === 'whey')!;
    expect(whey).toMatchObject({ allergen: 'Milk', rule: expect.stringMatching(/^milk\./) });
    expect(whey.sourceUrl).toMatch(/^https:\/\//);
    expect(r.vague.map((v) => v.words.toLowerCase())).toContain('natural flavour');
  });

  it('says what a printed Contains line leaves out, and keeps "may contain" apart', () => {
    const r = checkIngredients('INGREDIENTS: wheat flour, butter (milk), roasted peanuts. CONTAINS: WHEAT, MILK. May contain tree nuts.');
    expect(r.containsLine?.missing).toEqual(['Peanut']);
    expect(r.mayContain?.names).toEqual(['Tree nuts']);
    expect(r.allergens).not.toContain('Tree nuts');
  });

  it('uses the market', () => {
    expect(checkIngredients('celery, mustard seed', { market: 'EU' }).allergens).toEqual(expect.arrayContaining(['Celery', 'Mustard']));
    expect(checkIngredients('celery', { market: 'US' }).allergens).toEqual([]);
    expect(() => checkIngredients('milk', { market: 'XX' as never })).toThrow(/Unknown market/);
  });
});

describe('check_supplier_change', () => {
  it('holds a soy nut to peanut swap on a label that does not declare peanut', () => {
    const r = checkChange('Roasted soy nuts (soybeans, salt)', 'Roasted peanuts (peanuts, salt)', 'CONTAINS: WHEAT, MILK, SOY.');
    expect(r.verdict).toBe('hold');
    expect(r.added.map((a) => a.allergen)).toEqual(['Peanut']);
    expect(r.removed).toEqual(['Soy']);
    expect(r.proposedContainsLine).toMatch(/wheat, milk, soy, peanut/i);
  });

  it('passes a harmless change and asks about a vague one', () => {
    expect(checkChange('cane sugar', 'cane sugar, molasses').verdict).toBe('pass');
    expect(checkChange('vanilla extract', 'natural flavouring').verdict).toBe('ask_supplier');
  });

  it('does not hold what the label declares already', () => {
    const r = checkChange('salt, garlic', 'salt, garlic, whey (milk)', 'Contains: milk');
    expect(r.verdict).toBe('pass');
    expect(r.added[0]).toMatchObject({ allergen: 'Milk', declared: true });
  });
});

describe('check_label', () => {
  it('refuses "may contain" for an allergen in the recipe, and a gluten-free claim with barley', () => {
    const r = checkLabelAgainstRecipe({ recipe: 'oats, sugar, eggs, barley malt', containsLine: 'Contains: none', mayContain: 'May contain egg', claims: 'Gluten-free' });
    expect(r.status).toBe('red');
    expect(r.findings.map((f) => f.kind)).toEqual(expect.arrayContaining(['pal_only']));
    expect(r.proposedContainsLine).toMatch(/EGG/i);
  });

  it('is green for a label that declares the recipe', () => {
    expect(checkLabelAgainstRecipe({ recipe: 'wheat flour, butter, sugar', containsLine: 'Contains: wheat, milk' }).status).toBe('green');
  });
});

describe('propose and plan', () => {
  it('names the tree nut', () => {
    expect(proposeContainsLine('oats, pecans, honey').line).toMatch(/PECAN/i);
  });

  it('finds the order with the fewest cleans', () => {
    const r = planLine([
      { name: 'Peanut bar', ingredients: 'oats, peanuts, milk powder' },
      { name: 'Plain oat bar', ingredients: 'oats, honey' },
      { name: 'Milk bar', ingredients: 'oats, milk powder' },
    ]);
    expect(r.cleansInGivenOrder).toBe(1);
    expect(r.fewestCleans).toBe(0);
    expect(r.runOrder.map((s) => s.product)).toEqual(['Plain oat bar', 'Milk bar', 'Peanut bar']);
  });

  it('reads CSV with quotes and JSON', () => {
    expect(readProducts('name,ingredients\n"Bar, plain","oats, ""honey"""\nCookie,flour')).toEqual([
      { name: 'Bar, plain', ingredients: 'oats, "honey"' },
      { name: 'Cookie', ingredients: 'flour' },
    ]);
    expect(readProducts('[{"name":"a","ingredients":"b"}]')).toHaveLength(1);
    expect(() => readProducts('product,list\na,b')).toThrow(/name/);
  });
});

describe('allergen matrix', () => {
  const range = [
    { name: 'Shortbread', ingredients: 'wheat flour, butter, sugar' },
    { name: 'Tahini bar', ingredients: 'sesame paste, honey, natural flavour' },
    { name: 'Plain rice cake', ingredients: 'rice, salt' },
  ];
  it('marks each allergen per product, in the market order, and counts them', () => {
    const m = allergenMatrix(range);
    expect(m.rows[0]!.contains).toEqual(['Milk', 'Wheat']);
    expect(m.rows[1]).toMatchObject({ contains: ['Sesame'], askTheSupplier: ['natural flavour'] });
    expect(m.rows[2]!.contains).toEqual([]);
    expect(m.counts).toMatchObject({ Milk: 1, Wheat: 1, Sesame: 1, Peanut: 0 });
  });
  it('writes CSV with one column per allergen and quotes what needs it', () => {
    const csv = matrixCsv(allergenMatrix([{ name: 'Nuts, mixed', ingredients: 'almonds, cashews' }]));
    const [head, row] = csv.split('\n');
    expect(head!.split(',')[0]).toBe('Product');
    expect(row!.startsWith('"Nuts, mixed"')).toBe(true);
    expect(row!).toContain('x');
  });
  it('uses the EU names and order', () => {
    expect(allergenMatrix(range, { market: 'EU' }).rows[0]!.contains).toEqual(expect.arrayContaining(['Milk']));
  });
});
