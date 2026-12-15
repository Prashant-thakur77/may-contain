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

// Oils whose name OCR often ends with "OH" or "OLL" instead of "OIL".
const OIL_WORDS = 'SOYBEAN|SOYA|SOY|PALM|KERNEL|CANOLA|RAPESEED|SUNFLOWER|SAFFLOWER|OLIVE|VEGETABLE|COCONUT|CORN|COTTONSEED|PEANUT|SESAME|RICE BRAN|AVOCADO|FLAXSEED|LINSEED|GRAPESEED|WALNUT|ALMOND|HAZELNUT';
const STATEMENT_VERBS = 'USES|PROCESSES|HANDLES|CONTAINS|PACKAGES|PACKS|PRODUCES|MANUFACTURES|MAKES';

/**
 * Repairs of common OCR slips in the words that steer the panel cut and the "may contain" split. Each one
 * only fires in a context where the repaired reading is the only sensible one.
 */
export function repairStatements(t: string): string {
  return (
    t
      // a heading split or misread: "I NGREDIENTS", "INGREDIENT S", "LNGREDIENTS"
      .replace(/\b[IL] ?N ?G ?R ?E ?D ?I ?E ?N ?T(?: ?(S))?\b/g, (_, s: string | undefined) => `INGREDIENT${s ?? ''}`)
      // the M of MAY lost or misread before CONTAIN: "AY CONTAIN", "NAY CONTAIN", "IVIAY CONTAIN"
      .replace(/(^|[^A-Z])(?:AY|[HNW]AY|IVIAY|IYIAY|NIAY|RNAY)(?= (?:ALSO )?CONTAIN)/g, '$1MAY')
      // words joined in the facility sentence: "INA FACILITY", "PRODUCEDIN", "THATALSO", "ALSOUSES", "MAYCONTAIN"
      .replace(/\b(IN|ON)A(?= (?:FACILITY|FACTORY|PLANT|SITE|SHARED|KITCHEN|BAKERY)\b)/g, '$1 A')
      .replace(/\b(PRODUCED|MADE|MANUFACTURED|PROCESSED|PACKED|PACKAGED)(IN|ON)\b/g, '$1 $2')
      .replace(/\bTHAT(?=ALSO|USES\b|PROCESSES\b|HANDLES\b)/g, 'THAT ')
      .replace(new RegExp(`\\bALSO(?=(?:${STATEMENT_VERBS}|CONTAIN)\\b)`, 'g'), 'ALSO ')
      .replace(/\bMAY(?=(?:ALSO ?)?CONTAINS?\b)/g, 'MAY ')
      // "OIL" read as "OH", "OLL" or "OII" after an oil name: "SOYBEAN OH;"
      .replace(new RegExp(`\\b(${OIL_WORDS}) (?:OH|OLL|OII|OIT)\\b`, 'g'), '$1 OIL')
  );
}

/**
 * Clean OCR output:
 * - uppercase, unify quotes/dashes, drop characters outside the label alphabet;
 * - join words hyphenated across a line break ("LECI-\nTHIN" → "LECITHIN");
 * - fix 0→O, 1→I, 5→S (and 8→B, |→I) inside words;
 * - collapse whitespace (line breaks become spaces) and tidy spaces around punctuation;
 * - drop a full stop that OCR added next to a comma or colon ("WATER,." → "WATER,", "SOY.:" → "SOY.");
 * - repair the statement words (see repairStatements).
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
  t = t.replace(/([,;])\s*\.(?!\d)/g, '$1').replace(/\.\s*([,;])/g, '$1').replace(/\.\s*:/g, '.');
  t = t.replace(/([,;:])(?=[A-Z(])/g, '$1 ');
  return repairStatements(t.trim());
}

/** Words (letters only, at least two) in a cleaned text. */
export function wordsOf(text: string): string[] {
  return text.toUpperCase().match(/[A-Z]{2,}/g) ?? [];
}
