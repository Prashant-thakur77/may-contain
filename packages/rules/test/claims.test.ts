import { describe, expect, it } from 'vitest';
import { checkLabel, parseClaims } from '../src/index.js';

const kinds = (r: ReturnType<typeof checkLabel>) => r.findings.map((f) => `${f.severity}:${f.kind}${f.allergen ? ':' + f.allergen : ''}`);

describe('checkLabel', () => {
  it('is green when the Contains line declares every recipe allergen', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: WHEAT FLOUR, BUTTER (CREAM, SALT), SUGAR.', containsLine: 'CONTAINS: WHEAT, MILK.', precautionary: null });
    expect(r.status).toBe('green');
    expect(r.findings).toEqual([]);
  });

  it('is red for an allergen in the recipe that the Contains line misses, with the matched words and rule', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: WHEAT FLOUR, WHOLE EGGS, SUGAR.', containsLine: 'CONTAINS: WHEAT.', precautionary: null });
    expect(r.status).toBe('red');
    const f = r.findings.find((x) => x.kind === 'missing')!;
    expect(f.allergen).toBe('egg');
    expect(f.hits[0]!.matched_text).toBe('EGGS');
    expect(f.hits[0]!.rule_id).toMatch(/^egg\./);
    expect(f.citation.url).toMatch(/^https:/);
  });

  it('calls out an ingredient allergen covered only by "may contain" (FDA Q&A D.14)', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: WHEAT FLOUR, WHOLE EGGS.', containsLine: 'CONTAINS: WHEAT.', precautionary: 'MAY CONTAIN EGG.' });
    expect(kinds(r)).toContain('red:pal_only:egg');
    expect(kinds(r)).not.toContain('red:missing:egg');
    expect(r.findings.find((f) => f.kind === 'pal_only')!.citation.label).toMatch(/FDA/);
  });

  it('treats a Contains line that only says "may contain" as precautionary', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: PEANUTS, SALT.', containsLine: 'May contain peanuts', precautionary: null });
    expect(kinds(r)).toEqual(['red:pal_only:peanut']);
  });

  it('is amber for an allergen declared but no longer in the recipe', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: ROLLED OATS, WHEAT FLOUR, BUTTER.', containsLine: 'CONTAINS: WHEAT, MILK, SOY.', precautionary: null });
    expect(r.status).toBe('amber');
    expect(kinds(r)).toEqual(['amber:not_in_recipe:soy']);
  });

  it('is amber for a vague ingredient that needs a breakdown, never green', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: WHEAT FLOUR, NATURAL FLAVOR.', containsLine: 'CONTAINS: WHEAT.', precautionary: null });
    expect(r.status).toBe('amber');
    const f = r.findings.find((x) => x.kind === 'unknown')!;
    expect(f.term?.toUpperCase()).toBe('NATURAL FLAVOR');
    expect(f.ruleId).toBeTruthy();
  });

  it('flags a precautionary line that names no allergen, and one with no recorded reason when asked', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: SUGAR.', containsLine: null, precautionary: 'May contain allergens', checkPalReason: true, palReason: '' });
    expect(kinds(r)).toEqual(['amber:pal_blanket', 'amber:pal_no_reason']);
    const ok = checkLabel({ recipe: 'INGREDIENTS: SUGAR.', containsLine: null, precautionary: 'May contain peanuts', checkPalReason: true, palReason: 'Line 2 also runs peanut bars' });
    expect(ok.status).toBe('green');
  });

  it('flags "may contain X" for an X that is already a declared ingredient', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: WHEAT FLOUR, MILK.', containsLine: 'CONTAINS: WHEAT, MILK.', precautionary: 'MAY CONTAIN MILK.' });
    expect(kinds(r)).toEqual(['amber:pal_on_ingredient:milk']);
  });

  it('flags an X-free claim next to "may contain X", and an X-free claim with X in the recipe', () => {
    const a = checkLabel({ recipe: 'INGREDIENTS: OATS, HONEY.', containsLine: null, precautionary: 'May contain peanuts.', claims: 'Peanut-free' });
    expect(kinds(a)).toContain('red:free_from_conflict:peanut');
    const b = checkLabel({ recipe: 'INGREDIENTS: OATS, MILK.', containsLine: 'Contains: milk', precautionary: null, claims: 'Dairy free' });
    expect(kinds(b)).toContain('red:free_from_conflict:milk');
  });

  it('flags a gluten-free claim with a gluten source and asks for the 20 ppm test', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: CRISP RICE (RICE FLOUR, SUGAR, SALT, BARLEY MALT), NONFAT DRY MILK.', containsLine: 'CONTAINS: MILK.', precautionary: null, claims: 'GLUTEN-FREE' });
    expect(r.status).toBe('red');
    const f = r.findings.find((x) => x.kind === 'gluten_free_source')!;
    expect(f.term).toBe('barley malt');
    expect(f.message).toMatch(/20 ppm/);
    expect(f.citation.label).toMatch(/101\.91/);
    expect(kinds(r)).toContain('info:gluten_free_test');
  });

  it('treats oats under a gluten-free claim as amber, not red', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: ROLLED OATS, HONEY.', containsLine: null, precautionary: null, claims: 'Gluten free' });
    expect(r.status).toBe('amber');
  });

  it('does not compare a Contains line on an EU label with no Contains line', () => {
    const r = checkLabel({ recipe: 'INGREDIENTS: WHEAT FLOUR, MILK.', containsLine: null, precautionary: null }, { market: 'EU' });
    expect(kinds(r)).toEqual(['info:emphasis_market']);
    expect(r.status).toBe('green');
  });
});

