import { describe, expect, it } from 'vitest';
import { ALLERGENS, analyze, diff, MARKETS, parseTree, RULES_VERSION, type Market } from '../src/index.js';
import { allergensOf, spansAreExact } from './helpers.js';

describe('exceptions named in the plan', () => {
  it.each([
    ['COCOA BUTTER', 'milk'],
    ['BUCKWHEAT', 'wheat'],
    ['BUCKWHEAT FLOUR', 'wheat'],
    ['COCONUT MILK', 'milk'],
    ['COCONUT MILK', 'tree_nut'],
    ['COCONUT CREAM', 'milk'],
    ['PEANUT BUTTER', 'milk'],
    ['RICE FLOUR', 'wheat'],
    ['CORN FLOUR', 'wheat'],
    ['OAT FLOUR', 'wheat'],
    ['SOY FLOUR', 'wheat'],
    ['RYE FLOUR', 'wheat'],
    ['BARLEY FLOUR', 'wheat'],
    ['CHICKPEA FLOUR', 'wheat'],
    ['ALMOND FLOUR', 'wheat'],
    ['NUTMEG', 'tree_nut'],
    ['WATER CHESTNUTS', 'tree_nut'],
    ['BUTTERNUT SQUASH', 'milk'],
    ['BUTTERNUT SQUASH', 'tree_nut'],
    ['EGGPLANT', 'egg'],
    ['EGG PLANT', 'egg'],
    ['CREAM OF TARTAR', 'milk'],
    ['SHEA BUTTER', 'milk'],
    ['BUTTER BEANS', 'milk'],
    ['RICE NOODLES', 'wheat'],
    ['OYSTER MUSHROOMS', 'mollusc'],
  ] as const)('%s does not hit %s', (text, allergen) => {
    for (const market of ['US', 'EU'] as Market[]) {
      expect(allergensOf(text, market)).not.toContain(allergen);
    }
  });

  it.each([
    ['PEANUT BUTTER', 'peanut', 'peanut.derived.peanut_butter'],
    ['ALMOND MILK', 'tree_nut', 'tree_nut.name.almond'],
    ['ALMOND FLOUR', 'tree_nut', 'tree_nut.name.almond'],
    ['SOY FLOUR', 'soy', 'soy.derived.soy_flour'],
    ['SOY MILK', 'soy', 'soy.derived.soy_flour'],
    ['CASHEW BUTTER', 'tree_nut', 'tree_nut.name.cashew'],
    ['BEAN CURD', 'soy', 'soy.derived.tofu'],
  ])('%s still carries its source (%s)', (text, allergen, ruleId) => {
    const r = analyze(text);
    expect(r.allergens).toEqual([allergen]);
    expect(r.hits[0]?.rule_id).toBe(ruleId);
  });

  it('longest match wins: "peanut butter" is one peanut hit, not butter', () => {
    const r = analyze('PEANUT BUTTER');
    expect(r.hits).toHaveLength(1);
    expect(r.hits[0]?.matched_text).toBe('PEANUT BUTTER');
  });
});

