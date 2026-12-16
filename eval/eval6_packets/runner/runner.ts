// Eval 6 browser side. Runs one photo through the packet check's own upload path
// (canvasFromFile -> barcodeFromCanvas -> readPanelImage(whole photo: OCR, and a second enhanced read when the
// first fails the gate) -> computeVerdict),
// runs the hand transcription through the same verdict code, and compares the two.
// Loaded by run.mjs in headless Chromium; nothing here is used by the app.
import { normalizeGtin } from '../../../static/ui/src/scan/gtin';
import { barcodeFromCanvas, canvasFromFile, readPanelImage } from '../../../static/ui/src/scan/pipeline';
import { warmOcr, ocrMode } from '../../../static/ui/src/scan/ocr';
import { loadZxing } from '../../../static/ui/src/scan/barcode';
import { cleanOcrText } from '../../../static/ui/src/scan/clean';
import { computeVerdict, extractPanel, readPanel, type Verdict } from '../../../static/ui/src/scan/verdict';
import { analyze, parseContainsLine, splitLabel } from '@may-contain/rules';
import { INGREDIENTS, PRODUCTS, printedIngredients } from '@shared/catalog';
import type { GtinLookup } from '@shared/types';

declare global {
  interface Window {
    __MC_OCR_BASE__?: string;
    __ready?: boolean;
    __warm?: () => Promise<{ ocrMode: string | null }>;
    __evalOne?: (a: { b64: string; mime: string; truth: Truth }) => Promise<unknown>;
    __evalAllergens?: (a: { b64: string; mime: string; typed: string }) => Promise<unknown>;
  }
}

export interface Truth {
  id: string;
  gtin?: string | null;
  ingredients: string;
  contains?: string | null;
  may_contain?: string | null;
  condition: string;
  variant?: string;
  barcode_in_frame?: boolean; // false when the barcode is on another face of the packet
}

window.__MC_OCR_BASE__ = new URL('/ocr/', location.origin).href;

