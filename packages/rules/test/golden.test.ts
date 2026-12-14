// The TypeScript legacy engine must reproduce the frozen Python evaluation exactly.
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { keyword, LEGACY_RULES_SHA1, legacyDerived, pyRound, scoreMetrics, type ScoreMetrics } from '../src/index.js';
import { labels, readEval } from './helpers.js';

type Results = Record<string, ScoreMetrics>;

const systems = {
  keyword_baseline: (t: string) => keyword(t),
  may_contain_rules: (t: string) => legacyDerived(t),
  may_contain_rules_declare_refined_oils: (t: string) => legacyDerived(t, { declareRefinedOils: true }),
} as const;

describe('golden: score.py metrics', () => {
  const cases = (['test', 'dev'] as const).flatMap((split) =>
    (Object.keys(systems) as (keyof typeof systems)[]).map((name) => [split, name] as const),
  );
  it.each(cases)('%s / %s equals eval/results_%s.json', (split, name) => {
    const rows = labels().filter((r) => r.split === split);
    const expected = readEval<Results>(`results_${split}.json`);
    expect(scoreMetrics(rows, systems[name], keyword)).toStrictEqual(expected[name]);
  });

  it('the results files hold exactly these three systems', () => {
    for (const split of ['test', 'dev']) {
      expect(Object.keys(readEval<Results>(`results_${split}.json`)).sort()).toEqual(Object.keys(systems).sort());
    }
  });
});

describe('golden: per-label parity with eval/rules.py', () => {
  interface PyPred {
    keyword: string[];
    derived: Record<string, string>;
    derived_refined: Record<string, string>;
  }
  const sortObj = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));

  it('identical keyword sets and derived evidence on all 2,645 labels', () => {
    const py = readEval<Record<string, PyPred>>('preds_py.json');
    const all = labels();
    expect(all).toHaveLength(2645);
    expect(Object.keys(py)).toHaveLength(2645);
    const diffs: string[] = [];
    for (const r of all) {
      const ts: PyPred = {
        keyword: [...keyword(r.ingredients)].sort(),
        derived: sortObj(legacyDerived(r.ingredients, { evidence: true }) as Record<string, string>),
        derived_refined: sortObj(legacyDerived(r.ingredients, { evidence: true, declareRefinedOils: true }) as Record<string, string>),
      };
      if (!isDeepStrictEqual(ts, py[r.id])) diffs.push(r.id);
    }
    expect(diffs).toEqual([]);
  });

  it('pins the frozen rules hash', () => {
    expect(LEGACY_RULES_SHA1).toBe('2dd05ac3');
  });
});

describe('legacy engine behaviour', () => {
  it.each([
    ['WHEAT FLOUR, PEANUT BUTTER', ['peanut', 'wheat']],
    ['COCOA BUTTER, SUGAR', []],
    ['ALMOND MILK (WATER, ALMONDS)', ['tree_nut']],
    ['SOYBEAN OIL, SALT', []],
    ['CLAMS, WATER', ['shellfish']],
    ['SUNFLOWER LECITHIN', []],
    ['LECITHIN', ['soy']],
    ['VEGETABLE OIL (SOYBEAN, PEANUT), SALT', []],
  ])('legacyDerived(%j)', (text, expected) => {
    expect([...legacyDerived(text)].sort()).toEqual(expected);
  });

  it('declare refined oils flags soybean oil', () => {
    expect(legacyDerived('SOYBEAN OIL', { declareRefinedOils: true }).has('soy')).toBe(true);
  });

  it('evidence returns the first matched text per allergen', () => {
    expect(legacyDerived('WHEY, MILK', { evidence: true })).toEqual({ milk: 'WHEY' });
  });

  // Python 3 `re` word boundaries are Unicode-aware; JS `\b` is not.
  it.each([
    ['ÉMILK', false],
    ['MILKÉ', false],
    ['MILK É', true],
    ['ÜBER-MILK', true],
    ['MILK_', false],
    ['٣MILK', false],
  ])('keyword boundary on %j -> milk %s', (text, found) => {
    expect(keyword(text).has('milk')).toBe(found);
  });
});

describe('pyRound matches Python round()', () => {
  it.each([
    [0.125, 2, 0.12],
    [0.375, 2, 0.38],
    [2.675, 2, 2.67],
    [0.5, 0, 0],
    [1.5, 0, 2],
    [2.5, 0, 2],
    [-2.5, 0, -2],
    [2765 / 2956, 4, 0.9354],
    [100 * 250 / 1322, 1, 18.9],
    [100 * 305 / 1323, 1, 23.1],
    [0.98, 4, 0.98],
    [12345.6789, -2, 12300],
  ])('round(%d, %d) = %d', (x, n, want) => {
    expect(pyRound(x, n)).toBe(want);
  });
});
