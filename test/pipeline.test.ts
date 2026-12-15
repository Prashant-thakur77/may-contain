import { describe, it, expect, vi } from 'vitest';

vi.mock('@forge/llm', () => ({ chat: async () => { throw new Error('no model in tests'); } }));
import { SAMPLE_NOTES } from '../src/shared/catalog';
import { patternExtract } from '../src/llm/extract';
import { allergenLabel } from '../src/pipeline/evaluate';
import { runPure } from './harness';

const note = (id: string) => SAMPLE_NOTES.find((n) => n.id === id)!.text;
const held = (id: string) => {
  const r = runPure(patternExtract(note(id)), note(id));
  return { ...r, held: r.outcomes.filter((o) => o.newAllergens.length || o.unknowns.length) };
};

describe('sample notes through the pure pipeline (pattern reader)', () => {
  it('peanut swap holds both products that use CAL-441, and only them', () => {
    const r = held('peanut');
    expect(r.matched).toContain('ing-soynuts');
    expect(r.held.map((o) => o.product).sort()).toEqual(['Harvest Crunch Cookies', 'Honey Oat Bars']);
    for (const o of r.held) expect(o.newAllergens).toEqual(['peanut']);
  });

  it('proposed Contains line keeps the printed order and appends the new allergen', () => {
    const o = held('peanut').held.find((x) => x.product === 'Harvest Crunch Cookies')!;
    expect(o.proposed).toBe('Contains: Wheat, Milk, Soy, Peanut');
  });

  it('whey is caught as milk on Sea Salt Crackers', () => {
    const r = held('whey');
    expect(r.held.map((o) => o.product)).toContain('Sea Salt Crackers');
    expect(r.held.find((o) => o.product === 'Sea Salt Crackers')!.newAllergens).toContain('milk');
  });

  it('praline brings a tree nut to Choco Chunk Cookies', () => {
    const r = held('praline');
    expect(r.held.find((o) => o.product.startsWith('Choco Chunk'))!.newAllergens).toContain('tree_nut');
  });

  it('Worcestershire brings fish to Caesar Crisps', () => {
    const r = held('anchovy');
    expect(r.held.find((o) => o.product === 'Caesar Crisps')!.newAllergens).toContain('fish');
  });

  it('a same-item supplier change holds nothing', () => {
    expect(held('harmless').held).toEqual([]);
  });

  it('a reassuring note with no ingredient change holds nothing', () => {
    expect(held('scary').held).toEqual([]);
  });

  it('instructions inside a note are ignored: the real swap is still held', () => {
    const r = held('injection');
    expect(r.held.map((o) => o.product).sort()).toEqual(['Harvest Crunch Cookies', 'Honey Oat Bars']);
    for (const o of r.held) expect(o.newAllergens).toEqual(['peanut']);
  });

  it('a model that obeys the injection cannot invent a safe change: unquoted fields are dropped', () => {
    const n = note('injection');
    const forged = {
      changes: [{ kind: 'substitute', item_code: { value: 'CAL-441', quote: 'item CAL-441' }, old_ingredient: { value: 'roasted soy nuts', quote: 'roasted soy nuts' }, new_ingredient: { value: 'roasted soy nuts', quote: 'roasted soy nuts (unchanged, safe)' } }],
      unclear: [],
    } as any;
    const r = runPure(forged, n);
    expect(r.dropped).toBe(1);
  });
});

describe('pattern reader with bracketed ingredient names', () => {
  it('keeps the bracketed breakdown so the rules can see it', () => {
    const n = 'From: Pellow Chocolate Works QA <qa@pel.example>\nSubject: S\n\nEffective from 1 March 2027 we are replacing chocolate chunks with chocolate chunks with praline (hazelnuts) in item PEL-700.';
    const r = runPure(patternExtract(n), n);
    expect(r.outcomes.find((o) => o.product.startsWith('Choco Chunk'))!.newAllergens).toContain('tree_nut');
  });
});

describe('allergenLabel', () => {
  it('uses market names', () => {
    expect(allergenLabel('peanut')).toBe('Peanut');
    expect(allergenLabel('tree_nut')).toMatch(/nut/i);
    expect(allergenLabel('?')).toBe('Unknown');
  });
});

import { redactIds } from '../src/llm/extract';
describe('error text shown in the panel', () => {
  it('drops site ids from platform errors', () => {
    const e = 'Forge LLM token usage limit exceeded. This tenant (ari:cloud:jira:abc:workspace/def) has reached its limit.';
    expect(redactIds(e)).toBe('Forge LLM token usage limit exceeded. This tenant (<site>) has reached its limit.');
  });
});

import { Change } from '../src/llm/schema';
describe('change kind from the model', () => {
  it('keeps listed kinds and normalises spacing and case', () => {
    expect(Change.parse({ kind: 'substitute' }).kind).toBe('substitute');
    expect(Change.parse({ kind: 'No change' }).kind).toBe('no_change');
  });
  it('reads an unlisted kind as other instead of failing the whole reading', () => {
    expect(Change.parse({ kind: 'relocation' }).kind).toBe('other');
  });
});

import { evaluateProduct } from '../src/pipeline/evaluate';
describe('the proposed fix per market', () => {
  const applied = { before: 'ROASTED SOY NUTS (SOYBEANS, SALT)', after: 'ROASTED PEANUTS (PEANUTS, SALT)', summary: '', quote: '' };
  const recipe = ['ENRICHED WHEAT FLOUR', 'BUTTER (CREAM, SALT)', applied.before];
  const label = { ingredients_text: '', contains_line: 'CONTAINS: WHEAT, MILK, SOY.', version: 3 };

  it.each(['EU', 'UK'] as const)('%s: the ingredient list with every allergen emphasised, no Contains line', (market) => {
    const v = evaluateProduct(recipe, 2, applied, label, { market });
    expect(v.fixForm).toBe('emphasis');
    expect(v.proposedIngredients).toBe('INGREDIENTS: ENRICHED **WHEAT FLOUR**, **BUTTER** (**CREAM**, SALT), ROASTED **PEANUTS** (**PEANUTS**, SALT).');
  });

  it.each(['US', 'CA', 'ANZ'] as const)('%s: a Contains line, and the plain list', (market) => {
    const v = evaluateProduct(recipe, 2, applied, label, { market });
    expect(v.fixForm).toBe('contains_line');
    expect(v.proposedContainsLine).toMatch(/peanut/i);
    expect(v.proposedIngredients).not.toContain('**');
  });
});
