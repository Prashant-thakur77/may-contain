// Reading → verdict. Pure functions so they can be unit tested without a browser.
import { ALLERGENS, allergensNamed, analyze, parseContainsLine, splitLabel, type AllergenId, type Market } from '@may-contain/rules';
import type { GtinLookup } from '@shared/types';
import { cleanOcrText, wordsOf } from './clean';
import type { Box } from './frame';
import { isKnownWord, splitJoinedWords, vocabulary } from './vocab';

export type Source = 'camera' | 'photo' | 'paste' | 'label-on-file';

export interface OcrWord {
  text: string;
  confidence: number; // 0..100
  box: Box; // in source (captured frame) pixels
  line: number; // index of the OCR line it belongs to
}

export interface OcrResult {
  text: string;
  words: OcrWord[];
  ms: number;
  width: number;
  height: number;
}

export interface GateResult {
  ok: boolean;
  meanConfidence: number;
  knownRatio: number;
  wordCount: number;
  reason?: string;
}

export interface PacketReading {
  source: Source;
  rawText: string;
  cleaned: string;
  ingredients: string;
  containsLine: string | null;
  precautionary: string | null;
  gate: GateResult;
}

export const MIN_CONFIDENCE = 70;
export const MIN_KNOWN_RATIO = 0.6;
const MIN_PANEL_WORDS = 4;

/** Index range of OCR words that make up the panel: from "INGREDIENTS" to the end of the Contains line. */
export function panelWordRange(words: readonly OcrWord[]): [number, number] {
  const norm = words.map((w) => cleanOcrText(w.text));
  let start = norm.findIndex((w) => /INGREDIENT/.test(w));
  if (start < 0) start = 0;
  let end = words.length;
  const c = norm.findIndex((w, i) => i >= start && /^CONTAINS?:?/.test(w) && !/MAY$/.test(norm[i - 1] ?? ''));
  if (c >= 0) {
    const line = words[c]!.line;
    end = c + 1;
    while (end < words.length && words[end]!.line === line) {
      end += 1;
      if (/\.$/.test(norm[end - 1] ?? '')) break;
    }
  }
  return [start, end];
}

export const MAX_LINE_GAP = 2.5;

/**
 * The largest vertical gap between consecutive OCR lines of the panel, in median line heights. A gap of
 * several lines inside a list means OCR skipped the lines in between (a soft or dim photo).
 */
export function panelLineGap(words: readonly OcrWord[]): number {
  const [s, e] = panelWordRange(words);
  const vocab = vocabulary();
  // only lines that read as list text: a stray mark or a junk line above the list is not a skipped line
  const listLines = new Set(words.slice(s, e).filter((w) => wordsOf(cleanOcrText(w.text)).some((t) => t.length >= 3 && isKnownWord(t, vocab))).map((w) => w.line));
  const lines = new Map<number, { top: number; bottom: number }>();
  for (const w of words.slice(s, e)) {
    if (!listLines.has(w.line)) continue;
    const l = lines.get(w.line);
    if (l) {
      l.top = Math.min(l.top, w.box.y);
      l.bottom = Math.max(l.bottom, w.box.y + w.box.h);
    } else lines.set(w.line, { top: w.box.y, bottom: w.box.y + w.box.h });
  }
  const ls = [...lines.values()].sort((a, b) => a.top - b.top);
  if (ls.length < 2) return 0;
  const heights = ls.map((l) => l.bottom - l.top).sort((a, b) => a - b);
  const median = heights[Math.floor(heights.length / 2)]!;
  let gap = 0;
  for (let i = 1; i < ls.length; i += 1) gap = Math.max(gap, (ls[i]!.top - ls[i - 1]!.bottom) / Math.max(1, median));
  return gap;
}

/**
 * The confidence gate. OCR is only trusted when the panel's mean word confidence is at least 70 and
 * at least 60% of its words are known ingredient or label words.
 */
export function confidenceGate(panelText: string, words: readonly OcrWord[] | null): GateResult {
  const tokens = wordsOf(panelText);
  const vocab = vocabulary();
  const known = tokens.filter((t) => isKnownWord(t, vocab)).length;
  const knownRatio = tokens.length ? known / tokens.length : 0;
  let meanConfidence = 100;
  if (words) {
    const [s, e] = panelWordRange(words);
    const scored = words.slice(s, e).filter((w) => /[A-Za-z]{2,}/.test(w.text));
    meanConfidence = scored.length ? scored.reduce((a, w) => a + w.confidence, 0) / scored.length : 0;
  }
  const base = { meanConfidence: Math.round(meanConfidence * 10) / 10, knownRatio: Math.round(knownRatio * 100) / 100, wordCount: tokens.length };
  if (tokens.length < MIN_PANEL_WORDS) return { ok: false, ...base, reason: 'No ingredient list found in the picture.' };
  if (meanConfidence < MIN_CONFIDENCE) return { ok: false, ...base, reason: `The text is blurry (confidence ${Math.round(meanConfidence)} of 100).` };
  if (knownRatio < MIN_KNOWN_RATIO) return { ok: false, ...base, reason: `Only ${Math.round(knownRatio * 100)}% of the words look like ingredients.` };
  return { ok: true, ...base };
}

