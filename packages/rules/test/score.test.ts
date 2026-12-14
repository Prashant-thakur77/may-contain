import { describe, expect, it } from 'vitest';
import { analyze, keyword, scoreLabels, scoreMetrics, toLegacyIds, fromLegacyIds, type ScoreMetrics } from '../src/index.js';
import { labels, readEval } from './helpers.js';

describe('scoreLabels (in-app "Re-run on this site")', () => {
  const site = [
    { ingredients: 'WHEAT FLOUR, SUGAR, WHEY', containsLine: 'CONTAINS: WHEAT, MILK' },
    { ingredients: 'SUGAR, PEANUTS', containsLine: 'Contains: Peanuts' },
    { ingredients: 'RICE, ANCHOVY PASTE', containsLine: 'CONTAINS: FISH (ANCHOVY)' },
    { ingredients: 'RICE, SALT', containsLine: 'CONTAINS: CLAMS' },
    { ingredients: 'WATER, SESAME OIL', containsLine: 'CONTAINS: SOY' },
  ];
  const s = scoreLabels(site);

  it('scores the keyword baseline and the v2 rules in score.py shape', () => {
    expect(Object.keys(s)).toEqual(['keyword_baseline', 'may_contain_rules']);
    for (const m of Object.values(s)) {
      expect(Object.keys(m)).toEqual([
        'products', 'declared', 'found', 'missed', 'recall', 'extra_flags', 'extra_per_100', 'hard_declared', 'hard_found', 'missed_by_allergen',
      ]);
    }
  });

  it('skips labels whose Contains line names no US allergen (clams)', () => {
    expect(s.may_contain_rules.products).toBe(4);
    expect(s.may_contain_rules.declared).toBe(5);
  });

  it('the rules find the hidden names the keyword list misses', () => {
    expect(s.keyword_baseline).toMatchObject({ found: 2, missed: 3, hard_declared: 3, hard_found: 0 });
    expect(s.may_contain_rules).toMatchObject({ found: 4, missed: 1, recall: 0.8, hard_found: 2, extra_flags: 1, extra_per_100: 25 });
    expect(s.may_contain_rules.missed_by_allergen).toEqual({ soy: 1 });
  });

  it('declareRefinedOils is passed through', () => {
    const r = scoreLabels([{ ingredients: 'SOYBEAN OIL', containsLine: 'CONTAINS: SOY' }], { declareRefinedOils: true });
    expect(r.may_contain_rules.found).toBe(1);
  });
});

describe('id mapping', () => {
  it('v2 -> legacy: crustacean is shellfish, molluscs and EU-only allergens are dropped', () => {
    expect([...toLegacyIds(['crustacean', 'mollusc', 'milk', 'celery', 'gluten'])].sort()).toEqual(['milk', 'shellfish']);
  });
  it('legacy -> v2', () => {
    expect([...fromLegacyIds(['shellfish', 'soy'])].sort()).toEqual(['crustacean', 'soy']);
  });
});

describe('v2 on the dev half', () => {
  it('eval/results_v2_dev.json is current', () => {
    const dev = labels().filter((r) => r.split === 'dev');
    const v2 = (declareRefinedOils: boolean) => (t: string) => toLegacyIds(analyze(t, { market: 'US', declareRefinedOils }).allergens);
    const expected = readEval<Record<string, ScoreMetrics>>('results_v2_dev.json');
    expect(scoreMetrics(dev, v2(false), keyword)).toStrictEqual(expected.may_contain_rules_v2);
    expect(scoreMetrics(dev, v2(true), keyword)).toStrictEqual(expected.may_contain_rules_v2_declare_refined_oils);
  });
});
