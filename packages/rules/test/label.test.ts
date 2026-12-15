import { describe, expect, it } from 'vitest';
import {
  analyze,
  checkProposedLabelFix,
  emphasize,
  formatContainsLine,
  isPrecautionaryOnly,
  parseContainsLine,
  splitLabel,
  toLegacyIds,
} from '../src/index.js';
import { labels } from './helpers.js';

describe('splitLabel', () => {
  it.each([
    [
      'INGREDIENTS: SUGAR, ENRICHED FLOUR (WHEAT FLOUR, NIACIN), MILK. CONTAINS: WHEAT, MILK.',
      'SUGAR, ENRICHED FLOUR (WHEAT FLOUR, NIACIN), MILK',
      'CONTAINS: WHEAT, MILK',
      null,
    ],
    [
      'Ingredients: Oats, Honey, Almonds. Contains: Tree Nuts (Almonds). May contain peanuts.',
      'Oats, Honey, Almonds',
      'Contains: Tree Nuts (Almonds)',
      'May contain peanuts',
    ],
    [
      'INGREDIENTS: WATER, SALT, CONTAINS 2% OR LESS OF: GARLIC, ONION. CONTAINS: SOY.',
      'WATER, SALT, CONTAINS 2% OR LESS OF: GARLIC, ONION',
      'CONTAINS: SOY',
      null,
    ],
    [
      'INGREDIENTS: CORN, SUNFLOWER OIL, SALT. PRODUCED IN A FACILITY THAT ALSO PROCESSES PEANUTS AND TREE NUTS.',
      'CORN, SUNFLOWER OIL, SALT',
      null,
      'PRODUCED IN A FACILITY THAT ALSO PROCESSES PEANUTS AND TREE NUTS',
    ],
    [
      'INGREDIENTS: WHEAT FLOUR, BUTTER, EGGS\nCONTAINS: WHEAT, MILK, EGG\nMADE ON SHARED EQUIPMENT WITH SESAME.',
      'WHEAT FLOUR, BUTTER, EGGS',
      'CONTAINS: WHEAT, MILK, EGG',
      'MADE ON SHARED EQUIPMENT WITH SESAME',
    ],
    ['WATER, SUGAR, CITRIC ACID', 'WATER, SUGAR, CITRIC ACID', null, null],
    [
      'INGREDIENTS: RICE, SEASONING (SALT, NATURAL FLAVOR (CONTAINS MILK)). CONTAINS: MILK.',
      'RICE, SEASONING (SALT, NATURAL FLAVOR (CONTAINS MILK))',
      'CONTAINS: MILK',
      null,
    ],
    ['INGREDIENTS: PEANUTS, SALT. ALLERGENS: PEANUTS.', 'PEANUTS, SALT', 'ALLERGENS: PEANUTS', null],
    [
      'INGREDIENTS: COCOA, SUGAR. ALLERGY ADVICE: MAY CONTAIN TRACES OF MILK AND HAZELNUTS.',
      'COCOA, SUGAR',
      null,
      'ALLERGY ADVICE: MAY CONTAIN TRACES OF MILK AND HAZELNUTS',
    ],
    [
      'INGREDIENTS: SHRIMP, WATER, SALT. CONTAINS: SHRIMP. MAY CONTAIN FISH.',
      'SHRIMP, WATER, SALT',
      'CONTAINS: SHRIMP',
      'MAY CONTAIN FISH',
    ],
    [
      'INGREDIENTS: CHICKEN, WHEAT FLOUR, SPICES (MUSTARD). CONTAINS WHEAT AND MUSTARD.',
      'CHICKEN, WHEAT FLOUR, SPICES (MUSTARD)',
      'CONTAINS WHEAT AND MUSTARD',
      null,
    ],
    [
      'INGREDIENTS: ALMONDS, SEA SALT. MAY CONTAIN PEANUTS. CONTAINS: ALMONDS.',
      'ALMONDS, SEA SALT',
      'CONTAINS: ALMONDS',
      'MAY CONTAIN PEANUTS',
    ],
    [
      'Nutrition Facts Serving size 30g. Ingredients: Rolled oats, honey. Contains: none of the major allergens.',
      'Rolled oats, honey. Contains: none of the major allergens',
      null,
      null,
    ],
    [
      'INGREDIENTS: SALMON, SALT. CONTAINS: FISH (SALMON).',
      'SALMON, SALT',
      'CONTAINS: FISH (SALMON)',
      null,
    ],
    [
      'INGREDIENTS: COOKIE (WHEAT FLOUR, SUGAR), CONTAINS: WHEAT; FROSTING (SUGAR, BUTTER), CONTAINS: MILK. CONTAINS: WHEAT, MILK.',
      'COOKIE (WHEAT FLOUR, SUGAR), CONTAINS: WHEAT; FROSTING (SUGAR, BUTTER), CONTAINS: MILK',
      'CONTAINS: WHEAT, MILK',
      null,
    ],
    [
      'INGREDIENTS: FLOUR (WHEAT, MALTED BARLEY, CONTAINS: WHEAT, SOY',
      'FLOUR (WHEAT, MALTED BARLEY',
      'CONTAINS: WHEAT, SOY',
      null,
    ],
    [
      'INGREDIENTS: SUGAR, PALM OIL. THIS PRODUCT IS MANUFACTURED IN A FACILITY THAT ALSO CONTAINS MILK.',
      'SUGAR, PALM OIL',
      null,
      'THIS PRODUCT IS MANUFACTURED IN A FACILITY THAT ALSO CONTAINS MILK',
    ],
    [
      'Ingredients - water, soybeans, nigari. Contains: soy.',
      'water, soybeans, nigari',
      'Contains: soy',
      null,
    ],
    [
      'INGREDIENTS: MILK CHOCOLATE (SUGAR, COCOA BUTTER, MILK). CONTAINS MILK, SOY & WHEAT.',
      'MILK CHOCOLATE (SUGAR, COCOA BUTTER, MILK)',
      'CONTAINS MILK, SOY & WHEAT',
      null,
    ],
    [
      'INGREDIENTS: BEEF, WATER, SALT; CONTAINS: NONE',
      'BEEF, WATER, SALT; CONTAINS: NONE',
      null,
      null,
    ],
    [
      'INGREDIENTS: SUGAR. CONTAINS: PEANUTS. MANUFACTURED ON EQUIPMENT THAT ALSO PROCESSES TREE NUTS.',
      'SUGAR',
      'CONTAINS: PEANUTS',
      'MANUFACTURED ON EQUIPMENT THAT ALSO PROCESSES TREE NUTS',
    ],
    [
      'INGREDIENTS: ENRICHED FLOUR, VEGETABLE OIL (MAY CONTAIN ONE OR MORE OF: SOYBEAN, CANOLA), SALT. CONTAINS: WHEAT.',
      'ENRICHED FLOUR, VEGETABLE OIL (MAY CONTAIN ONE OR MORE OF: SOYBEAN, CANOLA), SALT',
      'CONTAINS: WHEAT',
      null,
    ],
  ])('%j', (panel, ingredients, containsLine, precautionary) => {
    expect(splitLabel(panel)).toEqual({ ingredients, containsLine, precautionary });
  });

  // Precautionary wording as it is printed on real panels: a sentence after it, a reason clause before it,
  // and the common facility and equipment phrasings.
  it.each([
    [
      'INGREDIENTS: MUSHROOM, SEA SALT, NATURAL FLAVOR. ALLERGY ADVICE: MAY CONTAIN: WHEAT, MILK, PEANUTS, EGG, FISH AND CRUSTACEAN SHELLFISH. CAUTION: STEMS MAY BE HARD WHEN CHEWING.',
      'MUSHROOM, SEA SALT, NATURAL FLAVOR',
      null,
      'ALLERGY ADVICE: MAY CONTAIN: WHEAT, MILK, PEANUTS, EGG, FISH AND CRUSTACEAN SHELLFISH',
    ],
    [
      'INGREDIENTS: WHOLE GRAIN WHEAT FLOUR, WHEY PROTEIN, SEA SALT. CONTAINS MILK AND WHEAT. DUE TO PROCESSING ON SHARED EQUIPMENT, MAY ALSO CONTAIN TRACE AMOUNTS OF EGG, SOY, AND TREE NUTS.',
      'WHOLE GRAIN WHEAT FLOUR, WHEY PROTEIN, SEA SALT',
      'CONTAINS MILK AND WHEAT',
      'DUE TO PROCESSING ON SHARED EQUIPMENT, MAY ALSO CONTAIN TRACE AMOUNTS OF EGG, SOY, AND TREE NUTS',
    ],
    [
      'Ingredients: Oats, Sugar. Because of shared production lines, this product may contain peanuts.',
      'Oats, Sugar',
      null,
      'Because of shared production lines, this product may contain peanuts',
    ],
    [
      'Ingredients: Corn, Salt. Produced in a facility that also processes milk, eggs and wheat.',
      'Corn, Salt',
      null,
      'Produced in a facility that also processes milk, eggs and wheat',
    ],
    [
      'INGREDIENTS: RICE FLOUR, SUGAR. CONTAINS: NONE OF THE ABOVE. MANUFACTURED ON EQUIPMENT SHARED WITH PEANUTS AND SESAME.',
      'RICE FLOUR, SUGAR. CONTAINS: NONE OF THE ABOVE',
      null,
      'MANUFACTURED ON EQUIPMENT SHARED WITH PEANUTS AND SESAME',
    ],
    ['Ingredients: Cocoa mass, sugar. May contain traces of milk and hazelnuts.', 'Cocoa mass, sugar', null, 'May contain traces of milk and hazelnuts'],
    [
      'INGREDIENTS: POTATOES, SUNFLOWER OIL, SALT. MADE IN A FACTORY THAT HANDLES MILK AND GLUTEN.',
      'POTATOES, SUNFLOWER OIL, SALT',
      null,
      'MADE IN A FACTORY THAT HANDLES MILK AND GLUTEN',
    ],
    [
      'INGREDIENTS: DATES, CASHEWS. CONTAINS: CASHEWS. THIS PRODUCT WAS MADE IN A FACILITY THAT ALSO PROCESSES PEANUTS. STORE IN A COOL, DRY PLACE.',
      'DATES, CASHEWS',
      'CONTAINS: CASHEWS',
      'THIS PRODUCT WAS MADE IN A FACILITY THAT ALSO PROCESSES PEANUTS',
    ],
    ['INGREDIENTS: RICE, SALT. CONTAINS: SOY. MADE IN CANADA.', 'RICE, SALT', 'CONTAINS: SOY', null],
    [
      'INGREDIENTS: SUGAR, MILK POWDER. CONTAINS: MILK. FOR ALLERGENS, INCLUDING CEREALS CONTAINING GLUTEN, SEE INGREDIENTS IN BOLD. DISTRIBUTED BY EXAMPLE FOODS.',
      'SUGAR, MILK POWDER',
      'CONTAINS: MILK',
      null,
    ],
  ])('real precautionary phrasing %j', (panel, ingredients, containsLine, precautionary) => {
    expect(splitLabel(panel)).toEqual({ ingredients, containsLine, precautionary });
  });

  // An allergen that is declared or used must never end up only in the precautionary part.
  it.each([
    // a component after a mid-panel "may contain" stays in the list
    ['COOKIE: FLOUR (WHEAT), SUGAR. MAY CONTAIN NUTS. FILLING: PEANUT BUTTER, SALT.', ['peanut', 'wheat']],
    // a warning sentence that declares an allergen is not skipped as advice
    ['INGREDIENTS: SUGAR, WHEY. CONTAINS: MILK. WARNING: CONTAINS PEANUTS.', ['milk', 'peanut']],
    // a reason clause that is not followed by precautionary wording is ingredient text
    ['INGREDIENTS: OATS, SALT. DUE TO THE ADDED ALMONDS, CRUNCHY.', ['tree_nut']],
    // advice that names an allergen keeps the Contains line from closing the panel early
    ['INGREDIENTS: SUGAR, EGG WHITES. CONTAINS: EGG. NOTE: COATING HAS SESAME SEEDS.', ['egg', 'sesame']],
  ])('keeps the declared allergens of %j', (panel, allergens) => {
    const s = splitLabel(panel);
    const got = new Set([...analyze(s.ingredients).allergens, ...(s.containsLine ? parseContainsLine(s.containsLine) : [])]);
    for (const a of allergens) expect(got).toContain(a);
  });

  it('recovers the ingredients and statement of all 2,645 eval labels (allowing 3 messy panels)', () => {
    let mismatches = 0;
    for (const r of labels()) {
      const s = splitLabel(`INGREDIENTS: ${r.ingredients}. CONTAINS: ${r.statement}.`);
      const want = r.ingredients.replace(/\s+/g, ' ').trim().replace(/[.;,\s]+$/, '');
      if (s.ingredients !== want || s.containsLine !== `CONTAINS: ${r.statement}`.replace(/[.;,\s]+$/, '')) mismatches += 1;
    }
    expect(mismatches).toBeLessThanOrEqual(3);
  });
});