const PANEL_TAIL = /^\s*(?:(?:ALLERG(?:Y|EN)S?\s+(?:ADVICE|INFORMATION|WARNING|STATEMENT)\s*:?\s*)?MAY\s+(?:ALSO\s+)?CONTAIN|(?:THIS\s+PRODUCT\s+)?(?:(?:IS|WAS)\s+)?(?:MADE|PRODUCED|PROCESSED|MANUFACTURED|PACKED|PACKAGED)\s+(?:IN|ON)\s+(?:AN?\s+|OUR\s+|THE\s+(?:SAME\s+)?)?(?:FACILITY|FACTORY|PLANT|SITE|KITCHEN|BAKERY|SHARED|EQUIPMENT|LINES?|PREMISES)|(?:DUE\s+TO|BECAUSE\s+OF)\b[^.]{0,80}\bMAY\s+(?:ALSO\s+)?CONTAIN)/;
// what starts a sentence that is not part of the list: statements, advice, the maker's address
const NOT_LIST = /^\s*(?:CONTAINS?\b|ALLERG|MAY\s|STORE|KEEP|BEST\b|USE\s+BY|DISTRIBUTED|MANUFACTURED\s+(?:FOR|BY)|PACKED\s+(?:FOR|BY)|PRODUCED\s+(?:FOR|BY)|PRODUCT\s+OF|NUTRITION|SERVING|NET\b|WARNING|CAUTION)/;

/**
 * The read text stops in the middle of the list: it ends on a comma, an open bracket, a colon or a
 * joining word ("AND", "OF"). Used when no CONTAINS line was read, to refuse a verdict on part of a panel.
 */
