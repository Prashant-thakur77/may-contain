// Turn raw OCR text from a packet back panel into text the rules engine can read.

const UNIT_AFTER_NUMBER = /^\d+(?:[.,]\d+)?(?:G|KG|MG|OZ|LB|LBS|ML|L|CL|FL|KCAL|KJ|%)$/;
const SWAPS: Record<string, string> = { '0': 'O', '1': 'I', '5': 'S', '8': 'B', '|': 'I' };

/** Fix digit-for-letter swaps inside a word: S0Y → SOY, M1LK → MILK, 5UGAR → SUGAR. */
export function fixWordSwaps(word: string): string {
  if (!/\d|\|/.test(word)) return word;
  if (UNIT_AFTER_NUMBER.test(word)) return word; // 50G, 12OZ
  const letters = (word.match(/[A-Z]/g) ?? []).length;
  if (letters < 2) return word; // B12, 2004011000118
  const digits = word.match(/[\d|]/g) ?? [];
  if (!digits.every((d) => d in SWAPS)) return word; // a real code like E330 or B6
  // only swap when the digits sit inside the letters, not as a numeric prefix like "2X"
  if (digits.length >= letters) return word;
  return word.replace(/[\d|]/g, (d) => SWAPS[d] ?? d);
}

/**
 * Clean OCR output:
 * - uppercase, unify quotes/dashes, drop characters outside the label alphabet;
 * - join words hyphenated across a line break ("LECI-\nTHIN" → "LECITHIN");
 * - fix 0→O, 1→I, 5→S (and 8→B, |→I) inside words;
 * - collapse whitespace (line breaks become spaces) and tidy spaces around punctuation.
 */
export function cleanOcrText(raw: string): string {
  let t = raw.toUpperCase();
  t = t.replace(/[‘’‛`´]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―−]/g, '-');
  t = t.replace(/\r\n?/g, '\n');
  // hyphen at a line end between letters joins the word
  t = t.replace(/([A-Z])-[ \t]*\n[ \t]*([A-Z])/g, '$1$2');
  t = t.replace(/[^A-Z0-9 \n.,:;()[\]%&'"\-/|*]/g, ' ');
  t = t.replace(/[[]/g, '(').replace(/[\]]/g, ')');
  t = t.replace(/[A-Z0-9|]+/g, (w) => fixWordSwaps(w));
  t = t.replace(/\|/g, 'I');
  t = t.replace(/[ \t]*\n+[ \t]*/g, ' ');
  t = t.replace(/\s+/g, ' ');
  t = t.replace(/\s+([.,:;)])/g, '$1').replace(/\(\s+/g, '(');
  t = t.replace(/([,;:])(?=[A-Z(])/g, '$1 ');
  return t.trim();
}

/** Words (letters only, at least two) in a cleaned text. */
export function wordsOf(text: string): string[] {
  return text.toUpperCase().match(/[A-Z]{2,}/g) ?? [];
}