describe('parseContainsLine', () => {
  it.each([
    ['CONTAINS: WHEAT, MILK, SOY', undefined, ['wheat', 'milk', 'soy']],
    ['MILK, EGGS', undefined, ['milk', 'egg']],
    ['TREE NUTS (ALMONDS, CASHEWS)', undefined, ['tree_nut']],
    ['TREE NUTS (COCONUT)', undefined, []],
    ['TREE NUTS (COCONUT), MILK', undefined, ['milk']],
    ['TREE NUTS', undefined, ['tree_nut']],
    ['PECANS AND WALNUTS', undefined, ['tree_nut']],
    ['BRAZIL NUTS', undefined, ['tree_nut']],
    ['PINE NUTS', undefined, ['tree_nut']],
    ['PINEAPPLE', undefined, []],
    ['FISH (ANCHOVY), SOY', undefined, ['fish', 'soy']],
    ['COD', undefined, ['fish']],
    ['CRUSTACEAN SHELLFISH (SHRIMP)', undefined, ['crustacean']],
    ['SHELLFISH (CRAB)', undefined, ['crustacean']],
    ['CLAMS', undefined, ['mollusc']],
    ['CLAMS', 'US', []],
    ['OYSTERS, SHRIMP', 'EU', ['mollusc', 'crustacean']],
    ['WHEAT', 'EU', ['gluten']],
    ['WHEAT', 'CA', ['wheat', 'gluten']],
    ['BARLEY', undefined, ['gluten']],
    ['BARLEY', 'US', []],
    ['CELERY, MUSTARD', 'UK', ['celery', 'mustard']],
    ['CELERY, MUSTARD', 'US', []],
    ['SULPHITES', 'EU', ['sulphite']],
    ['SULPHUR DIOXIDE', 'ANZ', ['sulphite']],
    ['LUPIN', 'EU', ['lupin']],
    ['soy lecithin', undefined, ['soy']],
    ['Contains: Peanuts, Sesame.', 'US', ['peanut', 'sesame']],
    ['', undefined, []],
    ['NONE', undefined, []],
  ] as const)('%j (%s) -> %j', (line, market, expected) => {
    expect(parseContainsLine(line, market)).toEqual(expected);
  });

  it('agrees with the frozen answer key on all 2,645 statements', () => {
    const bad = labels().filter((r) => [...toLegacyIds(parseContainsLine(r.statement, 'US'))].sort().join() !== [...r.truth].sort().join());
    expect(bad.map((r) => r.statement)).toEqual([]);
  });
});