export function endsMidList(panel: string): boolean {
  const t = panel.trim();
  if (!t) return false;
  return /[,;:(&/-]$/.test(t) || /\b(?:AND|OR|OF|WITH|IN|FROM|CONTAINS?|INCLUDING|LESS\s+THAN)$/.test(t);
}

/** True when the segment after a full stop reads as more list items (OCR read a comma as a full stop). */
function listGoesOn(t: string, from: number): boolean {
  const rest = t.slice(from);
  if (NOT_LIST.test(rest) || PANEL_TAIL.test(rest)) return false;
  const seg = /^[^,;.]*/.exec(rest.trimStart())?.[0] ?? '';
  const words = wordsOf(seg);
  if (!words.length) return false;
  const vocab = vocabulary();
  return words.filter((w) => isKnownWord(w, vocab)).length / words.length >= 0.75;
}

/**
 * OCR loses the line break or full stop before a "may contain" sentence ("… VANILLA BEANS) MAY CONTAIN:
 * PEANUTS"). Put the full stop back when the wording sits outside brackets and does not introduce a
 * list of options ("MAY CONTAIN ONE OR MORE OF"), so the rules can split the sentence off.
 */
export function breakBeforeMayContain(t: string): string {
  return t.replace(/([^.;:!\s])\s+(?=MAY\s+(?:ALSO\s+)?CONTAIN\b(?!\s*(?:ONE\b|ANY\b|EITHER\b|THE\s+FOLLOWING|LESS\b|\d)))/g, (m, ch: string, at: number) =>
    insideBrackets(t, at + 1) ? m : `${ch === ',' ? '' : ch}. `,
  );
}

const HEADING = /\bINGREDIENTS?\b/;

/** Positions of "INGREDIENTS" headings that start another list: after the first, with list words between. */
function laterHeadings(t: string): number[] {
  const out: number[] = [];
  const re = /\bINGREDIENTS?\b/g;
  let prev = 0;
  for (let m = re.exec(t); m; m = re.exec(t)) {
    // "INGREDIENT PANEL INGREDIENTS:" is one heading, not two lists
    if (m.index > 0 && wordsOf(t.slice(prev, m.index)).length >= 2) out.push(m.index);
    prev = m.index + m[0].length;
  }
  return out;
}

/**
 * True when the picture holds a second ingredient list in English after the panel: a variety pack or a
 * shelf of products. A second list in another language (bilingual packs) does not count.
 */
export function secondEnglishList(cleaned: string): boolean {
  const start = cleaned.search(HEADING);
  if (start < 0) return false;
  const all = cleaned.slice(start);
  const vocab = vocabulary();
  return laterHeadings(all).some((h) => {
    const seg = all.slice(h).replace(/^INGREDIENTS?\s*:?/, '').split(/\.(?=\s|$)/)[0]!.slice(0, 200);
    const words = wordsOf(seg);
    return words.length >= 3 && words.filter((w) => isKnownWord(w, vocab)).length / words.length >= MIN_KNOWN_RATIO;
  });
}

function insideBrackets(t: string, at: number): boolean {
  let depth = 0;
  for (let i = 0; i < at; i++) {
    if (t[i] === '(') depth += 1;
    else if (t[i] === ')') depth = Math.max(0, depth - 1);
  }
  return depth > 0;
}

/**
 * Cut a whole-packet reading down to the ingredient panel: from "INGREDIENTS" to the end of the
 * CONTAINS sentence, plus any "may contain" / facility sentences right after it. Product names,
 * storage advice, net weight and barcode digits around the panel are dropped. Without a CONTAINS line
 * the list ends at the first full stop after which the text no longer reads as list items.
 */
export function extractPanel(cleaned: string): string {
  const start = cleaned.search(HEADING);
  const all = start >= 0 ? cleaned.slice(start) : cleaned;
  // a second heading starts another list (another language, or another product): the panel stops there
  const next = laterHeadings(all)[0] ?? all.length;
  const t = all.slice(0, next);
  const sentenceEnd = (from: number): number => {
    const re = /\.(?=\s|$)/g;
    re.lastIndex = from;
    for (let m = re.exec(t); m; m = re.exec(t)) {
      // "(S. THERMOPHILUS, L. BULGARICUS)": a full stop inside brackets that close before the next one
      // is an abbreviation, not the end of the list
      if (insideBrackets(t, m.index) && /^[^()]{0,60}\)/.test(t.slice(m.index + 1))) continue;
      return m.index + 1;
    }
    return t.length;
  };
  let end = -1;
  const cg = /\bCONTAINS?\b\s*:?/g;
  for (let m = cg.exec(t); m; m = cg.exec(t)) {
    if (/\bMAY\s+(?:ALSO\s+)?$/.test(t.slice(Math.max(0, m.index - 10), m.index))) continue;
    const e = sentenceEnd(m.index + m[0].length);
    if (parseContainsLine(t.slice(m.index + m[0].length, e)).length === 0) continue;
    end = e;
    break;
  }
  if (end < 0) {
    // no CONTAINS line: the list ends at a full stop that is not a comma misread as one
    end = sentenceEnd(0);
    while (end < t.length && listGoesOn(t, end)) end = sentenceEnd(end + 1);
  }
  // keep precautionary and facility sentences that follow
  while (end < t.length && PANEL_TAIL.test(t.slice(end))) end = sentenceEnd(end + 1);
  return t.slice(0, end).trim();
}

/**
 * Clean, split and gate a piece of panel text. Pasted text is typed by a person, so only the length check
 * applies. A camera or photo read with no CONTAINS line whose list stops mid-way gets no verdict: only part
 * of the panel was read, and the allergens in the rest are unknown.
 */
export function readPanel(rawText: string, source: Source, words: readonly OcrWord[] | null): PacketReading {
  const cleaned = breakBeforeMayContain(splitJoinedWords(cleanOcrText(rawText)));
  const panel = extractPanel(cleaned);
  const split = splitLabel(panel);
  const panelText = `${split.ingredients} ${split.containsLine ?? ''}`;
  let gate = confidenceGate(panelText, words);
  if (source === 'paste') {
    const n = wordsOf(panelText).length;
    gate = n >= 1 ? { ok: true, meanConfidence: 100, knownRatio: gate.knownRatio, wordCount: n } : { ...gate, ok: false, reason: 'Paste the ingredient list.' };
  } else if (gate.ok && !split.containsLine && (endsMidList(panel) || (words && panelLineGap(words) > MAX_LINE_GAP))) {
    gate = { ...gate, ok: false, reason: 'Only part of the panel was read.' };
  } else if (gate.ok && secondEnglishList(cleaned)) {
    gate = { ...gate, ok: false, reason: 'More than one ingredient list in the picture. Photograph one panel.' };
  }
  return { source, rawText, cleaned, ingredients: split.ingredients, containsLine: split.containsLine, precautionary: split.precautionary, gate };
}

