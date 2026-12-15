// Proof check: a printer's proof against the approved label and today's recipe.
import { describe, expect, it } from 'vitest';
import { proofCheck, readProof, wordDiff } from '../src/shared/registers';
import { demoSiteData } from '../src/shared/demoSiteData';

const data = () => demoSiteData('2026-12-15');
const approved = (id: string) => data().labels.find((l) => l.productId === id)!;

describe('readProof', () => {
  it('finds the ingredient list, Contains line and precautionary line in PDF text with line breaks', () => {
    const r = readProof('Seeded Oat Bars\nNet wt 200 g\nIngredients: oat flour, sugar,\ncontains 2% or less of salt.\nContains: Milk, Sesame.\nMay contain peanuts.\nBest before: see pack');
    expect(r.ingredients).toBe('INGREDIENTS: OAT FLOUR, SUGAR, CONTAINS 2% OR LESS OF SALT.');
    expect(r.contains).toBe('CONTAINS: MILK, SESAME.');
    expect(r.pal).toBe('MAY CONTAIN PEANUTS.');
  });
});

describe('wordDiff', () => {
  it('lists the words missing and added, grouped', () => {
    expect(wordDiff('FLOUR, SUGAR, BUTTER (CREAM, SALT), EGGS', 'FLOUR, SUGAR, VEGETABLE OIL, EGGS')).toEqual({ missing: ['BUTTER CREAM SALT'], extra: ['VEGETABLE OIL'] });
  });
});

describe('proofCheck', () => {
  it('a proof that matches the approved label and recipe is green', () => {
    const l = approved('prd-harvest');
    const v = proofCheck(data(), 'prd-harvest', `${l.ingredientsText}\n${l.containsLine}\n${l.palLine}`)!;
    expect(v.checks.map((c) => c.status)).toEqual(['green', 'green', 'green']);
    expect(v.status).toBe('green');
  });

  it('a proof that drops an allergen from the Contains line is red, with the rule finding', () => {
    const l = approved('prd-harvest');
    const v = proofCheck(data(), 'prd-harvest', `${l.ingredientsText}\nCONTAINS: WHEAT, SOY.`)!;
    expect(v.status).toBe('red');
    expect(v.checks.find((c) => c.id === 'contains')!.detail).toBe('Missing from the proof: Milk.');
    expect(v.findings.some((f) => f.kind === 'missing' && f.allergen === 'milk')).toBe(true);
    expect(v.note).toMatch(/does not check the rest of the artwork/);
  });

  it('a proof with a changed ingredient list is amber and names the words', () => {
    const l = approved('prd-harvest');
    const v = proofCheck(data(), 'prd-harvest', `${l.ingredientsText.replace('ENRICHED', '')}\n${l.containsLine}`)!;
    const ing = v.checks.find((c) => c.id === 'ingredients')!;
    expect(ing.status).toBe('amber');
    expect(ing.missing).toEqual(['ENRICHED']);
  });

  it('no ingredient list on the proof is red', () => {
    expect(proofCheck(data(), 'prd-harvest', 'Harvest Crunch Cookies, 200 g')!.checks[0]!.status).toBe('red');
  });
});