describe('formatContainsLine', () => {
  it('US keeps the given order', () => {
    expect(formatContainsLine(['wheat', 'milk', 'soy', 'peanut'], 'US').line).toBe('Contains: Wheat, Milk, Soy, Peanut');
  });

  it('US reminds to name species for tree nuts, fish and crustaceans', () => {
    const f = formatContainsLine(['tree_nut', 'crustacean'], 'US');
    expect(f.line).toBe('Contains: Tree nuts, Crustacean shellfish');
    expect(f.note).toMatch(/C\.5/);
    expect(f.citation.url).toBe('https://www.fda.gov/media/117410/download');
  });

  it('drops allergens the market does not regulate, and duplicates', () => {
    expect(formatContainsLine(['milk', 'mollusc', 'milk', 'celery'], 'US').line).toBe('Contains: Milk');
  });

  it('EU and UK return a note: the fix is emphasis in the list', () => {
    for (const m of ['EU', 'UK'] as const) {
      const f = formatContainsLine(['milk'], m);
      expect(f.line).toBeNull();
      expect(f.note).toMatch(/emphasi/);
    }
  });

  it('ANZ uses the PEAL summary statement', () => {
    expect(formatContainsLine(['milk', 'wheat'], 'ANZ').line).toBe('Contains milk, wheat');
  });

  it('CA uses a Contains line', () => {
    expect(formatContainsLine(['mustard', 'sulphite'], 'CA').line).toBe('Contains: Mustard, Sulphites');
  });

  it('nothing to declare gives no line', () => {
    expect(formatContainsLine([], 'US').line).toBeNull();
  });
});