export interface UnknownNote {
  term: string;
  reason: string;
}

export type Verdict =
  | { kind: 'unreadable'; reason: string; gate: GateResult }
  | {
      kind: 'match' | 'missing';
      product: string;
      missing: AllergenId[];
      recipeAllergens: AllergenId[];
      declared: AllergenId[];
      extraDeclared: AllergenId[];
      precautionaryOnly: AllergenId[];
      unknowns: UnknownNote[];
      declaredFrom: 'packet' | 'label-on-file';
    }
  | { kind: 'no-contains'; product: string; recipeAllergens: AllergenId[]; unknowns: UnknownNote[] }
  | {
      kind: 'text-only';
      found: AllergenId[];
      declared: AllergenId[] | null;
      missing: AllergenId[];
      extraDeclared: AllergenId[];
      precautionaryOnly: AllergenId[];
      unknowns: UnknownNote[];
    };

export interface VerdictInput {
  lookup: GtinLookup | null;
  /** null when OCR was not attempted (the user checked against the label on file). */
  reading: PacketReading | null;
  market?: Market;
}

const uniq = <T,>(xs: T[]): T[] => [...new Set(xs)];

function unknownNotes(text: string, market: Market): UnknownNote[] {
  return analyze(text, { market }).unknowns.map((u) => ({ term: u.term, reason: u.reason }));
}

function inPrecautionary(precautionary: string | null, ids: AllergenId[], market: Market): AllergenId[] {
  if (!precautionary) return [];
  const p = new Set(allergensNamed(precautionary.replace(/^.*?CONTAINS?:?/i, ''), market));
  return ids.filter((a) => p.has(a));
}

/** Allergen ids as US display names in caps, e.g. ["PEANUT"]. */
export function allergenName(id: AllergenId, market: Market = 'US'): string {
  return (ALLERGENS[id]?.names[market] ?? ALLERGENS[id]?.names.US ?? id).toUpperCase();
}

export function computeVerdict({ lookup, reading, market = 'US' }: VerdictInput): Verdict {
  if (reading && !reading.gate.ok) {
    return { kind: 'unreadable', reason: reading.gate.reason ?? "Can't read clearly.", gate: reading.gate };
  }

  if (!lookup) {
    if (!reading) return { kind: 'unreadable', reason: 'No packet text to check.', gate: { ok: false, meanConfidence: 0, knownRatio: 0, wordCount: 0 } };
    const found = analyze(reading.ingredients, { market }).allergens;
    const declared = reading.containsLine ? parseContainsLine(reading.containsLine, market) : null;
    const missing = declared ? found.filter((a) => !declared.includes(a)) : [];
    return {
      kind: 'text-only',
      found,
      declared,
      missing,
      extraDeclared: declared ? declared.filter((a) => !found.includes(a)) : [],
      precautionaryOnly: inPrecautionary(reading.precautionary, missing, market),
      unknowns: unknownNotes(reading.ingredients, market),
    };
  }

  const recipe = analyze(lookup.recipeText, { market });
  const recipeAllergens = recipe.allergens;
  const unknowns = recipe.unknowns.map((u) => ({ term: u.term, reason: u.reason }));

  let declared: AllergenId[];
  let declaredFrom: 'packet' | 'label-on-file';
  if (reading) {
    if (!reading.containsLine) return { kind: 'no-contains', product: lookup.product, recipeAllergens, unknowns };
    declared = parseContainsLine(reading.containsLine, market);
    declaredFrom = 'packet';
  } else {
    // OCR was not attempted: compare with the label on file
    declared = uniq(lookup.declared.flatMap((d) => (isAllergenId(d) ? [d] : parseContainsLine(d, market))));
    declaredFrom = 'label-on-file';
  }
  const missing = recipeAllergens.filter((a) => !declared.includes(a));
  return {
    kind: missing.length ? 'missing' : 'match',
    product: lookup.product,
    missing,
    recipeAllergens,
    declared,
    extraDeclared: declared.filter((a) => !recipeAllergens.includes(a)),
    precautionaryOnly: inPrecautionary(reading?.precautionary ?? null, missing, market),
    unknowns,
    declaredFrom,
  };
}

function isAllergenId(s: string): s is AllergenId {
  return s in ALLERGENS;
}

/** Words to outline on the picture: the allergen words the rules matched in the printed list. */
export function matchedWords(reading: PacketReading, market: Market = 'US'): Set<string> {
  const out = new Set<string>();
  for (const h of analyze(reading.ingredients, { market }).hits) for (const w of wordsOf(h.matched_text)) out.add(w);
  return out;
}