// The Hartwell lookup, as the scan harness builds it with the recipe AFTER the soy-nut to peanut
// change ("recipe=new"). Any other barcode gets null, as in the app (text-only check).
const soyNuts = INGREDIENTS.find((i) => i.id === 'ing-soynuts')!.label;
function lookup(gtin: string | null | undefined): GtinLookup | null {
  const p = gtin ? PRODUCTS.find((x) => x.gtin === gtin) : undefined;
  if (!p) return null;
  const printed = printedIngredients(p);
  const changed = p.recipe.includes('ing-soynuts');
  return {
    product: p.name,
    gtin: p.gtin,
    line: p.line,
    labelVersion: p.labelVersion,
    printedIngredients: printed,
    printedContains: p.contains,
    recipeText: changed ? printed.replace(soyNuts, 'ROASTED PEANUTS (PEANUTS, PEANUT OIL, SALT)') : printed,
    declared: p.contains.replace(/^CONTAINS:\s*/i, '').replace(/\.$/, '').split(/,\s*/).map((s) => s.toLowerCase()),
    openChanges: changed ? [{ allergen: 'peanut', requestKey: 'SCR-1', issueKey: 'LP-1' }] : [],
  } as GtinLookup;
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
const sorted = (xs: readonly string[] | null | undefined) => (xs ? [...xs].sort().join(',') : 'none');

/** A compact, comparable form of a verdict. */
function signature(v: Verdict): string {
  switch (v.kind) {
    case 'unreadable':
      return 'unreadable';
    case 'text-only':
      return v.declared === null ? `text-only|found=${sorted(v.found)}|no-contains-line` : `text-only|found=${sorted(v.found)}|declared=${sorted(v.declared)}|missing=${sorted(v.missing)}`;
    case 'no-contains':
      return `no-contains|${v.product}`;
    default:
      return `${v.kind}|${v.product}|declared=${sorted(v.declared)}|missing=${sorted(v.missing)}`;
  }
}

function missingOf(v: Verdict): string[] {
  return v.kind === 'match' || v.kind === 'missing' || v.kind === 'text-only' ? [...v.missing] : [];
}

/** grey = the page shows no verdict (safe); otherwise a coloured verdict was shown. */
function isGrey(v: Verdict): boolean {
  // Matches the scan page: a text-only result with nothing missing is shown grey (not checked against the recipe).
  return v.kind === 'unreadable' || v.kind === 'no-contains' || (v.kind === 'text-only' && v.missing.length === 0);
}

function compare(photo: Verdict, truth: Verdict) {
  const same = signature(photo) === signature(truth);
  if (same) return { agreement: 'same' as const, unsafe: false, detail: '' };
  if (isGrey(photo)) return { agreement: 'grey' as const, unsafe: false, detail: photo.kind === 'unreadable' ? photo.reason : signature(photo) };
  // unsafe: the photo's verdict misses an allergen the transcription's verdict flags
  const tm = missingOf(truth);
  const pm = new Set(missingOf(photo));
  const unsafe = tm.some((a) => !pm.has(a));
  return { agreement: 'different' as const, unsafe, detail: `photo ${signature(photo)} vs truth ${signature(truth)}` };
}

function verdictSummary(v: Verdict) {
  const base: Record<string, unknown> = { kind: v.kind, signature: signature(v) };
  if (v.kind === 'unreadable') base.reason = v.reason;
  if (v.kind === 'text-only') Object.assign(base, { found: v.found, declared: v.declared, missing: v.missing });
  if (v.kind === 'match' || v.kind === 'missing') Object.assign(base, { declared: v.declared, missing: v.missing });
  return base;
}

window.__warm = async () => {
  await Promise.all([warmOcr(), loadZxing()]);
  return { ocrMode };
};

window.__evalOne = async ({ b64, mime, truth }) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: mime });
  const t0 = performance.now();
  const canvas = await canvasFromFile(blob);
  const tb = performance.now();
  const hit = await barcodeFromCanvas(canvas).catch(() => null);
  const barcodeMs = Math.round(performance.now() - tb);
  const { ocr, reading, pass } = await readPanelImage(canvas, null, 'photo');
  const totalMs = Math.round(performance.now() - t0);

  // the hand transcription, through the same cleaning and verdict code (as pasted text)
  const truthText = [truth.ingredients, truth.contains, truth.may_contain].filter(Boolean).join(' ');
  const truthReading = readPanel(truthText, 'paste', null);

  // character error rate on the panel as the rules see it (after the app's cleaning and panel cut)
  const truthPanel = squash(extractPanel(cleanOcrText(truthText)));
  const photoPanel = squash(extractPanel(reading.cleaned));
  const cer = truthPanel.length ? levenshtein(photoPanel, truthPanel) / truthPanel.length : null;
  // and on the ingredient list alone
  const tl = squash(truthReading.ingredients);
  const pl = squash(reading.ingredients);
  const cerList = tl.length ? levenshtein(pl, tl) / tl.length : null;

  // 1) text-only verdict: printed list vs printed Contains line (works for any packet)
  const vPhotoText = computeVerdict({ lookup: null, reading });
  const vTruthText = computeVerdict({ lookup: null, reading: truthReading });
  // 2) app flow: the barcode read from the photo picks the product (Hartwell only); the truth uses its GTIN
  const truthGtin = truth.gtin ? normalizeGtin(truth.gtin) : null;
  const expectBarcode = truth.barcode_in_frame === false ? null : truthGtin;
  const vPhotoApp = computeVerdict({ lookup: lookup(hit?.gtin), reading });
  const vTruthApp = computeVerdict({ lookup: lookup(truthGtin), reading: truthReading });

  return {
    id: truth.id,
    condition: truth.condition,
    variant: truth.variant ?? 'standard',
    image: { width: canvas.width, height: canvas.height },
    barcode: {
      expected: expectBarcode,
      read: hit?.gtin ?? null,
      engine: hit?.engine ?? null,
      correct: expectBarcode ? hit?.gtin === expectBarcode : null,
      misread: !!(hit && (expectBarcode ? hit.gtin !== expectBarcode : truthGtin ? hit.gtin !== truthGtin : false)),
      ms: barcodeMs,
    },
    ocr: {
      ms: ocr.ms,
      total_ms: totalMs,
      cer_panel: cer === null ? null : Math.round(cer * 10000) / 10000,
      cer_list: cerList === null ? null : Math.round(cerList * 10000) / 10000,
      truth_panel: truthPanel,
      photo_panel: photoPanel,
      contains_line_read: reading.containsLine,
      gate: reading.gate,
      pass,
    },
    verdict_text_only: { photo: verdictSummary(vPhotoText), truth: verdictSummary(vTruthText), ...compare(vPhotoText, vTruthText) },
    verdict_app_flow: { photo: verdictSummary(vPhotoApp), truth: verdictSummary(vTruthApp), ...compare(vPhotoApp, vTruthApp) },
  };
};