describe('emphasize', () => {
  it('wraps each hit as **WORD** and returns the spans', () => {
    const text = 'Wheat flour, sugar, butter (milk), salt';
    const r = analyze(text, { market: 'EU' });
    const e = emphasize(text, r.hits);
    expect(e.text).toBe('**Wheat flour**, sugar, **butter** (**milk**), salt');
    expect(e.spans).toEqual([
      [0, 11],
      [20, 26],
      [28, 32],
    ]);
  });

  it('merges overlapping spans', () => {
    const e = emphasize('abcdef', [{ span: [0, 3] }, { span: [2, 5] }]);
    expect(e.text).toBe('**abcde**f');
  });

  it('no hits leaves the text unchanged', () => {
    expect(emphasize('salt', []).text).toBe('salt');
  });
});

describe('precautionary wording', () => {
  it.each([
    ['May contain peanuts', true],
    ['MAY CONTAIN TRACES OF TREE NUTS', true],
    ['Produced in a facility that also processes milk', true],
    ['Made on shared equipment with sesame', true],
    ['Manufactured in a facility that also contains peanuts', true],
    ['Due to processing on shared equipment, may contain egg, soy and tree nuts', true],
    ['Manufactured on equipment shared with wheat', true],
    ['Made in a factory that handles nuts', true],
    ['Produced in our facility which also processes sesame', true],
    ['Contains milk. Due to shared equipment, may contain egg.', false],
    ['Contains: peanuts', false],
    ['Contains peanuts. May contain tree nuts.', false],
    ['Peanuts', false],
  ])('isPrecautionaryOnly(%j) = %s', (text, expected) => {
    expect(isPrecautionaryOnly(text)).toBe(expected);
  });
});