describe('parseClaims', () => {
  it.each([
    ['Gluten-free', [], true],
    ['PEANUT FREE. NUT-FREE.', ['peanut', 'tree_nut'], false],
    ['Free from milk and egg', ['milk', 'egg'], false],
    ['Dairy free, soya free', ['milk', 'soy'], false],
    ['', [], false],
  ])('%s', (text, free, gluten) => {
    const c = parseClaims(text);
    expect(new Set(c.freeFrom)).toEqual(new Set(free));
    expect(c.glutenFree).toBe(gluten);
  });
});

describe('checkLabel: species and emphasis', () => {
  const check = (recipe: string, containsLine: string, market: any, more = {}) => checkLabel({ recipe, containsLine, precautionary: null, ...more }, { market });
  it('cod on the line does not declare anchovy', () => {
    const r = check('INGREDIENTS: ANCHOVY, SALT.', 'CONTAINS: FISH (COD).', 'US');
    expect(r.status).toBe('red');
    expect(r.findings[0]!.message).toBe('Fish on the Contains line names cod, but the recipe has anchovy.');
    expect(check('INGREDIENTS: ANCHOVIES.', 'CONTAINS: FISH (ANCHOVY).', 'US').status).toBe('green');
  });
  it('a UK label with nothing emphasised is not a match', () => {
    const list = 'Wheat flour, sugar, butter, mustard';
    const r = check(list, '', 'UK', { printedIngredients: list, emphasisKnown: true });
    expect(r.status).toBe('amber');
    expect(r.findings.map((f) => f.kind)).toContain('emphasis_unchecked');
    const part = check(list, '', 'UK', { printedIngredients: '**Wheat** flour, sugar, butter, mustard', emphasisKnown: true });
    expect(part.status).toBe('red');
    expect(check(list, '', 'UK', { printedIngredients: '**Wheat** flour, sugar, **butter**, **mustard**', emphasisKnown: true }).status).toBe('green');
  });
  it('an EU list that lacks an allergen of the recipe is red', () => {
    const r = check('INGREDIENTS: OATS, PEANUTS.', '', 'EU', { printedIngredients: 'OATS, SUGAR' });
    expect(r.findings.filter((f) => f.severity === 'red').map((f) => f.message)).toEqual(['Peanuts is in the recipe and not in the printed ingredient list.']);
  });
});