describe('refined-oil policy', () => {
  it.each([
    // text, market, declareRefinedOils, expect soy, expect peanut, notes
    ['SOYBEAN OIL', 'US', false, false, false, 1],
    ['SOYBEAN OIL', 'US', true, true, false, 0],
    ['PEANUT OIL', 'US', false, false, false, 1],
    ['PEANUT OIL', 'US', true, false, true, 0],
    ['PARTIALLY HYDROGENATED SOYBEAN OIL', 'US', false, false, false, 1],
    ['SOYBEAN AND/OR CANOLA OIL', 'US', false, false, false, 1],
    ['VEGETABLE OIL (SOYBEAN, CANOLA)', 'US', false, false, false, 1],
    ['VEGETABLE OIL (CONTAINS ONE OR MORE OF THE FOLLOWING: SOYBEAN, PEANUT, CANOLA)', 'US', false, false, false, 2],
    ['SOYBEAN, CANOLA AND/OR COTTONSEED OIL', 'US', false, false, false, 1],
    ['PALM AND/OR SOYBEAN OIL', 'US', false, false, false, 1],
    ['COLD PRESSED PEANUT OIL', 'US', false, false, true, 0],
    ['COLD-PRESSED PEANUT OIL', 'US', false, false, true, 0],
    ['EXPELLER PRESSED SOYBEAN OIL', 'US', false, true, false, 0],
    ['EXPELLER-PRESSED PEANUT OIL', 'US', false, false, true, 0],
    ['EXTRUDED PEANUT OIL', 'US', false, false, true, 0],
    ['UNREFINED PEANUT OIL', 'US', false, false, true, 0],
    ['SOY LECITHIN AND SOYBEAN OIL', 'US', false, true, false, 1],
    ['PEANUTS AND PEANUT OIL', 'US', false, false, true, 1],
    ['SOYBEAN OIL', 'EU', false, false, false, 1],
    ['PEANUT OIL', 'EU', false, false, true, 0],
    ['ARACHIS OIL', 'UK', false, false, true, 0],
    ['SOYBEAN OIL', 'CA', false, true, false, 0],
    ['SOYBEAN OIL', 'ANZ', false, true, false, 0],
  ] as const)('%s (%s, declare=%s): soy %s, peanut %s, %i note(s)', (text, market, declare, soy, peanut, notes) => {
    const r = analyze(text, { market, declareRefinedOils: declare });
    expect(r.allergens.includes('soy')).toBe(soy);
    expect(r.allergens.includes('peanut')).toBe(peanut);
    expect(r.notes).toHaveLength(notes);
  });

  it('a refined-oil note carries a rule id and the FDA citation', () => {
    const [note] = analyze('SALT, SOYBEAN OIL').notes;
    expect(note).toMatchObject({ kind: 'refined_oil', allergen: 'soy', rule_id: 'soy.refined_oil', matched_text: 'SOYBEAN', path_in_tree: [1] });
    expect(note?.citation.url).toBe('https://www.fda.gov/media/117410/download');
  });

  it('cold-pressed oil explains why it is not exempt', () => {
    const [hit] = analyze('COLD PRESSED PEANUT OIL').hits;
    expect(hit?.reason).toMatch(/never exempt/);
  });

  it('declared refined oil says why it was flagged', () => {
    const [hit] = analyze('SOYBEAN OIL', { declareRefinedOils: true }).hits;
    expect(hit?.reason).toMatch(/declare refined oils/);
  });
});