describe('checkProposedLabelFix', () => {
  it('refuses "may contain" for an allergen that is in the recipe (US)', () => {
    const r = checkProposedLabelFix(
      { recipeAllergens: ['peanut', 'milk'], proposedContains: 'Contains: Milk', proposedPrecautionary: 'May contain peanuts' },
      'US',
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.precautionaryOnly).toEqual(['peanut']);
      expect(r.reason).toMatch(/D\.1\/D\.6/);
      expect(r.reason).toMatch(/D\.14/);
      expect(r.reason).toMatch(/D\.15/);
      expect(r.citation.url).toBe('https://www.fda.gov/media/117410/download');
    }
  });

  it('refuses a "Contains" field that is really precautionary wording', () => {
    const r = checkProposedLabelFix({ recipeAllergens: ['egg'], proposedContains: 'May contain traces of egg', proposedPrecautionary: null }, 'US');
    expect(r.ok).toBe(false);
    expect(r.precautionaryOnly).toEqual(['egg']);
  });

  it('refuses "produced in a facility" wording for a recipe allergen', () => {
    const r = checkProposedLabelFix(
      { recipeAllergens: ['sesame'], proposedContains: null, proposedPrecautionary: 'Produced in a facility that also processes sesame' },
      'US',
    );
    expect(r.ok).toBe(false);
  });

  it('reports allergens that are not declared at all', () => {
    const r = checkProposedLabelFix({ recipeAllergens: ['milk', 'soy'], proposedContains: 'Contains: Milk', proposedPrecautionary: null }, 'US');
    expect(r).toMatchObject({ ok: false, missing: ['soy'], precautionaryOnly: [] });
  });

  it('accepts a complete Contains line, with or without precautionary wording for other allergens', () => {
    expect(
      checkProposedLabelFix(
        { recipeAllergens: ['peanut', 'milk'], proposedContains: 'Contains: Milk, Peanuts', proposedPrecautionary: 'May contain tree nuts' },
        'US',
      ).ok,
    ).toBe(true);
    expect(checkProposedLabelFix({ recipeAllergens: ['wheat'], proposedContains: ['wheat'], proposedPrecautionary: null }, 'US').ok).toBe(true);
  });

  it('ignores recipe allergens the market does not regulate', () => {
    expect(checkProposedLabelFix({ recipeAllergens: ['mollusc'], proposedContains: null, proposedPrecautionary: null }, 'US').ok).toBe(true);
  });

  it('EU refusal cites Article 21', () => {
    const r = checkProposedLabelFix({ recipeAllergens: ['mollusc'], proposedContains: null, proposedPrecautionary: 'May contain molluscs' }, 'EU');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.citation.url).toMatch(/article\/21/);
  });

  it('a declared wheat covers gluten in Canada', () => {
    expect(checkProposedLabelFix({ recipeAllergens: ['wheat', 'gluten'], proposedContains: 'Contains: Wheat', proposedPrecautionary: null }, 'CA').ok).toBe(true);
  });
});
