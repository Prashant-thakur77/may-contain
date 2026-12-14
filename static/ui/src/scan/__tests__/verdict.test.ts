import { describe, expect, it } from 'vitest';
import { computeVerdict, confidenceGate, panelWordRange, readPanel } from '../verdict';
import { isKnownWord } from '../vocab';
import { NEW_RECIPE, OLD_PANEL, harvest, lookupFor, wordsFor } from './fixtures';
import { printedIngredients } from '@shared/catalog';

describe('confidence gate', () => {
  it('passes a clean, confident read of the Harvest panel', () => {
    const g = confidenceGate(OLD_PANEL, wordsFor(OLD_PANEL, 91));
    expect(g.ok).toBe(true);
    expect(g.knownRatio).toBeGreaterThanOrEqual(0.95);
  });

  it('fails when mean word confidence is under 70', () => {
    const g = confidenceGate(OLD_PANEL, wordsFor(OLD_PANEL, 65));
    expect(g.ok).toBe(false);
    expect(g.reason).toMatch(/blurry/);
  });

  it('fails when fewer than 60% of words are known ingredient words', () => {
    const junk = 'INGREDIENTS: XQRT BLORF, ZZKV TRUNP, WEXL GRAMPH, FLOUR. CONTAINS: WHEAT.';
    const g = confidenceGate(junk, wordsFor(junk, 95));
    expect(g.ok).toBe(false);
    expect(g.knownRatio).toBeLessThan(0.6);
  });

  it('fails when there is no ingredient list at all', () => {
    expect(confidenceGate('HELLO', null).ok).toBe(false);
  });

  it('only scores words from INGREDIENTS to the end of the CONTAINS line', () => {
    const text = `HARVEST CRUNCH COOKIES ${OLD_PANEL} NET WT 10 OZ`;
    const words = wordsFor(text);
    // make the header and footer junk; the panel must still pass
    words[0]!.confidence = 10;
    words[words.length - 1]!.confidence = 5;
    const [s, e] = panelWordRange(words);
    expect(words[s]!.text).toBe('INGREDIENTS:');
    expect(words[e - 1]!.text).toBe('SOY.');
    expect(confidenceGate(OLD_PANEL, words).ok).toBe(true);
  });

  it('accepts one-letter OCR slips in long words', () => {
    expect(isKnownWord('LECITHN')).toBe(true);
    expect(isKnownWord('RIBOFLAVN')).toBe(true);
    expect(isKnownWord('QZX')).toBe(false);
  });
});

