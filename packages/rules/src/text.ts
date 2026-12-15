// Python's `re` treats \w as Unicode letters, digits and underscore. JS `\b` is ASCII-only,
// so word boundaries are written as lookarounds over this class (with the `u` flag).
export const WORD_CHAR = '[\\p{L}\\p{N}_]';
export const B_START = `(?<!${WORD_CHAR})`;
export const B_END = `(?!${WORD_CHAR})`;

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Lowercase, collapse whitespace and hyphens. Used to compare terms written in different ways. */
export function normaliseTerm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s\-]+/gu, ' ')
    .trim();
}

export function wordRegex(source: string, flags = 'giu'): RegExp {
  return new RegExp(`${B_START}(?:${source})${B_END}`, flags);
}

/**
 * Undo what PDFs and copy-paste do to words: ligatures and full-width letters, soft hyphens and zero-width
 * characters inside a word, and a word split over two lines ("pea-" / "nuts"). Run it on text before it is
 * stored or analysed: positions refer to the cleaned text.
 */
export function cleanText(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/(\p{L})[-‐‑][ \t]*\r?\n[ \t]*(?!(?:free|based|fat|salt|sugar|rich)\b)(?=\p{L})/giu, '$1');
}