describe('markets', () => {
  it.each([
    ['OYSTER SAUCE', 'US', []],
    ['OYSTER SAUCE', 'EU', ['mollusc']],
    ['OYSTER SAUCE', 'UK', ['mollusc']],
    ['OYSTER SAUCE', 'CA', ['mollusc']],
    ['OYSTER SAUCE', 'ANZ', ['mollusc']],
    ['CLAMS, MUSSELS, SCALLOPS, SQUID', 'US', []],
    ['CLAMS, MUSSELS, SCALLOPS, SQUID', 'EU', ['mollusc']],
    ['SHRIMP', 'US', ['crustacean']],
    ['SHRIMP', 'EU', ['crustacean']],
    ['SHELLFISH', 'US', ['crustacean']],
    ['SHELLFISH', 'EU', ['crustacean', 'mollusc']],
    ['COCONUT', 'US', []],
    ['COCONUT', 'EU', []],
    ['CHESTNUTS', 'US', []],
    ['SHEA NUT', 'US', []],
    ['PINE NUTS', 'US', ['tree_nut']],
    ['PINE NUTS', 'EU', []],
    ['PINE NUTS', 'CA', ['tree_nut']],
    ['PINE NUTS', 'ANZ', ['tree_nut']],
    ['HEARTNUT', 'US', ['tree_nut']],
    ['QUEENSLAND NUTS', 'EU', ['tree_nut']],
    ['SODIUM METABISULPHITE', 'US', []],
    ['SODIUM METABISULPHITE', 'EU', ['sulphite']],
    ['SODIUM METABISULFITE', 'CA', ['sulphite']],
    ['SULPHUR DIOXIDE', 'ANZ', ['sulphite']],
    ['E220', 'EU', ['sulphite']],
    ['E 223', 'UK', ['sulphite']],
    ['PRESERVATIVE (223)', 'ANZ', ['sulphite']],
    ['WATER (223)', 'ANZ', []],
    ['CELERY', 'US', []],
    ['CELERY', 'EU', ['celery']],
    ['CELERY', 'ANZ', []],
    ['MUSTARD SEED', 'US', []],
    ['MUSTARD SEED', 'EU', ['mustard']],
    ['MUSTARD SEED', 'CA', ['mustard']],
    ['MUSTARD SEED', 'ANZ', []],
    ['LUPIN FLOUR', 'EU', ['lupin']],
    ['LUPIN FLOUR', 'ANZ', ['lupin']],
    ['LUPIN FLOUR', 'US', []],
    ['WHEAT FLOUR', 'US', ['wheat']],
    ['WHEAT FLOUR', 'EU', ['gluten']],
    ['WHEAT FLOUR', 'CA', ['gluten', 'wheat']],
    ['WHEAT FLOUR', 'ANZ', ['gluten', 'wheat']],
    ['BARLEY MALT EXTRACT', 'US', []],
    ['BARLEY MALT EXTRACT', 'EU', ['gluten']],
    ['ROLLED OATS', 'US', []],
    ['ROLLED OATS', 'UK', ['gluten']],
    ['RYE FLOUR', 'EU', ['gluten']],
    ['GLUTEN-FREE OAT FLOUR', 'EU', ['gluten']],
    ['WHEAT GLUCOSE SYRUP', 'EU', []],
    ['LACTITOL', 'EU', []],
  ] as const)('%s in %s -> %j', (text, market, expected) => {
    expect(allergensOf(text, market)).toEqual([...expected].sort());
  });

  it('sulphite hits state the threshold', () => {
    const [hit] = analyze('SODIUM METABISULPHITE', { market: 'EU' }).hits;
    expect(hit?.reason).toMatch(/10 mg\/kg/);
  });

  it('coconut is cited as removed from the US tree nut list', () => {
    expect(ALLERGENS.tree_nut.sources.map((s) => s.url)).toContain(
      'https://www.fda.gov/food/food-allergensgluten-free-guidance-documents-regulatory-information/frequently-asked-questions-food-allergen-labeling-guidance-industry',
    );
  });

  it('molluscs explain why they are not a US allergen', () => {
    expect(ALLERGENS.mollusc.markets).not.toContain('US');
    expect(ALLERGENS.mollusc.notIn.US?.why).toMatch(/B\.9/);
  });

  it.each(['US', 'EU', 'UK', 'CA', 'ANZ'] as const)('MARKETS.%s lists its allergens with a law citation', (m) => {
    const info = MARKETS[m];
    expect(info.id).toBe(m);
    expect(info.law.url).toMatch(/^https:\/\//);
    for (const a of info.allergens) expect(ALLERGENS[a].markets).toContain(m);
  });

  it('market sizes: US 9, EU 14, UK 14', () => {
    expect(MARKETS.US.allergens).toHaveLength(9);
    expect(MARKETS.EU.allergens).toHaveLength(14);
    expect(MARKETS.UK.allergens).toHaveLength(14);
  });

  it('display names and icons', () => {
    expect(ALLERGENS.crustacean.names.US).toBe('Crustacean shellfish');
    expect(ALLERGENS.tree_nut.names.US).toBe('Tree nuts');
    expect(ALLERGENS.milk.icon).toBe('milk');
    expect(ALLERGENS.gluten.icon).toBe('grain');
    expect(ALLERGENS.mollusc.icon).toBe('shell');
  });

  it('defaults to the US market', () => {
    expect(analyze('CLAMS').market).toBe('US');
  });

  it('RULES_VERSION is a short hash', () => {
    expect(RULES_VERSION).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('hits carry evidence', () => {
  const text = 'SUGAR, CHOCOLATE (COCOA, MILK FAT, SOY LECITHIN), PASTA [DURUM SEMOLINA, EGG WHITES]';
  const r = analyze(text);

  it('every hit has rule id, span, path and citation', () => {
    for (const h of r.hits) {
      expect(h.market).toBe('US');
      expect(h.rule_id).toMatch(/^[a-z_]+\.(name|derived)\.[a-z_]+$/);
      expect(text.slice(...h.span)).toBe(h.matched_text);
      expect(h.citation.label.length).toBeGreaterThan(0);
      expect(h.citation.url).toMatch(/^https:\/\//);
    }
    expect(spansAreExact(text, r)).toBe(true);
  });

  it('paths point into the tree', () => {
    const milk = r.hits.find((h) => h.allergen === 'milk');
    expect(milk?.path_in_tree).toEqual([1, 1]);
    const egg = r.hits.find((h) => h.allergen === 'egg');
    expect(egg?.path_in_tree).toEqual([2, 1]);
  });

  it('allergens are sorted and unique', () => {
    expect(r.allergens).toEqual(['egg', 'milk', 'soy', 'wheat']);
  });

  it('compound names defer to their breakdown', () => {
    expect(allergensOf('PASTA (RICE, WATER)')).toEqual([]);
    expect(allergensOf('PASTA')).toEqual(['wheat']);
    expect(allergensOf('WORCESTERSHIRE SAUCE (VINEGAR, MOLASSES, ANCHOVIES)')).toEqual(['fish']);
    expect(allergensOf('WORCESTERSHIRE SAUCE (VINEGAR, MOLASSES, TAMARIND)')).toEqual([]);
    expect(allergensOf('MAYONNAISE')).toEqual(['egg']);
  });
});

describe('ingredient tree', () => {
  it('splits at depth 0 and nests children', () => {
    const t = parseTree('A, B (C, D [E, F {G, H}]), I');
    expect(t.map((n) => n.text)).toEqual(['A', 'B (C, D [E, F {G, H}])', 'I']);
    const b = t[1]!;
    expect(b.children.map((n) => n.text)).toEqual(['C', 'D [E, F {G, H}]']);
    const d = b.children[1]!;
    expect(d.path).toEqual([1, 1]);
    expect(d.children.map((n) => n.text)).toEqual(['E', 'F {G, H}']);
    const f = d.children[1]!;
    expect(f.children.map((n) => n.text)).toEqual(['G', 'H']);
    expect(f.children[1]!.path).toEqual([1, 1, 1, 1]);
  });

  it('splits on semicolons too', () => {
    expect(parseTree('A; B, C').map((n) => n.text)).toEqual(['A', 'B', 'C']);
  });

  it('unifies bracket kinds: any close bracket closes the latest open', () => {
    const t = parseTree('A (B, C], D');
    expect(t.map((n) => n.text)).toEqual(['A (B, C]', 'D']);
  });

  it.each(['A (B, C', 'A ((B', 'A ) B, C', ')))', '(((', 'A, (B, [C, {D', '', ' , , ', 'A (B)) C, D'])('survives unbalanced input %j', (text) => {
    const t = parseTree(text);
    const check = (nodes: typeof t): void => {
      for (const n of nodes) {
        expect(text.slice(n.span[0], n.span[1])).toBe(n.text);
        expect(n.text.length).toBeGreaterThan(0);
        check(n.children);
      }
    };
    check(t);
  });

  it('spans index the original text, trimming spaces and trailing stops', () => {
    const text = '  WATER ,  SUGAR (CANE).';
    const t = parseTree(text);
    expect(t.map((n) => n.text)).toEqual(['WATER', 'SUGAR (CANE)']);
    expect(text.slice(...t[1]!.span)).toBe('SUGAR (CANE)');
    expect(text.slice(...t[1]!.children[0]!.span)).toBe('CANE');
  });

  it('multi-word terms never match across a bracket', () => {
    expect(analyze('PEANUT (BUTTER)').hits.map((h) => h.matched_text)).toEqual(['PEANUT', 'BUTTER']);
  });
});

describe('unknowns', () => {
  it.each([
    ['NATURAL FLAVOR', 'unknown.natural_flavor'],
    ['NATURAL FLAVOURS', 'unknown.natural_flavor'],
    ['NATURAL AND ARTIFICIAL FLAVORS', 'unknown.natural_flavor'],
    ['NATURAL SMOKE FLAVOR', 'unknown.natural_flavor'],
    ['FLAVORING', 'unknown.flavoring'],
    ['FLAVOURINGS', 'unknown.flavoring'],
    ['SPICES', 'unknown.spices'],
    ['SPICE BLEND', 'unknown.spices'],
    ['SEASONING', 'unknown.seasoning'],
    ['SEASONINGS', 'unknown.seasoning'],
    ['SEASONING 44', 'unknown.compound_code'],
    ['FLAVOUR NO. 1234', 'unknown.compound_code'],
    ['VEGETABLE OIL', 'unknown.vegetable_oil'],
    ['VEGETABLE SHORTENING', 'unknown.vegetable_oil'],
    ['LECITHIN', 'unknown.lecithin'],
    ['MODIFIED FOOD STARCH', 'unknown.starch'],
    ['STARCH', 'unknown.starch'],
    ['HYDROLYZED VEGETABLE PROTEIN', 'unknown.hydrolysed_protein'],
    ['HYDROLYSED PROTEIN', 'unknown.hydrolysed_protein'],
  ])('%s is unknown (%s)', (text, ruleId) => {
    const r = analyze(`SALT, ${text}`);
    expect(r.unknowns).toHaveLength(1);
    expect(r.unknowns[0]).toMatchObject({ allergen: '?', term: text, reason: 'needs sub-ingredients', rule_id: ruleId, path_in_tree: [1] });
    expect(r.unknowns[0]?.citation.url).toMatch(/^https:\/\//);
  });

  it.each([
    'SEASONING BLEND (SALT, WHEY)',
    'NATURAL FLAVOR (MILK)',
    'SPICES (PAPRIKA, TURMERIC)',
    'VEGETABLE OIL (SOYBEAN, CANOLA)',
    'VEGETABLE OIL (PALM)',
    'CANOLA AND VEGETABLE OIL',
    'SOY LECITHIN',
    'SUNFLOWER LECITHIN',
    'LECITHIN (SOY)',
    'EGG LECITHIN',
    'CORN STARCH',
    'MODIFIED CORN STARCH',
    'POTATO STARCH',
    'MODIFIED TAPIOCA STARCH',
    'HYDROLYZED SOY PROTEIN',
    'HYDROLYZED WHEAT PROTEIN',
    'HYDROLYZED CORN PROTEIN',
    'CORNSTARCH',
    'SALT 2%',
  ])('%s is resolved', (text) => {
    expect(analyze(text).unknowns).toEqual([]);
  });

  it('a vague child under a breakdown is still unknown', () => {
    const r = analyze('SEASONING (SALT, SPICES)');
    expect(r.unknowns.map((u) => u.term)).toEqual(['SPICES']);
    expect(r.unknowns[0]?.path_in_tree).toEqual([0, 1]);
  });
});

describe('custom synonyms', () => {
  const customSynonyms = [
    { allergen: 'milk' as const, term: 'Golden Blend 7' },
    { allergen: 'mollusc' as const, term: 'sea mix' },
  ];

  it('hits are tagged custom with a custom rule id', () => {
    const r = analyze('WATER, GOLDEN BLEND 7', { customSynonyms });
    const hit = r.hits.find((h) => h.custom);
    expect(hit).toMatchObject({ allergen: 'milk', custom: true, rule_id: 'custom.milk.golden_blend_7', matched_text: 'GOLDEN BLEND 7' });
    expect(hit?.citation.url).toMatch(/^https:\/\//);
  });

  it('a synonym for an allergen the market does not regulate is ignored', () => {
    expect(analyze('SEA MIX', { customSynonyms, market: 'US' }).allergens).toEqual([]);
    expect(analyze('SEA MIX', { customSynonyms, market: 'EU' }).allergens).toEqual(['mollusc']);
  });

  it('without the option the term is not an allergen', () => {
    expect(analyze('GOLDEN BLEND 7').allergens).toEqual([]);
  });

  it('table hits are never tagged custom', () => {
    expect(analyze('MILK', { customSynonyms }).hits.every((h) => h.custom === undefined)).toBe(true);
  });
});

describe('diff', () => {
  it('reports an added allergen with its evidence', () => {
    const d = diff('SUGAR, SALT, SPICES (PAPRIKA)', 'SUGAR, SALT, SEASONING BLEND (WHEY, PAPRIKA)');
    expect(d.added.map((x) => x.allergen)).toEqual(['milk']);
    expect(d.added[0]?.hits[0]?.matched_text).toBe('WHEY');
    expect(d.removed).toEqual([]);
    expect(d.unchanged).toEqual([]);
  });

  it('reports removed and unchanged allergens', () => {
    const d = diff('WHEAT FLOUR, EGGS, MILK', 'WHEAT FLOUR, MILK');
    expect(d.removed.map((x) => x.allergen)).toEqual(['egg']);
    expect(d.unchanged).toEqual(['milk', 'wheat']);
  });

  it('reports new unknowns only, by normalised term', () => {
    const d = diff('SALT, NATURAL FLAVOUR', 'SALT, NATURAL FLAVORS, LECITHIN');
    expect(d.unknownAdded.map((u) => u.term)).toEqual(['LECITHIN']);
  });

  it('is market aware: a mollusc swap matters in the EU only', () => {
    expect(diff('WATER', 'OYSTER SAUCE', { market: 'US' }).added).toEqual([]);
    expect(diff('WATER', 'OYSTER SAUCE', { market: 'EU' }).added.map((x) => x.allergen)).toEqual(['mollusc']);
  });

  it('keeps both analyses', () => {
    const d = diff('A', 'B');
    expect(d.before.tree[0]?.text).toBe('A');
    expect(d.after.tree[0]?.text).toBe('B');
  });

  it('the refined-oil policy follows the option', () => {
    expect(diff('SALT', 'SALT, SOYBEAN OIL').added).toEqual([]);
    expect(diff('SALT', 'SALT, SOYBEAN OIL', { declareRefinedOils: true }).added.map((x) => x.allergen)).toEqual(['soy']);
  });
});