describe('verdicts', () => {
  it('Match: the old recipe against the old packet', () => {
    const r = readPanel(OLD_PANEL, 'photo', wordsFor(OLD_PANEL));
    const v = computeVerdict({ lookup: lookupFor(printedIngredients(harvest)), reading: r });
    expect(v.kind).toBe('match');
    if (v.kind === 'match') {
      expect(v.declared.sort()).toEqual(['milk', 'soy', 'wheat']);
      expect(v.declaredFrom).toBe('packet');
    }
  });

  it('Not declared: PEANUT after the soy-nut to peanut change', () => {
    const r = readPanel(OLD_PANEL, 'camera', wordsFor(OLD_PANEL));
    const v = computeVerdict({ lookup: lookupFor(NEW_RECIPE), reading: r });
    expect(v.kind).toBe('missing');
    if (v.kind === 'missing') {
      expect(v.missing).toEqual(['peanut']);
      expect(v.extraDeclared).toEqual([]); // soy is still there through soy lecithin
    }
  });

  it('flags the reverse as a softer note: packet declares what the recipe no longer has', () => {
    const noSoy = NEW_RECIPE.replace(', SOY LECITHIN', '');
    const r = readPanel(OLD_PANEL, 'photo', wordsFor(OLD_PANEL));
    const v = computeVerdict({ lookup: lookupFor(noSoy), reading: r });
    expect(v.kind).toBe('missing');
    if (v.kind === 'missing') expect(v.extraDeclared).toEqual(['soy']);
  });

  it("Can't read clearly: weak OCR never yields a verdict, even when allergens would match", () => {
    const r = readPanel(OLD_PANEL, 'camera', wordsFor(OLD_PANEL, 50));
    const v = computeVerdict({ lookup: lookupFor(printedIngredients(harvest)), reading: r });
    expect(v.kind).toBe('unreadable');
  });

  it('says the CONTAINS line was not found instead of falling back when OCR was attempted', () => {
    const panel = printedIngredients(harvest);
    const r = readPanel(panel, 'photo', wordsFor(panel));
    const v = computeVerdict({ lookup: lookupFor(NEW_RECIPE), reading: r });
    expect(v.kind).toBe('no-contains');
  });

  it('falls back to the label on file only when OCR was not attempted', () => {
    const v = computeVerdict({ lookup: lookupFor(NEW_RECIPE), reading: null });
    expect(v.kind).toBe('missing');
    if (v.kind === 'missing') {
      expect(v.declaredFrom).toBe('label-on-file');
      expect(v.missing).toEqual(['peanut']);
    }
  });

  it('text only: allergens found in the printed list vs its CONTAINS line', () => {
    const text = 'INGREDIENTS: OATS, ROASTED PEANUTS, SUGAR, WHEY POWDER. CONTAINS: MILK.';
    const v = computeVerdict({ lookup: null, reading: readPanel(text, 'paste', null) });
    expect(v.kind).toBe('text-only');
    if (v.kind === 'text-only') {
      expect(v.found.sort()).toEqual(['milk', 'peanut']);
      expect(v.declared).toEqual(['milk']);
      expect(v.missing).toEqual(['peanut']);
    }
  });

  it('text only without a CONTAINS line reports what it found and no missing list', () => {
    const v = computeVerdict({ lookup: null, reading: readPanel('INGREDIENTS: WHEAT FLOUR, EGGS, SALT.', 'paste', null) });
    expect(v.kind).toBe('text-only');
    if (v.kind === 'text-only') {
      expect(v.declared).toBeNull();
      expect(v.missing).toEqual([]);
      expect(v.found.sort()).toEqual(['egg', 'wheat']);
    }
  });

  it('a "may contain" statement does not declare an allergen', () => {
    const text = `${printedIngredients(harvest)} CONTAINS: WHEAT, MILK, SOY. MAY CONTAIN PEANUTS.`;
    const v = computeVerdict({ lookup: lookupFor(NEW_RECIPE), reading: readPanel(text, 'photo', wordsFor(text)) });
    expect(v.kind).toBe('missing');
    if (v.kind === 'missing') {
      expect(v.missing).toEqual(['peanut']);
      expect(v.precautionaryOnly).toEqual(['peanut']);
    }
  });

  it('reads OCR text with swaps and line-break hyphens the same as clean text', () => {
    const noisy = OLD_PANEL.replace('LECITHIN', 'LECI-\nTH1N').replace('CONTAINS: WHEAT, MILK, SOY.', 'CONTA1NS: WHEAT, M1LK, S0Y.');
    const r = readPanel(noisy, 'photo', wordsFor(noisy));
    expect(r.containsLine).toBe('CONTAINS: WHEAT, MILK, SOY');
    const v = computeVerdict({ lookup: lookupFor(NEW_RECIPE), reading: r });
    expect(v.kind === 'missing' && v.missing).toEqual(['peanut']);
  });
});

describe('extractPanel', () => {
  it('drops the product name, storage advice, net weight and barcode digits around the panel', async () => {
    const { extractPanel } = await import('../verdict');
    const card = `HARVEST CRUNCH COOKIES INGREDIENT PANEL ${OLD_PANEL} STORE IN A COOL, DRY PLACE. NET WT 10 OZ (283G) 2*004011 "000118`;
    expect(extractPanel(card)).toBe(`INGREDIENT PANEL ${OLD_PANEL}`);
    const r = readPanel(card, 'photo', wordsFor(card));
    expect(r.containsLine).toBe('CONTAINS: WHEAT, MILK, SOY');
    expect(r.ingredients.startsWith('ENRICHED WHEAT FLOUR')).toBe(true);
  });

  it('keeps a may-contain sentence right after the CONTAINS line', async () => {
    const { extractPanel } = await import('../verdict');
    expect(extractPanel('INGREDIENTS: OATS, SUGAR. CONTAINS: WHEAT. MAY CONTAIN PEANUTS. KEEP DRY.')).toBe(
      'INGREDIENTS: OATS, SUGAR. CONTAINS: WHEAT. MAY CONTAIN PEANUTS.',
    );
  });

  it('without a CONTAINS line, the list ends at its first full stop', async () => {
    const { extractPanel } = await import('../verdict');
    expect(extractPanel('INGREDIENTS: OATS, SUGAR, SALT. BEST BEFORE END: SEE TOP.')).toBe('INGREDIENTS: OATS, SUGAR, SALT.');
  });
});
