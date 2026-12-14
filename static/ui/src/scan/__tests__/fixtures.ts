import type { GtinLookup } from '@shared/types';
import { PRODUCTS, printedIngredients } from '@shared/catalog';
import type { OcrWord } from '../verdict';

export const harvest = PRODUCTS.find((p) => p.id === 'prd-harvest')!;
export const OLD_PANEL = `${printedIngredients(harvest)} ${harvest.contains}`;
/** The recipe after Calder's change: roasted soy nuts become roasted peanuts. */
export const NEW_RECIPE = printedIngredients(harvest).replace('ROASTED SOY NUTS (SOYBEANS, SALT)', 'ROASTED PEANUTS (PEANUTS, SALT)');

export function lookupFor(recipeText: string): GtinLookup {
  return {
    product: harvest.name,
    gtin: harvest.gtin,
    line: harvest.line,
    labelVersion: harvest.labelVersion,
    printedIngredients: printedIngredients(harvest),
    printedContains: harvest.contains,
    recipeText,
    declared: ['wheat', 'milk', 'soy'],
    openChanges: recipeText.includes('PEANUT') ? [{ allergen: 'peanut', requestKey: 'SCR-1', issueKey: 'LP-1' }] : [],
  };
}

/** Fake OCR words for a text, one line per sentence, all at the given confidence. */
export function wordsFor(text: string, confidence = 92): OcrWord[] {
  let line = 0;
  let x = 0;
  return text.split(/\s+/).filter(Boolean).map((t) => {
    const w: OcrWord = { text: t, confidence, box: { x, y: line * 30, w: t.length * 10, h: 24 }, line };
    x += t.length * 10 + 8;
    if (t.endsWith('.')) {
      line += 1;
      x = 0;
    }
    return w;
  });
}
