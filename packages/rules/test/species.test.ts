import { describe, expect, it } from 'vitest';
import { analyze, cleanText, namesSpecies, speciesIn } from '../src/index.js';

const of = (text: string, market: any, group: any) => [...(speciesIn(text, { market }).get(group) ?? [])];

describe('species of an allergen group', () => {
  it.each([
    ['cod, anchovies', 'US', 'fish', ['cod', 'anchovy']],
    ['shrimp, crab meat', 'CA', 'crustacean', ['shrimp', 'crab']],
    ['pecans, marzipan', 'US', 'tree_nut', ['pecan', 'almond']],
    ['barley malt, rye flour', 'UK', 'gluten', ['barley', 'rye']],
    ['wheat flour, spelt flour', 'EU', 'gluten', ['wheat']],
    ['cod', 'EU', 'fish', []], // the EU asks for the word "fish" or the fish itself, not a declared species
    ['fish sauce, shellfish', 'US', 'fish', []], // the species is not named
  ] as const)('%s (%s) %s -> %j', (text, market, group, expected) => {
    expect(of(text, market, group)).toEqual(expected);
  });

  it('reads the species printed on a Contains line, plural or not', () => {
    expect(namesSpecies('Contains: Fish (anchovies), milk', 'fish', 'anchovy', { market: 'US' })).toBe(true);
    expect(namesSpecies('Contains: Fish (cod)', 'fish', 'anchovy', { market: 'US' })).toBe(false);
  });
});

describe('a recipe joined from separate ingredients', () => {
  it('does not read peanuts beside an oil as peanut oil', () => {
    const recipe = 'INGREDIENTS: PEANUT, CANOLA OIL.';
    expect(analyze(recipe, { market: 'US' }).allergens).toEqual([]); // a printed list: one blend of oils
    expect(analyze(recipe, { market: 'US', separateItems: true }).allergens).toEqual(['peanut']);
    expect(analyze('INGREDIENTS: SOY, SUNFLOWER OIL.', { market: 'US', separateItems: true }).allergens).toEqual(['soy']);
  });
  it('still reads a refined oil blend inside one ingredient', () => {
    expect(analyze('INGREDIENTS: SALT, VEGETABLE OIL (SOYBEAN, CANOLA).', { market: 'US', separateItems: true }).allergens).toEqual([]);
  });
});

describe('words the tables used to miss', () => {
  it.each([
    ['SOYMILK', 'US', ['soy']],
    ['PEANUTBUTTER', 'US', ['peanut']],
    ['WHOLEWHEAT', 'US', ['wheat']],
    ['WHOLEMEAL', 'UK', ['gluten']],
    ['DAIRY SOLIDS', 'US', ['milk']],
    ['NON-DAIRY CREAMER (PALM OIL)', 'US', []],
    ['GORGONZOLA, HALLOUMI', 'US', ['milk']],
    ['PERCH', 'US', ['fish']],
    ['CRAWDADS', 'US', ['crustacean']],
    ['MIXED NUTS', 'US', ['tree_nut']],
    ['PINE KERNELS', 'CA', ['tree_nut']],
    ['VERMICELLI', 'US', ['wheat']],
    ['RICE VERMICELLI', 'US', []],
    ['CORN TORTILLAS', 'US', []],
    ['SOYNUT BUTTER', 'US', ['soy']],
    ['LUPINSEED FLOUR', 'EU', ['lupin']],
    ['PRESERVATIVE 223', 'ANZ', ['sulphite']],
    ['SULPHURED APRICOTS', 'EU', ['sulphite']],
    ['UNSULPHURED APRICOTS', 'EU', []],
  ] as const)('%s (%s) -> %j', (text, market, expected) => {
    expect(analyze(text, { market }).allergens).toEqual(expected);
  });

  it.each(['PESTO', 'HUMMUS', 'AIOLI', 'DASHI', 'WEIZENMEHL', 'Haselnüsse', 'cacahuate'])('%s is asked about, not passed', (text) => {
    expect(analyze(text, { market: 'US' }).unknowns.length).toBe(1);
  });

  it('reads words a PDF broke up', () => {
    const t = cleanText('Roasted pea-\nnuts, ﬁsh powder, ｍｉｌｋ, se\u00ADsame, gluten-\nfree oats');
    expect(analyze(t, { market: 'US' }).allergens).toEqual(['fish', 'milk', 'peanut', 'sesame']);
    expect(t).toContain('gluten-\nfree');
  });
});
