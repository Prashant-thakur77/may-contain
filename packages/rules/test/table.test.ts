// Table-driven: every derived name in data/*.yaml hits its allergen, and every exception does not.
import { describe, expect, it } from 'vitest';
import { analyze, type AllergenId, type Market } from '../src/index.js';
import { TABLE } from '../src/generated/table.js';
import { ALLERGEN_IDS } from '../src/types.js';

const allergens = ALLERGEN_IDS.map((id) => TABLE.allergens[id]);

// Words the refined-oil policy turns into notes when they appear with "oil".
const isOilPhrase = (term: string) => /\boils?$/.test(term) && /\b(?:soy|soya|soybean|peanut|groundnut|arachis)\b/.test(term);

const termCases = allergens.flatMap((a) =>
  a.rules.flatMap((row) => {
    const market = (row.markets ?? a.markets)[0] as Market;
    return row.terms.map((term) => [a.id, term, row.rule_id, market] as const);
  }),
);

describe('every derived name hits', () => {
  it.each(termCases)('%s: "%s" -> %s (%s)', (allergen, term, ruleId, market) => {
    const text = term.toUpperCase();
    const result = analyze(text, { market, declareRefinedOils: isOilPhrase(term) });
    const hit = result.hits.find((h) => h.allergen === allergen && h.span[0] === 0 && h.span[1] === text.length);
    expect(hit?.rule_id).toBe(ruleId);
    expect(hit?.citation.url).toMatch(/^https:\/\//);
    expect(result.allergens).toContain(allergen);
  });
});

const exceptionCases = allergens.flatMap((a) =>
  a.exceptions.flatMap((x) => {
    const markets = (x.markets ?? a.markets).filter((m) => a.markets.includes(m));
    return x.terms.map((term) => [a.id, term, markets[0] as Market] as const);
  }),
);

describe('every exception is blanked for its allergen', () => {
  it.each(exceptionCases)('%s: "%s" (%s) does not hit', (allergen, term, market) => {
    const result = analyze(term.toUpperCase(), { market });
    expect(result.hits.filter((h) => h.allergen === allergen)).toEqual([]);
  });
});

describe('gluten includes every wheat row in the EU', () => {
  const wheatTerms = TABLE.allergens.wheat.rules.flatMap((r) => r.terms.map((t) => [t, r.rule_id] as const));
  it.each(wheatTerms)('"%s" -> gluten via %s', (term, ruleId) => {
    const result = analyze(term.toUpperCase(), { market: 'EU' });
    expect(result.allergens).toContain('gluten');
    expect(result.allergens).not.toContain('wheat');
    expect(result.hits.some((h) => h.rule_id === ruleId || h.rule_id.startsWith('gluten.'))).toBe(true);
  });
});

describe('table integrity', () => {
  it('rule ids are unique', () => {
    const ids = allergens.flatMap((a) => [...a.rules.map((r) => r.rule_id), ...a.exceptions.map((x) => x.rule_id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every row resolves to a citation in every market it applies to', () => {
    for (const a of allergens) {
      for (const r of a.rules) {
        for (const m of r.markets ?? a.markets) {
          const key = r.cite ?? a.law[m];
          expect(key && TABLE.sources[key]?.url).toMatch(/^https:\/\//);
        }
      }
    }
  });

  it('all 14 EU allergens are present for the EU, the US has 9', () => {
    const eu = ALLERGEN_IDS.filter((id) => TABLE.allergens[id].markets.includes('EU'));
    const us = ALLERGEN_IDS.filter((id) => TABLE.allergens[id].markets.includes('US'));
    expect(eu).toHaveLength(14);
    expect(us.sort()).toEqual(['crustacean', 'egg', 'fish', 'milk', 'peanut', 'sesame', 'soy', 'tree_nut', 'wheat'] satisfies AllergenId[]);
  });
});
