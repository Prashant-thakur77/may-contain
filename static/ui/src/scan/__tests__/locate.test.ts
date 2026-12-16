// Finding the panel inside a bigger picture, and refusing a read that holds only part of the list.
import { describe, expect, it } from 'vitest';
import { findPanels, flattenPrint, isHeading } from '../locate';
import type { Gray } from '../frame';
import { extractPanel, headings, listOutsidePanel, readPanel, readsDisagree, type OcrWord } from '../verdict';
import { wordsFor } from './fixtures';

/** Words of 12 px a letter in lines of 30 px, starting at (x, y). */
let line = 0;
const block = (rows: string[], x: number, y: number, slope = 0): OcrWord[] =>
  rows.flatMap((row, i) => {
    line += 1;
    let at = x;
    return row.split(' ').map((text) => {
      const w = text.length * 12;
      const box = { x: at, y: y + i * 40 + (at - x) * slope, w, h: 30 };
      at += w + 12;
      return { text, confidence: 90, box, line };
    });
  });

describe('flattenPrint', () => {
  // a picture with a dark half and a light half, each with thin strokes of the opposite shade
  const g: Gray = { width: 120, height: 60, data: new Float32Array(120 * 60) };
  const stroke = (x: number) => x % 12 === 6;
  for (let y = 0; y < 60; y += 1) for (let x = 0; x < 120; x += 1) g.data[y * 120 + x] = x < 60 ? (stroke(x) ? 190 : 60) : stroke(x) ? 60 : 200;

  it('makes light print on dark and dark print on light both dark on white', () => {
    const out = flattenPrint(g, 6);
    const at = (x: number) => out[30 * 120 + x]!;
    for (const x of [18, 30, 90, 102]) expect(at(x)).toBeLessThan(60);
    for (const x of [24, 36, 84, 96]) expect(at(x)).toBeGreaterThan(230);
  });

  it('leaves a bare picture white', () => {
    const bare: Gray = { width: 40, height: 40, data: new Float32Array(1600).fill(128) };
    expect(Math.min(...flattenPrint(bare, 5))).toBe(255);
  });
});

describe('findPanels', () => {
  it('knows the heading through OCR slips, and nothing else', () => {
    for (const t of ['INGREDIENTS:', 'Ingredients', 'AGREDIENTS:', 'IMNGREDIEXTS']) expect(isHeading(t)).toBe(true);
    for (const t of ['NUTRITION', 'CONTAINS', 'GREEN', 'ORGANIC']) expect(isHeading(t)).toBe(false);
  });

  it('keeps the column under the heading and leaves the column beside it out', () => {
    const words = [...block(['Nutrition facts', 'Energy 230 kJ', 'Protein 10 g'], 0, 100), ...block(['INGREDIENTS: wheat flour,', 'sugar, butter (milk), salt,', 'soya lecithin.'], 500, 100)];
    const [p, ...more] = findPanels(words, 1200, 800);
    expect(more).toEqual([]);
    expect(p!.box.x).toBeGreaterThan(300);
    expect(p!.box.y + p!.box.h).toBeGreaterThan(210);
    expect(p!.lineHeight).toBe(30);
  });

  it('measures the tilt of the lines', () => {
    expect(findPanels(block(['INGREDIENTS: wheat flour, sugar,', 'butter (milk), salt, soya lecithin.'], 50, 50, 0.1), 900, 400)[0]!.tilt).toBeCloseTo(0.1, 1);
  });

  it('does not take an ingredient that ends in "ingredients" for the heading', () => {
    expect(findPanels(block(['sugar, cocoa butter, milk ingredients, salt,', 'soya lecithin.'], 50, 50), 900, 400)).toEqual([]);
  });
});

describe('a verdict needs the whole list', () => {
  const photo = (text: string) => readPanel(text, 'photo', wordsFor(text, 90));

  it('does not start the list at "MILK INGREDIENTS" or at a pointer back to the list', () => {
    expect(headings('SUGAR, MODIFIED MILK INGREDIENTS, SALT')).toEqual([]);
    expect(headings('FOR ALLERGENS, SEE INGREDIENTS IN BOLD.')).toEqual([]);
    expect(headings('MADE FROM DOMESTIC AND IMPORTED INGREDIENTS')).toEqual([]);
    expect(headings('DARK CHOCOLATE. INGREDIENTS: SUGAR')).toEqual([16]);
  });

  it('reads the list from its real heading when an ingredient repeats the word', () => {
    const r = photo('INGREDIENTS: MILK CHOCOLATE (SUGAR, COCOA BUTTER, MILK INGREDIENTS, SOY LECITHIN), ALMONDS, SALT.');
    expect(r.gate.ok).toBe(true);
    expect(r.ingredients).toBe('MILK CHOCOLATE (SUGAR, COCOA BUTTER, MILK INGREDIENTS, SOY LECITHIN), ALMONDS, SALT');
  });

  it('refuses when list items with another allergen stand before the heading', () => {
    const text = 'SUGAR, WHEAT FLOUR, SESAME SEEDS, BUTTER, SALT, WATER INGREDIENTS: COCOA, SOY LECITHIN, SUGAR, SALT.';
    expect(listOutsidePanel(text, extractPanel(text))).toBe(true);
    expect(photo(text).gate.ok).toBe(false);
  });

  it('refuses when the list goes on after the full stop that seemed to end it', () => {
    const text = 'INGREDIENTS: RICE FLOUR, WATER, SALT. AE MM SS: SUGAR, WHEAT FLOUR, SESAME SEEDS, SALT, WATER.';
    const r = photo(text);
    expect(r.gate.ok ? r.ingredients : 'refused').toMatch(/SESAME|refused/);
  });

  it('keeps a bracket that follows a speck read as a full stop', () => {
    expect(photo('INGREDIENTS: WHEAT FLOUR, SEED MIX. (15%) (SOYA BEAN, SESAME SEED), SALT.').ingredients).toContain('SESAME SEED');
  });

  it('ends the panel at the pointer back to the list, before what the bakery handles', () => {
    expect(extractPanel('INGREDIENTS: WHEAT FLOUR, SALT. AE ALLERGY ADVICE: FOR ALLERGENS, INCLUDING CEREALS CONTAINING GLUTEN, SEE INGREDIENTS IN BOLD. MADE WHERE MILK, EGG ARE USED.')).not.toMatch(/MILK|EGG/);
  });

  it('refuses a sentence that only looks like a list', () => {
    expect(photo('INGREDIENTS THIS PRODUCT IS MADE WITH MILK SUGAR SALT WATER.').gate.ok).toBe(false);
  });

  it('two reads of a panel disagree when one names an allergen the other lost', () => {
    const r = photo('INGREDIENTS: SUGAR, COCOA, SALT, WATER.');
    expect(readsDisagree('Ingredients: sugar, cocoa, peanuts, salt.', r)).toBe(true);
    expect(readsDisagree('Ingredients: sugar, cocoa, salt.', r)).toBe(false);
  });

  it('counts only the list in the confidence of a cut-out panel', () => {
    const list = wordsFor('INGREDIENTS: WHEAT FLOUR, SUGAR, BUTTER (MILK), SALT.', 90);
    const junk = wordsFor('LS1 SAA QX ZZT 0800 KLM WWV PPR', 20).map((w) => ({ ...w, line: w.line + 50 }));
    const words = [...list, ...junk];
    const text = words.map((w) => w.text).join(' ');
    expect(readPanel(text, 'photo', words).gate.ok).toBe(false);
    expect(readPanel(text, 'photo', words, true).gate.ok).toBe(true);
  });
});
