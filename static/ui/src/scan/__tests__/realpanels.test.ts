// Failure shapes seen on real packet photos (eval 8, dev set): partial reads, punctuation slips, split
// headings, joined words, lost letters, multi-product panels. Each test uses a made-up panel of that shape.
import { describe, expect, it } from 'vitest';
import { cleanOcrText, repairStatements } from '../clean';
import { enhanceForOcr } from '../frame';
import { breakBeforeMayContain, computeVerdict, endsMidList, extractPanel, panelLineGap, readPanel, secondEnglishList, type OcrWord } from '../verdict';
import { isKnownWord, splitJoined, splitJoinedWords } from '../vocab';
import { wordsFor } from './fixtures';

const photo = (text: string, confidence = 90) => readPanel(text, 'photo', wordsFor(text, confidence));
const shown = (text: string) => {
  const v = computeVerdict({ lookup: null, reading: photo(text) });
  return v.kind === 'text-only' ? [...new Set([...v.found, ...(v.declared ?? [])])].sort() : v.kind;
};

describe('partial reads get no verdict', () => {
  it('refuses a read that stops mid-list with no CONTAINS line', () => {
    const r = photo('INGREDIENTS: WATER, WHOLE GRAIN WHEAT FLOUR, SUGAR, YEAST, DRIED ONION, SALT, ROASTED GARLIC,');
    expect(r.gate.ok).toBe(false);
    expect(r.gate.reason).toBe('Only part of the panel was read.');
    expect(computeVerdict({ lookup: null, reading: r }).kind).toBe('unreadable');
  });

  it('accepts the same list when it ends, or when the CONTAINS line was read', () => {
    expect(photo('INGREDIENTS: WATER, WHEAT FLOUR, SUGAR, YEAST, SALT, ROASTED GARLIC.').gate.ok).toBe(true);
    expect(photo('INGREDIENTS: WATER, WHEAT FLOUR, SUGAR, YEAST, SALT, GARLIC, CONTAINS: WHEAT.').gate.ok).toBe(true);
    // a complete list printed without a final full stop
    expect(photo('INGREDIENTS HAZELNUTS (45%), SUGAR, COCOA (9%), SKIM MILK POWDER, EMULSIFIER: SOYA LECITHIN').gate.ok).toBe(true);
  });

  // lines of the panel, each `h` px tall, at the given tops
  const linesAt = (lines: string[], tops: number[], h = 40): OcrWord[] =>
    lines.flatMap((l, i) => l.split(' ').map((t, j) => ({ text: t, confidence: 90, box: { x: j * 120, y: tops[i]!, w: 100, h }, line: i })));

  it('refuses a read whose list lines have a gap of several lines (OCR skipped the lines between)', () => {
    const lines = ['INGREDIENTS: WATER, WHEAT FLOUR,', 'SUGAR, YEAST, ONION, SALT,', 'SESAME SEEDS, POPPY SEEDS.'];
    const text = lines.join(' ');
    const skipped = linesAt(lines, [0, 50, 260]);
    expect(panelLineGap(skipped)).toBeGreaterThan(4);
    expect(readPanel(text, 'photo', skipped).gate.reason).toBe('Only part of the panel was read.');
    const even = linesAt(lines, [0, 50, 100]);
    expect(panelLineGap(even)).toBeLessThan(1);
    expect(readPanel(text, 'photo', even).gate.ok).toBe(true);
  });

  it('a junk line above the list is not a skipped line', () => {
    const lines = ['SS I - SS', 'WHEAT FLOUR, WATER, RYE FLOUR,', 'SALT, RICE FLOUR.'];
    expect(panelLineGap(linesAt(lines, [0, 400, 450]))).toBeLessThan(1);
  });

  it('does not apply to pasted text, which a person typed', () => {
    expect(readPanel('INGREDIENTS: WATER, WHEAT FLOUR, SUGAR,', 'paste', null).gate.ok).toBe(true);
  });

  it.each([
    ['WATER, SALT,', true],
    ['WATER, SALT AND', true],
    ['WATER, SEASONING (SALT', false],
    ['WATER, SEASONING (', true],
    ['EMULSIFIER:', true],
    ['WATER, SALT.', false],
    ['WATER, SALT', false],
  ])('endsMidList(%j) = %s', (text, expected) => {
    expect(endsMidList(text)).toBe(expected);
  });
});

