import { describe, expect, it } from 'vitest';
import {
  analyze,
  checkProposedLabelFix,
  emphasize,
  emphasizeAllergens,
  formatContainsLine,
  parseEmphasis,
  readEmphasis,
  isPrecautionaryOnly,
  parseContainsLine,
  allergensNamed,
  checkPanel,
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
    // wording that names an allergen without declaring it
    ['MAY CONTAIN PEANUTS', 'US', []],
    ['CONTAINS: MILK. MAY CONTAIN PEANUTS.', 'US', ['milk']],
    ['CONTAINS: MILK, MAY ALSO CONTAIN PEANUTS AND SESAME', 'US', ['milk']],
    ['MAY CONTAIN PEANUTS, CONTAINS MILK', 'US', ['milk']],
    ['CONTAINS: WHEAT. MADE IN A FACILITY THAT ALSO HANDLES PEANUTS.', 'US', ['wheat']],
    ['CONTAINS: WHEAT; BAKERY THAT ALSO USES PEANUTS', 'US', ['wheat']],
    ['CONTAINS: WHEAT. DUE TO SHARED LINES WITH PEANUTS, MAY CONTAIN TRACES OF THEM', 'US', ['wheat']],
    ['CONTAINS: MILK, PEANUT FREE', 'US', ['milk']],
    ['CONTAINS: MILK. PEANUT AND TREE NUT-FREE.', 'US', ['milk']],
    ['CONTAINS: MILK. NO PEANUTS.', 'US', ['milk']],
    ['CONTAINS NO PEANUTS', 'US', []],
    ['CONTAINS MILK. FREE FROM PEANUTS, SOY', 'US', ['milk']],
    ['CONTAINS: FREE RANGE EGGS, MILK', 'US', ['egg', 'milk']],
    ['CONTAINS: MILK. PEUT CONTENIR: PEANUT', 'CA', ['milk']],
  ] as const)('%j (%s) -> %j', (line, market, expected) => {
    expect(parseContainsLine(line, market)).toEqual(expected);
  });

  it('allergensNamed still reads a precautionary line', () => {
    expect(allergensNamed('MAY CONTAIN PEANUTS AND SESAME', 'US')).toEqual(['peanut', 'sesame']);
  });

  it('refuses a fix that names the new allergen only as "may contain" or "free from"', () => {
    for (const proposedContains of ['Contains: milk. May contain peanuts.', 'Contains: milk, peanut free', 'Contains: milk. No peanuts.'])
      expect(checkProposedLabelFix({ recipeAllergens: ['milk', 'peanut'], proposedContains, proposedPrecautionary: null }, 'US').ok, proposedContains).toBe(false);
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

describe('splitLabel: "may contain" joined to the list by a comma', () => {
  it('splits a closing may-contain sentence that follows a comma', () => {
    expect(splitLabel('Ingredients: wheat flour, sugar, salt, may contain peanuts and egg.')).toEqual({
      ingredients: 'wheat flour, sugar, salt',
      containsLine: null,
      precautionary: 'may contain peanuts and egg',
    });
  });

  it('reads the held-out shape: other nuts, cereals containing gluten, other milk products', () => {
    const r = splitLabel('Ingredients: hazelnuts, whole milk powder, soya lecithin, may contain peanuts, other nuts, cereals containing gluten, other milk products and egg.');
    expect(r.ingredients).toBe('hazelnuts, whole milk powder, soya lecithin');
    expect(r.precautionary).toBe('may contain peanuts, other nuts, cereals containing gluten, other milk products and egg');
    expect(analyze(r.ingredients).allergens.sort()).toEqual(['milk', 'soy', 'tree_nut']);
  });

  it('keeps a Contains statement that follows the comma-joined sentence', () => {
    expect(splitLabel('INGREDIENTS: WHEAT FLOUR, SALT, MAY CONTAIN PEANUTS. CONTAINS: WHEAT.')).toEqual({
      ingredients: 'WHEAT FLOUR, SALT',
      containsLine: 'CONTAINS: WHEAT',
      precautionary: 'MAY CONTAIN PEANUTS',
    });
  });

  it('splits a facility sentence that follows a comma', () => {
    expect(splitLabel('INGREDIENTS: OATS, HONEY, MADE IN A FACILITY THAT ALSO PROCESSES PEANUTS.').precautionary).toBe('MADE IN A FACILITY THAT ALSO PROCESSES PEANUTS');
  });

  it.each([
    ['an and/or list', 'INGREDIENTS: SALT, VEGETABLE OIL, MAY CONTAIN ONE OR MORE OF THE FOLLOWING: SOYBEAN OIL, CANOLA OIL.'],
    ['an and/or list joined by and/or', 'INGREDIENTS: SALT, MAY CONTAIN CANOLA AND/OR SOYBEAN OIL.'],
    ['ingredient names after may contain', 'INGREDIENTS: SUGAR, MAY CONTAIN MILK, WHEAT FLOUR, EGGS.'],
    ['a may contain inside brackets', 'INGREDIENTS: CHOCOLATE (SUGAR, COCOA, MAY CONTAIN MILK), SALT.'],
    ['a may contain inside brackets at the end', 'INGREDIENTS: SALT, CHOCOLATE (SUGAR, MAY CONTAIN MILK).'],
    ['a may contain that is not the closing statement', 'INGREDIENTS: SUGAR, MAY CONTAIN SULPHITES, RAISINS, WALNUTS.'],
  ])('does not swallow real declarations: %s', (_why, text) => {
    const r = splitLabel(text);
    expect(r.precautionary).toBeNull();
    expect(r.ingredients).toBe(text.replace(/^INGREDIENTS:\s*/, '').replace(/\.$/, ''));
  });

  it('still needs a sentence boundary for "traces of" and "shared equipment" wording', () => {
    expect(splitLabel('INGREDIENTS: SUGAR, TRACES OF PEANUTS.').precautionary).toBeNull();
  });
});

describe('splitLabel: "may contain" that lists possible ingredients after a full stop', () => {
  it.each([
    ['INGREDIENTS: RICE, SALT. MAY CONTAIN ONE OR MORE OF: PEANUT FLOUR, WHEAT FLOUR.', ['peanut', 'wheat']],
    ['INGREDIENTS: SUGAR, SALT. MAY CONTAIN LESS THAN 2% OF MILK POWDER.', ['milk']],
    ['INGREDIENTS: SUGAR, SALT. MAY CONTAIN ANY OF THE FOLLOWING: WHEAT FLOUR, RICE FLOUR.', ['wheat']],
  ])('%s', (text, allergens) => {
    const r = splitLabel(text);
    expect(r.precautionary).toBeNull();
    expect(r.ingredients).toBe(text.replace(/^INGREDIENTS:\s*/, '').replace(/\.$/, ''));
    expect(analyze(r.ingredients).allergens.sort()).toEqual(allergens);
  });

  it('keeps the Contains statement that follows the options', () => {
    expect(splitLabel('INGREDIENTS: SUGAR, SALT. MAY CONTAIN ONE OR MORE OF: WHEY POWDER, SOY FLOUR. CONTAINS: MILK, SOY.')).toEqual({
      ingredients: 'SUGAR, SALT. MAY CONTAIN ONE OR MORE OF: WHEY POWDER, SOY FLOUR',
      containsLine: 'CONTAINS: MILK, SOY',
      precautionary: null,
    });
  });

  it.each([
    'May contain one or more of these allergens: peanuts, milk',
    'May contain one or more of the following: peanuts, tree nuts',
    'May contain the following allergens: peanuts, milk',
    'May contain any of the following nuts: almonds, pecans',
  ])('is still cross-contact wording when it names only allergens, and declares none: %s', (sentence) => {
    expect(splitLabel(`Ingredients: sugar, salt. ${sentence}.`)).toEqual({ ingredients: 'sugar, salt', containsLine: null, precautionary: sentence });
  });

  it('reads past a closing sentence that says what the facility is free from', () => {
    expect(splitLabel('Ingredients: Wheat flour, Salt, Milk powder. Contains: Wheat, Milk. May contain: Soya, Sesame seeds. Baked in a peanut free facility.')).toEqual({
      ingredients: 'Wheat flour, Salt, Milk powder',
      containsLine: 'Contains: Wheat, Milk',
      precautionary: 'May contain: Soya, Sesame seeds',
    });
    expect(splitLabel('INGREDIENTS: OATS, SALT. MADE IN A PEANUT-FREE AND TREE NUT-FREE FACILITY.').ingredients).toBe('OATS, SALT');
    expect(splitLabel('INGREDIENTS: RICE FLOUR, SALT. PEANUT FREE. DAIRY-FREE.').ingredients).toBe('RICE FLOUR, SALT');
    expect(splitLabel('INGREDIENTS: SUGAR, MILK POWDER. PEANUT FREE CHOCOLATE (SUGAR, SOY LECITHIN).').ingredients).toContain('SOY LECITHIN');
  });

  it('does not read past one that also names an allergen that is there', () => {
    const t = 'INGREDIENTS: OATS, SALT. CONTAINS: OATS. MADE IN A PEANUT FREE FACILITY THAT USES MILK.';
    expect(splitLabel(t).ingredients).toContain('MILK');
  });

  it('keeps every closing precautionary sentence', () => {
    expect(splitLabel('Ingredients: sugar, salt. May contain peanuts. Made in a facility that also handles milk.').precautionary).toBe(
      'May contain peanuts. Made in a facility that also handles milk',
    );
  });
});

describe('emphasis in the ingredient list (EU, UK)', () => {
  it('emphasizeAllergens marks every allergen word the rules find', () => {
    expect(emphasizeAllergens('Wheat flour, sugar, butter (milk), salt', { market: 'EU' }).text).toBe('**Wheat flour**, sugar, **butter** (**milk**), salt');
  });

  it('emphasizeAllergens uses site synonyms', () => {
    const text = 'Sugar, marlo paste, salt';
    expect(emphasizeAllergens(text, { market: 'UK' }).text).toBe(text);
    expect(emphasizeAllergens(text, { market: 'UK', customSynonyms: [{ allergen: 'peanut', term: 'marlo paste' }] }).text).toBe('Sugar, **marlo paste**, salt');
  });

  it('parseEmphasis reads the markers back and ignores an unpaired one', () => {
    expect(parseEmphasis('**Wheat** flour, **milk**')).toEqual({ text: 'Wheat flour, milk', spans: [[0, 5], [13, 17]] });
    expect(parseEmphasis('sugar, **milk')).toEqual({ text: 'sugar, milk', spans: [] });
  });

  it('readEmphasis: declared only when every mention is emphasised', () => {
    const r = readEmphasis('**Milk** chocolate (sugar, whole milk powder), **peanuts**. May contain egg.', { market: 'EU' });
    expect(r.declared).toEqual(['peanut']);
    expect(r.gaps).toEqual([{ allergen: 'milk', words: ['milk powder'] }]);
    expect(r.precautionary).toBe('May contain egg');
  });
});

describe('checkProposedLabelFix with an emphasised list', () => {
  const recipe = 'INGREDIENTS: WHEAT FLOUR, SUGAR, BUTTER (CREAM), ROASTED PEANUTS.';
  const recipeAllergens = (m: 'EU' | 'UK') => analyze(recipe, { market: m }).allergens;

  it.each(['EU', 'UK'] as const)('%s accepts the proposed list with every allergen emphasised', (m) => {
    const list = emphasizeAllergens(recipe, { market: m }).text;
    expect(list).toContain('ROASTED **PEANUTS**');
    const r = checkProposedLabelFix({ recipeAllergens: recipeAllergens(m), proposedContains: null, proposedPrecautionary: null, proposedIngredients: list }, m);
    expect(r).toMatchObject({ ok: true, missing: [], precautionaryOnly: [], notEmphasised: [] });
  });

  it.each(['EU', 'UK'] as const)('%s refuses a list where an allergen is not emphasised, and names the words', (m) => {
    const list = emphasizeAllergens(recipe, { market: m }).text.replace('**PEANUTS**', 'PEANUTS');
    const r = checkProposedLabelFix({ recipeAllergens: recipeAllergens(m), proposedContains: null, proposedPrecautionary: null, proposedIngredients: list }, m);
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(['peanut']);
    expect(r.notEmphasised).toEqual([{ allergen: 'peanut', words: ['PEANUTS'] }]);
    if (!r.ok) {
      expect(r.reason).toMatch(/not emphasised/);
      expect(r.reason).toMatch(/\(PEANUTS\)/);
      expect(r.citation.url).toMatch(m === 'EU' ? /article\/21/ : /allergen-guidance/);
    }
  });

  it.each(['EU', 'UK'] as const)('%s still refuses "may contain" only, typed in the list or in the precautionary field', (m) => {
    const list = emphasizeAllergens('INGREDIENTS: WHEAT FLOUR, SUGAR, BUTTER (CREAM).', { market: m }).text;
    const inList = checkProposedLabelFix({ recipeAllergens: recipeAllergens(m), proposedContains: null, proposedPrecautionary: null, proposedIngredients: `${list} May contain peanuts.` }, m);
    expect(inList).toMatchObject({ ok: false, precautionaryOnly: ['peanut'] });
    const inField = checkProposedLabelFix({ recipeAllergens: recipeAllergens(m), proposedContains: null, proposedPrecautionary: 'May contain peanuts', proposedIngredients: list }, m);
    expect(inField).toMatchObject({ ok: false, precautionaryOnly: ['peanut'] });
    if (!inField.ok) expect(inField.reason).toMatch(/precautionary/);
  });

  it('an allergen left out of the list is reported as not in the list', () => {
    const r = checkProposedLabelFix({ recipeAllergens: ['peanut', 'milk'], proposedContains: null, proposedPrecautionary: null, proposedIngredients: 'Sugar, **butter** (**cream**)' }, 'EU');
    expect(r).toMatchObject({ ok: false, missing: ['peanut'] });
    if (!r.ok) expect(r.reason).toMatch(/not in the proposed ingredient list/);
  });

  it('a Contains line does not stand in for emphasis when a list is given', () => {
    const r = checkProposedLabelFix({ recipeAllergens: ['peanut'], proposedContains: 'Contains: Peanuts', proposedPrecautionary: null, proposedIngredients: 'Sugar, peanuts' }, 'UK');
    expect(r).toMatchObject({ ok: false, missing: ['peanut'] });
  });

  it('a site synonym makes its allergen required and lets its emphasis declare it', () => {
    const opts = { customSynonyms: [{ allergen: 'peanut' as const, term: 'marlo paste' }] };
    const text = 'Sugar, marlo paste';
    const required = analyze(text, { market: 'EU', ...opts }).allergens;
    expect(required).toEqual(['peanut']);
    expect(checkProposedLabelFix({ recipeAllergens: required, proposedContains: null, proposedPrecautionary: null, proposedIngredients: 'Sugar, **marlo paste**' }, 'EU', opts).ok).toBe(true);
    expect(checkProposedLabelFix({ recipeAllergens: required, proposedContains: null, proposedPrecautionary: null, proposedIngredients: 'Sugar, marlo paste' }, 'EU', opts).ok).toBe(false);
  });
});

describe('checkProposedLabelFix: Contains-line markets are unchanged', () => {
  it.each([
    ['US', 'Contains: Wheat, Milk, Peanuts'],
    ['CA', 'Contains: Wheat, Milk, Peanuts'],
    ['ANZ', 'Contains wheat, milk, peanut'],
  ] as const)('%s accepts the Contains line formatContainsLine proposes and refuses one without peanut', (m, _shown) => {
    const recipe = 'INGREDIENTS: WHEAT FLOUR, BUTTER (MILK), ROASTED PEANUTS.';
    const allergens = analyze(recipe, { market: m }).allergens;
    const line = formatContainsLine(allergens, m).line!;
    expect(line).toBeTruthy();
    expect(checkProposedLabelFix({ recipeAllergens: allergens, proposedContains: line, proposedPrecautionary: null }, m).ok).toBe(true);
    const without = formatContainsLine(allergens.filter((a) => a !== 'peanut'), m).line!;
    expect(checkProposedLabelFix({ recipeAllergens: allergens, proposedContains: without, proposedPrecautionary: 'May contain peanuts' }, m)).toMatchObject({ ok: false, precautionaryOnly: ['peanut'] });
  });
});

describe('checkPanel: pasted label text', () => {
  it('reads the list, the Contains line and the may-contain sentence apart', () => {
    const r = checkPanel('INGREDIENTS: WHEAT FLOUR, SUGAR, BUTTER, SALT. CONTAINS: WHEAT. MAY CONTAIN PEANUTS.', { market: 'US' });
    expect(r.analysis.allergens.sort()).toEqual(['milk', 'wheat']);
    expect(r).toMatchObject({ declared: ['wheat'], undeclared: ['milk'], mayContain: ['peanut'] });
  });

  it('does not report an allergen a peanut free sentence names', () => {
    expect(checkPanel('INGREDIENTS: WHEAT FLOUR, SUGAR. BAKED IN A PEANUT FREE FACILITY.', { market: 'US' }).analysis.allergens).toEqual(['wheat']);
  });

  it('a bare list has no Contains line, so nothing is undeclared', () => {
    const r = checkPanel('roasted peanuts (peanuts, salt)', { market: 'US' });
    expect(r).toMatchObject({ containsLine: null, undeclared: [], mayContain: [] });
    expect(r.analysis.allergens).toEqual(['peanut']);
  });

  it('possible ingredients stay in the list', () => {
    expect(checkPanel('POTATOES, VEGETABLE OIL. MAY CONTAIN ONE OR MORE OF: WHEAT FLOUR, SALT.', { market: 'US' }).analysis.allergens).toEqual(['wheat']);
  });
});
