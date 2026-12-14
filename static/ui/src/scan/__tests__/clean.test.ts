import { describe, expect, it } from 'vitest';
import { cleanOcrText, fixWordSwaps } from '../clean';

describe('cleanOcrText', () => {
  it('uppercases and collapses line breaks', () => {
    expect(cleanOcrText('Ingredients: wheat flour,\nsugar,  butter')).toBe('INGREDIENTS: WHEAT FLOUR, SUGAR, BUTTER');
  });

  it('joins words hyphenated across a line break', () => {
    expect(cleanOcrText('SOY LECI-\nTHIN, BAKING\nSODA')).toBe('SOY LECITHIN, BAKING SODA');
    expect(cleanOcrText('MONO-\n  NITRATE')).toBe('MONONITRATE');
  });

  it('keeps real hyphens that are not at a line end', () => {
    expect(cleanOcrText('HIGH-OLEIC SUNFLOWER OIL')).toBe('HIGH-OLEIC SUNFLOWER OIL');
  });

  it('fixes 0→O, 1→I and 5→S inside words', () => {
    expect(cleanOcrText('S0Y LECITH1N, 5UGAR, M1LK, R0LLED 0ATS')).toBe('SOY LECITHIN, SUGAR, MILK, ROLLED OATS');
    expect(cleanOcrText('CONTA1NS: WHEAT, M1LK, S0Y.')).toBe('CONTAINS: WHEAT, MILK, SOY.');
  });

  it('leaves numbers, units and codes alone', () => {
    expect(cleanOcrText('NET WT 10.5 OZ (298G) 2004011000118 VITAMIN B12, E330')).toBe('NET WT 10.5 OZ (298G) 2004011000118 VITAMIN B12, E330');
    expect(fixWordSwaps('50G')).toBe('50G');
    expect(fixWordSwaps('B1')).toBe('B1');
  });

  it('tidies spacing around punctuation and normalises brackets and quotes', () => {
    expect(cleanOcrText('BUTTER ( CREAM , SALT ) ,SUGAR')).toBe('BUTTER (CREAM, SALT), SUGAR');
    expect(cleanOcrText('CHEESE [MILK]')).toBe('CHEESE (MILK)');
    expect(cleanOcrText('BAKER’S YEAST')).toBe("BAKER'S YEAST");
  });

  it('turns a stray pipe into I', () => {
    expect(cleanOcrText('M|LK')).toBe('MILK');
  });
});