describe('cleaning repairs', () => {
  it('drops a full stop OCR put next to a comma or colon', () => {
    expect(cleanOcrText('RAPESEED OIL (78%), WATER,. EGG YOLK')).toBe('RAPESEED OIL (78%), WATER, EGG YOLK');
    expect(cleanOcrText('CONTAINS: SESAME, SOY.: PRODUCED IN A FACILITY')).toBe('CONTAINS: SESAME, SOY. PRODUCED IN A FACILITY');
    expect(cleanOcrText('EGG (7.9%), SALT')).toBe('EGG (7.9%), SALT');
  });

  it('joins a split INGREDIENTS heading', () => {
    expect(cleanOcrText('. A I NGREDIENTS: COCONUT MILK, WATER')).toBe('. A INGREDIENTS: COCONUT MILK, WATER');
    expect(cleanOcrText('INGREDIENT S: OATS')).toBe('INGREDIENTS: OATS');
    expect(cleanOcrText('LNGREDIENTS: OATS')).toBe('INGREDIENTS: OATS');
    expect(cleanOcrText('INGREDIENT SUGAR')).toBe('INGREDIENT SUGAR');
  });

  it('restores the M of MAY before CONTAIN', () => {
    expect(cleanOcrText('SOYA, WHEAT. AY CONTAIN: OTHER TREE NUTS, SESAME.')).toBe('SOYA, WHEAT. MAY CONTAIN: OTHER TREE NUTS, SESAME.');
    expect(cleanOcrText('SUNDAY CONTAINER')).toBe('SUNDAY CONTAINER');
  });

  it('splits words OCR joined in the facility sentence', () => {
    expect(cleanOcrText('PRODUCED INA FACILITY THAT ALSOUSES MILK AND TREE NUTS.')).toBe('PRODUCED IN A FACILITY THAT ALSO USES MILK AND TREE NUTS.');
    expect(repairStatements('MAYCONTAIN PEANUTS')).toBe('MAY CONTAIN PEANUTS');
    expect(repairStatements('MADEON SHARED EQUIPMENT')).toBe('MADE ON SHARED EQUIPMENT');
  });

  it('reads "OH" after an oil name as OIL, and nowhere else', () => {
    expect(cleanOcrText('INGREDIENTS: SOYBEAN OH; WATER, EGG YOLK')).toBe('INGREDIENTS: SOYBEAN OIL; WATER, EGG YOLK');
    expect(cleanOcrText('OH SO GOOD')).toBe('OH SO GOOD');
  });

  it('splits two known words OCR ran together', () => {
    expect(splitJoined('COCOAPOWDER')).toEqual(['COCOA', 'POWDER']);
    expect(splitJoined('SEASALT')).toEqual(['SEA', 'SALT']);
    expect(splitJoined('BUTTERMILK')).toBeNull();
    expect(splitJoinedWords('FAT-REDUCED COCOAPOWDER 3%')).toBe('FAT-REDUCED COCOA POWDER 3%');
  });
});

describe('these real-panel shapes read right end to end', () => {
  it('a soybean oil read as "OH" stays an exempt refined oil', () => {
    expect(shown('INGREDIENTS: SOYBEAN OH; WATER, EGG YOLK, VINEGAR, ANCHOVY PASTE, SALT. CONTAINS: EGGS, ANCHOVIES.')).toEqual(['egg', 'fish']);
  });

  it('a facility sentence with joined words is not read as ingredients', () => {
    expect(shown('INGREDIENTS: BROWN RICE FLOUR, SESAME SEEDS, TAMARI SOY SAUCE, SALT. CONTAINS: SESAME, SOY.: PRODUCED INA FACILITY THAT ALSOUSES MILK AND TREE NUTS.')).toEqual(['sesame', 'soy']);
  });

  it('a "may contain" with its M lost is not read as ingredients', () => {
    expect(shown('INGREDIENTS: ALMONDS, SAUCE (SOYBEANS, WHEAT, SEA SALT). AY CONTAIN: OTHER TREE NUTS, SESAME.')).toEqual(['soy', 'tree_nut', 'wheat']);
  });

  it('a "may contain" after a closing bracket with no full stop is split off', () => {
    expect(breakBeforeMayContain('VANILLA BEANS) MAY CONTAIN: PEANUTS, MILK')).toBe('VANILLA BEANS). MAY CONTAIN: PEANUTS, MILK');
    expect(breakBeforeMayContain('SALT, MAY CONTAIN NUTS')).toBe('SALT. MAY CONTAIN NUTS');
    expect(breakBeforeMayContain('VEGETABLE OIL (CANOLA MAY CONTAIN SOYBEAN)')).toBe('VEGETABLE OIL (CANOLA MAY CONTAIN SOYBEAN)');
    expect(breakBeforeMayContain('VEGETABLE OIL MAY CONTAIN ONE OR MORE OF: SOYBEAN, CANOLA')).toBe('VEGETABLE OIL MAY CONTAIN ONE OR MORE OF: SOYBEAN, CANOLA');
    expect(shown('INGREDIENTS: COCOA MASS, COCOA BUTTER, SUGAR, VANILLA BEANS) MAY CONTAIN: PEANUTS, TREE NUTS, MILK, SOY.')).toEqual([]);
  });

  it('commas read as full stops do not end the list early', () => {
    const t = 'INGREDIENTS: ROASTED PEANUTS. SUGAR. HYDROGENATED VEGETABLE OIL (RAPESEED AND SOYBEAN OIL) TO PREVENT SEPARATION. SALT. DISTRIBUTED BY EXAMPLE FOODS SALES, LLC';
    expect(extractPanel(t)).toBe('INGREDIENTS: ROASTED PEANUTS. SUGAR. HYDROGENATED VEGETABLE OIL (RAPESEED AND SOYBEAN OIL) TO PREVENT SEPARATION. SALT.');
    expect(extractPanel('INGREDIENTS: OATS, SUGAR, SALT. BEST BEFORE END: SEE TOP.')).toBe('INGREDIENTS: OATS, SUGAR, SALT.');
    expect(extractPanel('INGREDIENTS: OATS, SALT. DELICIOUS WITH FRIENDS AND FAMILY TONIGHT.')).toBe('INGREDIENTS: OATS, SALT.');
  });

  it('a full stop in a bracketed abbreviation does not end the list', () => {
    expect(extractPanel('INGREDIENTS: SOYA BASE, VITAMINS (B12, D2), YOGURT CULTURES (S. THERMOPHILUS, L. BULGARICUS). MAY CONTAIN TRACES OF NUTS. FREE FROM DAIRY.')).toBe(
      'INGREDIENTS: SOYA BASE, VITAMINS (B12, D2), YOGURT CULTURES (S. THERMOPHILUS, L. BULGARICUS). MAY CONTAIN TRACES OF NUTS.',
    );
    expect(extractPanel('INGREDIENTS: WATER, FRUCTOSE, VITAMIN C. MADE IN THAILAND.')).toBe('INGREDIENTS: WATER, FRUCTOSE, VITAMIN C.');
  });

  it('a split heading still finds the list', () => {
    expect(shown('. A I NGREDIENTS: COCONUT MILK, WATER, GUAR GUM')).toEqual([]);
  });
});

