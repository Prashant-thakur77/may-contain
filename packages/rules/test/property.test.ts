import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyze, diff, MARKET_IDS, parseContainsLine, parseTree, splitLabel } from '../src/index.js';
import { spansAreExact } from './helpers.js';

// Ingredient-like text: allergen words, vague names, oils and bracket/separator noise.
const word = fc.constantFrom(
  'MILK', 'WHEAT FLOUR', 'PEANUT BUTTER', 'COCOA BUTTER', 'SOYBEAN OIL', 'VEGETABLE OIL', 'NATURAL FLAVOR',
  'SPICES', 'SEASONING 44', 'OYSTER SAUCE', 'ALMONDS', 'COCONUT MILK', 'EGG', 'SESAME', 'SALT', 'WATER',
  'COLD PRESSED PEANUT OIL', 'LECITHIN', 'E220', 'PRESERVATIVE', '223', 'MUSTARD', 'BARLEY', 'crème fraîche',
  'Ölmühle', 'سمسم', '絹ごし豆腐', 'and/or', '2%', 'CONTAINS', 'MAY CONTAIN',
);
const punct = fc.constantFrom(', ', '; ', ' (', ')', ' [', ']', '{', '}', ' ', '. ', ': ', '\n', '/', '-');
const ingredientText = fc.array(fc.oneof(word, punct), { maxLength: 40 }).map((parts) => parts.join(''));
const anyText = fc.oneof(ingredientText, fc.string({ maxLength: 200 }), fc.string({ unit: 'binary', maxLength: 120 }));
const market = fc.constantFrom(...MARKET_IDS);

describe('properties', () => {
  it('the parser never throws and every node span slices to its text', () => {
    fc.assert(
      fc.property(anyText, (text) => {
        const check = (nodes: ReturnType<typeof parseTree>, depth: number): void => {
          for (const n of nodes) {
            expect(text.slice(n.span[0], n.span[1])).toBe(n.text);
            expect(n.path).toHaveLength(depth + 1);
            check(n.children, depth + 1);
          }
        };
        check(parseTree(text), 0);
      }),
      { numRuns: 400 },
    );
  });

  it('analyze never throws, and every hit, note and unknown span slices to its text', () => {
    fc.assert(
      fc.property(anyText, market, fc.boolean(), (text, m, declare) => {
        const a = analyze(text, { market: m, declareRefinedOils: declare });
        expect(spansAreExact(text, a)).toBe(true);
        expect(a.allergens).toEqual([...new Set(a.hits.map((h) => h.allergen))].sort());
        for (const h of a.hits) expect(h.market).toBe(m);
      }),
      { numRuns: 400 },
    );
  });

  it('hits only report allergens the market regulates', () => {
    fc.assert(
      fc.property(ingredientText, (text) => {
        expect(analyze(text, { market: 'US' }).allergens).not.toContain('mollusc');
        expect(analyze(text, { market: 'US' }).allergens).not.toContain('sulphite');
        expect(analyze(text, { market: 'EU' }).allergens).not.toContain('wheat');
      }),
      { numRuns: 200 },
    );
  });

  it('declaring refined oils never removes an allergen', () => {
    fc.assert(
      fc.property(ingredientText, market, (text, m) => {
        const off = new Set(analyze(text, { market: m }).allergens);
        const on = new Set(analyze(text, { market: m, declareRefinedOils: true }).allergens);
        for (const a of off) expect(on.has(a)).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  it('diff of a text with itself is empty', () => {
    fc.assert(
      fc.property(ingredientText, market, (text, m) => {
        const d = diff(text, text, { market: m });
        expect(d.added).toEqual([]);
        expect(d.removed).toEqual([]);
        expect(d.unknownAdded).toEqual([]);
      }),
      { numRuns: 150 },
    );
  });

  it('splitLabel and parseContainsLine never throw', () => {
    fc.assert(
      fc.property(anyText, market, (text, m) => {
        const s = splitLabel(text);
        expect(typeof s.ingredients).toBe('string');
        parseContainsLine(text, m);
      }),
      { numRuns: 300 },
    );
  });
});
