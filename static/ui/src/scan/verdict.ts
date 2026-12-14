// Reading → verdict. Pure functions so they can be unit tested without a browser.
import { ALLERGENS, analyze, parseContainsLine, splitLabel, type AllergenId, type Market } from '@may-contain/rules';
import type { GtinLookup } from '@shared/types';
import { cleanOcrText, wordsOf } from './clean';
import type { Box } from './frame';
import { isKnownWord, vocabulary } from './vocab';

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

const PANEL_TAIL = /^\s*(?:(?:ALLERG(?:Y|EN)S?\s+(?:ADVICE|INFORMATION|WARNING|STATEMENT)\s*:?\s*)?MAY\s+(?:ALSO\s+)?CONTAIN|(?:MADE|PRODUCED|PROCESSED|MANUFACTURED|PACKED|PACKAGED)\s+(?:IN|ON)\b|(?:THIS\s+PRODUCT\s+)?(?:IS\s+)?(?:MADE|PRODUCED)\s+IN)/;

/**
 * Cut a whole-packet reading down to the ingredient panel: from "INGREDIENTS" to the end of the
 * CONTAINS sentence, plus any "may contain" / facility sentences right after it. Product names,
 * storage advice, net weight and barcode digits around the panel are dropped.
 */
export function extractPanel(cleaned: string): string {
  const start = cleaned.search(/\bINGREDIENTS?\b/);
  const t = start >= 0 ? cleaned.slice(start) : cleaned;
  const sentenceEnd = (from: number): number => {
    const re = /\.(?=\s|$)/g;
    re.lastIndex = from;
    const m = re.exec(t);
    return m ? m.index + 1 : t.length;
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
  if (end < 0) end = sentenceEnd(0); // no CONTAINS line: the list ends at its first full stop
  // keep precautionary and facility sentences that follow
  while (end < t.length && PANEL_TAIL.test(t.slice(end))) end = sentenceEnd(end + 1);
  return t.slice(0, end).trim();
}

/** Clean, split and gate a piece of panel text. Pasted text is typed by a person, so only the length check applies. */
export function readPanel(rawText: string, source: Source, words: readonly OcrWord[] | null): PacketReading {
  const cleaned = cleanOcrText(rawText);
  const split = splitLabel(extractPanel(cleaned));
  const panelText = `${split.ingredients} ${split.containsLine ?? ''}`;
  let gate = confidenceGate(panelText, words);
  if (source === 'paste') {
    const n = wordsOf(panelText).length;
    gate = n >= 1 ? { ok: true, meanConfidence: 100, knownRatio: gate.knownRatio, wordCount: n } : { ...gate, ok: false, reason: 'Paste the ingredient list.' };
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
  const p = new Set(parseContainsLine(precautionary.replace(/^.*?CONTAINS?:?/i, ''), market));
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