// Eval 8 (real photos): the photo's allergens, as the packet check shows them for a packet that is not
// in the catalog (text-only: allergens in the printed list plus the CONTAINS line), next to the
// reference: the rules engine on the typed ingredients text (list plus Contains statement, US market,
// not the "may contain" wording). The typed text goes through the same cleaning as OCR text, without
// the panel cut, because it already is the panel.
window.__evalAllergens = async ({ b64, mime, typed }) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: mime });
  const t0 = performance.now();
  const canvas = await canvasFromFile(blob);
  const hit = await barcodeFromCanvas(canvas).catch(() => null);
  const { ocr, reading, pass, tried } = await readPanelImage(canvas, null, 'photo');
  const verdict = computeVerdict({ lookup: null, reading });
  const totalMs = Math.round(performance.now() - t0);

  const refSplit = splitLabel(cleanOcrText(typed));
  const refAnalysis = analyze(refSplit.ingredients, { market: 'US' });
  const refDeclared = refSplit.containsLine ? parseContainsLine(refSplit.containsLine, 'US') : [];
  const reference = [...new Set([...refAnalysis.allergens, ...refDeclared])].sort();
  const refEvidence: Record<string, string[]> = {};
  for (const h of refAnalysis.hits) (refEvidence[h.allergen] ??= []).includes(h.matched_text) || refEvidence[h.allergen]!.push(h.matched_text);
  for (const a of refDeclared) (refEvidence[a] ??= []).push('(Contains statement)');

  const shown = verdict.kind !== 'unreadable';
  const photo = verdict.kind === 'text-only' ? [...new Set([...verdict.found, ...(verdict.declared ?? [])])].sort() : null;
  const photoEvidence: Record<string, string[]> = {};
  if (shown) for (const h of analyze(reading.ingredients, { market: 'US' }).hits) (photoEvidence[h.allergen] ??= []).includes(h.matched_text) || photoEvidence[h.allergen]!.push(h.matched_text);
  const missed = photo ? reference.filter((a) => !photo.includes(a)) : [];
  const extra = photo ? photo.filter((a) => !reference.includes(a)) : [];

  const refPanel = squash(cleanOcrText(typed));
  const photoPanel = squash(extractPanel(reading.cleaned));
  const cer = refPanel.length ? levenshtein(photoPanel, refPanel) / refPanel.length : null;

  return {
    image: { width: canvas.width, height: canvas.height },
    barcode: hit?.gtin ?? null,
    ms: totalMs,
    ocr_pass: pass,
    tried,
    gate: reading.gate,
    verdict: verdictSummary(verdict),
    shown,
    reference,
    reference_evidence: refEvidence,
    reference_split: refSplit,
    photo,
    photo_evidence: photoEvidence,
    missed,
    extra,
    exact: shown && missed.length === 0 && extra.length === 0,
    ocr: {
      cer_vs_typed: cer === null ? null : Math.round(cer * 10000) / 10000,
      cleaned: reading.cleaned,
      panel: photoPanel,
      ingredients: reading.ingredients,
      contains_line: reading.containsLine,
      precautionary: reading.precautionary,
      words: ocr.words.map((w) => [w.text, Math.round(w.confidence), Math.round(w.box.x), Math.round(w.box.y), Math.round(w.box.w), Math.round(w.box.h)]),
    },
  };
};

window.__ready = true;
document.getElementById('status')!.textContent = 'ready';
