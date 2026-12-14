import { describe, it, expect } from 'vitest';
import { breakdownFor, completeClaim } from '../src/pipeline/complete';
import type { ChangeClaim } from '../src/llm/schema';
import { runPure } from './harness';

const f = (s: string) => ({ value: s, quote: s });

const lemonNote = `Ostrander Spice notice. From 1 March 2027 item OST-630 lemon oil is replaced with lemon paste. The lemon paste contains sugar, lemon oil and egg white.`;
const lemonClaim: ChangeClaim = {
  supplier: f('Ostrander'),
  changes: [{ kind: 'substitute', item_code: f('OST-630'), old_ingredient: f('lemon oil'), new_ingredient: f('lemon paste') }],
  unclear: [],
};

describe('breakdown from a later sentence', () => {
  it('reads the parts listed after the ingredient name', () => {
    expect(breakdownFor('lemon paste', lemonNote).map((p) => p.value)).toEqual(['sugar', 'lemon oil', 'egg white']);
  });

  it('every part is a span of the note, so the quote check still applies', () => {
    for (const p of breakdownFor('lemon paste', lemonNote)) expect(lemonNote).toContain(p.quote);
  });

  it('leaves a breakdown the reader already gave alone', () => {
    const given: ChangeClaim = { ...lemonClaim, changes: [{ ...lemonClaim.changes[0], new_sub_ingredients: [f('sugar')] }] };
    expect(completeClaim(given, lemonNote).filled).toEqual([]);
  });

  it('finds nothing when the note gives no breakdown', () => {
    expect(breakdownFor('lemon paste', 'OST-630 lemon oil is replaced with lemon paste.')).toEqual([]);
  });

  it('holds Lemon Shortbread for egg once the breakdown is filled', () => {
    const r = runPure(lemonClaim, lemonNote);
    const o = r.outcomes.find((x) => x.product === 'Lemon Shortbread')!;
    expect(o.newAllergens).toEqual(['egg']);
  });
});

describe('compound foods and tree nut species', () => {
  it('a compound food with no breakdown is an open question, not a pass', () => {
    const note = 'From 1 March 2027 item OST-630 lemon oil is replaced with lemon glaze.';
    const claim: ChangeClaim = { changes: [{ kind: 'substitute', item_code: f('OST-630'), old_ingredient: f('lemon oil'), new_ingredient: f('lemon glaze') }], unclear: [] };
    const o = runPure(claim, note).outcomes.find((x) => x.product === 'Lemon Shortbread')!;
    expect(o.newAllergens.length + o.unknowns.length).toBeGreaterThan(0);
  });

  it('walnut replacing pecan holds Maple Pecan Bars even though tree nuts are declared', () => {
    const note = 'Calder Ingredients: from 1 March 2027 item CAL-460 pecan pieces are replaced with walnut pieces.';
    const claim: ChangeClaim = { changes: [{ kind: 'substitute', item_code: f('CAL-460'), old_ingredient: f('pecan pieces'), new_ingredient: f('walnut pieces') }], unclear: [] };
    const o = runPure(claim, note).outcomes.find((x) => x.product === 'Maple Pecan Bars')!;
    expect(o.newAllergens).toContain('tree_nut');
    expect(o.proposed.toLowerCase()).toContain('walnut');
  });

  it('the same pecan from another supplier holds nothing', () => {
    const note = 'Calder Ingredients: from 1 March 2027 item CAL-460 pecan pieces are replaced with pecan halves.';
    const claim: ChangeClaim = { changes: [{ kind: 'substitute', item_code: f('CAL-460'), old_ingredient: f('pecan pieces'), new_ingredient: f('pecan halves') }], unclear: [] };
    const o = runPure(claim, note).outcomes.find((x) => x.product === 'Maple Pecan Bars')!;
    expect(o.newAllergens).toEqual([]);
  });
});

describe('changes the reader could not fully place', () => {
  it('an "other" change that names a new ingredient is checked, not passed', () => {
    const note = 'BRN-110 WHOLE WHEAT FLOUR WILL NOW BE A BLEND WITH SOY FLOUR (15%) DUE TO MILL REPAIRS.';
    const claim: ChangeClaim = { changes: [{ kind: 'other', item_code: f('BRN-110'), old_ingredient: f('WHOLE WHEAT FLOUR'), new_ingredient: f('BLEND WITH SOY FLOUR (15%)') }], unclear: [] };
    const o = runPure(claim, note).outcomes.find((x) => x.product === 'Maple Pecan Bars')!;
    expect(o.newAllergens).toEqual(['soy']);
  });

  it('an addition with no item goes to the one item the rest of the note is about', () => {
    const note = 'Calder Ingredients QA: the hulled sesame will be roasted with peanuts, and we add peanut pieces 2% inside the hulled sesame.';
    const claim: ChangeClaim = {
      supplier: f('Calder Ingredients'),
      changes: [
        { kind: 'add', new_ingredient: f('peanut pieces') },
        { kind: 'other', item_name: f('hulled sesame') },
      ],
      unclear: [],
    };
    const r = runPure(claim, note);
    expect(r.outcomes.find((x) => x.product === 'Sesame Snaps')!.newAllergens).toContain('peanut');
  });
});