describe('several lists in one picture', () => {
  it('the panel stops at a second INGREDIENTS heading', () => {
    expect(extractPanel('INGREDIENTS: OATS, HONEY, SALT INGREDIENTS: AVOINE, MIEL, SEL')).toBe('INGREDIENTS: OATS, HONEY, SALT');
    expect(extractPanel('INGREDIENT PANEL INGREDIENTS: OATS, HONEY.')).toBe('INGREDIENT PANEL INGREDIENTS: OATS, HONEY.');
  });

  it('a second list in English (a variety pack) gets no verdict; a French list does not count', () => {
    const multi = 'INGREDIENTS: ALMONDS, PUMPKIN SEEDS, DRIED CRANBERRIES. INGREDIENTS: DRIED CRANBERRIES, SUNFLOWER SEEDS, HONEY, CASHEWS, RAISINS.';
    expect(secondEnglishList(multi)).toBe(true);
    expect(photo(multi).gate.reason).toMatch(/More than one ingredient list/);
    const bilingual = 'INGREDIENTS: ALMONDS, PUMPKIN SEEDS, HONEY. INGREDIENTS: AMANDES, GRAINES DE CITROUILLE, MIEL.';
    expect(secondEnglishList(bilingual)).toBe(false);
    expect(photo(bilingual).gate.ok).toBe(true);
  });
});

describe('vocabulary', () => {
  it('knows organic, herb, tea and British label words', () => {
    for (const w of ['ORGANIC', 'LEMONGRASS', 'FENNEL', 'BLACKBERRY', 'THYME', 'MARJORAM', 'FLAVOURINGS', 'FIBRE', 'PASTEURISED', 'CHICORY']) expect(isKnownWord(w)).toBe(true);
    expect(isKnownWord('XQRT')).toBe(false);
  });
});

describe('second-read preprocessing', () => {
  const px = (vals: number[]) => {
    const a = new Uint8ClampedArray(vals.length * 4);
    vals.forEach((v, i) => a.set([v, v, v, 255], i * 4));
    return a;
  };
  const grey = (a: Uint8ClampedArray) => Array.from({ length: a.length / 4 }, (_, i) => a[i * 4]!);

  it('stretches faded print to full contrast', () => {
    const a = px([...Array(50).fill(120), ...Array(50).fill(160)]);
    enhanceForOcr(a);
    expect(new Set(grey(a))).toEqual(new Set([0, 255]));
  });

  it('binarises with dark text on white, and turns light-on-dark print dark-on-white', () => {
    const dark = px([...Array(20).fill(30), ...Array(80).fill(220)]);
    enhanceForOcr(dark, true);
    expect(grey(dark).filter((v) => v === 0)).toHaveLength(20);
    const light = px([...Array(20).fill(230), ...Array(80).fill(40)]);
    enhanceForOcr(light, true);
    expect(grey(light).filter((v) => v === 0)).toHaveLength(20);
  });
});
