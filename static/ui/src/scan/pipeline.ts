// Browser-side glue: canvases in, OCR words (in source pixels) and a reading out.
import { readBarcode, type BarcodeHit } from './barcode';
import { clampBox, enhanceForOcr, toGray, type Box } from './frame';
import { cleanOcrText } from './clean';
import { findPanels, flattenPrint } from './locate';
import { BLOCK, COLUMNS, ONE_COLUMN, recognize, type OcrProgress } from './ocr';
import { MANY_LISTS, readPanel, readsDisagree, secondEnglishList, type OcrResult, type PacketReading, type Source } from './verdict';

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('Canvas is not available');
  return g;
}

/** Load an image file into a canvas (EXIF orientation applied), longest side at most `maxSide`. */
export async function canvasFromFile(file: Blob, maxSide = 2400): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap | HTMLImageElement;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    bmp = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('That file is not an image this browser can open.'));
      img.src = URL.createObjectURL(file);
    });
  }
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = makeCanvas(bmp.width * k, bmp.height * k);
  ctx2d(c).drawImage(bmp, 0, 0, c.width, c.height);
  if ('close' in bmp) bmp.close();
  return c;
}

export function imageDataOf(c: HTMLCanvasElement, region?: Box): ImageData {
  const r = region ? clampBox(region, c.width, c.height) : { x: 0, y: 0, w: c.width, h: c.height };
  return ctx2d(c).getImageData(Math.round(r.x), Math.round(r.y), Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h)));
}

/** Barcode from a canvas; tries the whole picture, then a 2× downscale (helps zxing on huge photos). */
export async function barcodeFromCanvas(c: HTMLCanvasElement): Promise<BarcodeHit | null> {
  const hit = await readBarcode(imageDataOf(c));
  if (hit || Math.max(c.width, c.height) < 1600) return hit;
  const small = makeCanvas(c.width / 2, c.height / 2);
  ctx2d(small).drawImage(c, 0, 0, small.width, small.height);
  const h2 = await readBarcode(imageDataOf(small));
  return h2 && h2.box ? { ...h2, box: { x: h2.box.x * 2, y: h2.box.y * 2, w: h2.box.w * 2, h: h2.box.h * 2 } } : h2;
}

export interface OcrOptions {
  /** Second-read preprocessing: contrast stretch (and Otsu binarisation), at `scale` times the usual size. */
  enhance?: { binarize: boolean; scale: number };
}

/**
 * OCR a region of a source canvas. The crop is scaled so the text is large enough for tesseract,
 * and the word boxes come back in source-canvas pixels.
 */
export async function ocrRegion(src: HTMLCanvasElement, region: Box | null, onProgress?: OcrProgress, opts: OcrOptions = {}): Promise<OcrResult> {
  const r = region ? clampBox(region, src.width, src.height) : { x: 0, y: 0, w: src.width, h: src.height };
  let k = Math.max(0.5, Math.min(2.5, 1800 / Math.max(1, r.w)));
  // never past 4000 px on the long side, to keep the second read within the time budget
  if (opts.enhance) k = Math.min(k * opts.enhance.scale, 4000 / Math.max(1, r.w, r.h));
  const c = makeCanvas(r.w * k, r.h * k);
  const g = ctx2d(c);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  if (opts.enhance) {
    const img = g.getImageData(0, 0, c.width, c.height);
    enhanceForOcr(img.data, opts.enhance.binarize);
    g.putImageData(img, 0, 0);
  }
  const res = await recognize(c, onProgress);
  return {
    ...res,
    width: src.width,
    height: src.height,
    words: res.words.map((w) => ({ ...w, box: { x: r.x + w.box.x / k, y: r.y + w.box.y / k, w: w.box.w / k, h: w.box.h / k } })),
  };
}

export function readingFromOcr(ocr: OcrResult, source: Source): PacketReading {
  return readPanel(ocr.text, source, ocr.words);
}

/** The second read's preprocessing (see ocrRegion). */
export const SECOND_READ: NonNullable<OcrOptions['enhance']> = { binarize: false, scale: 1.5 };

export interface PanelRead {
  ocr: OcrResult;
  reading: PacketReading;
  /** 1: the whole picture was read (or every read failed); 2: its enhanced copy; 3: a panel found in it. */
  pass: 1 | 2 | 3;
  tried: { read: string; gate: PacketReading['gate'] }[];
}

const MAX_FIND_SIDE = 2000;
// the line heights a found panel is read at: the second only when the first read fails the gate
const LINE_PX = [38, 28];
const MAX_PANELS = 3;

/** The source drawn through `m` (source → view pixels), with the print evened out. */
function flattened(src: HTMLCanvasElement, m: DOMMatrix, w: number, h: number, r: number, around?: number): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.setTransform(m);
  g.drawImage(src, 0, 0);
  g.resetTransform();
  const img = g.getImageData(0, 0, c.width, c.height);
  const flat = flattenPrint(toGray(img.data, c.width, c.height), Math.max(4, Math.round(r)), around);
  for (let i = 0; i < flat.length; i += 1) img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = flat[i]!;
  g.putImageData(img, 0, 0);
  return c;
}

function boxThrough(m: DOMMatrix, b: Box): Box {
  const ps = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => m.transformPoint({ x: x!, y: y! }));
  const x = Math.min(...ps.map((p) => p.x));
  const y = Math.min(...ps.map((p) => p.y));
  return { x, y, w: Math.max(...ps.map((p) => p.x)) - x, h: Math.max(...ps.map((p) => p.y)) - y };
}

/** Source → view for the region turned by a quarter turn (`turn` × 90°), at most MAX_FIND_SIDE on its long side. */
function turned(r: Box, turn: number): { m: DOMMatrix; w: number; h: number } {
  const k = Math.min(2, MAX_FIND_SIDE / Math.max(r.w, r.h));
  const flip = turn % 2 === 1;
  const w = (flip ? r.h : r.w) * k;
  const h = (flip ? r.w : r.h) * k;
  const m = new DOMMatrix().translate(w / 2, h / 2).rotate(turn * 90).scale(k).translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
  return { m, w, h };
}

/**
 * Look for "INGREDIENTS" in the picture (upright, then on its side), cut out the text under it, straighten it,
 * bring it to a size the reader is good at and read only that. `null` when no heading leads to a clear read.
 */
async function readFoundPanel(src: HTMLCanvasElement, region: Box, source: Source, tried: PanelRead['tried'], onProgress?: OcrProgress): Promise<PanelRead | null> {
  // small print first, then print that fills the picture, then the pack on its side. At the camera the person has
  // framed the panel upright and can try again sooner than two more reads would take.
  const looks = [[0, 70, 2, COLUMNS], [0, 25, 4, ONE_COLUMN], [1, 70, 2, COLUMNS], [3, 70, 2, COLUMNS]] as const;
  for (const [turn, lines, around, mode] of source === 'camera' ? looks.slice(0, 2) : looks) {
    const { m, w, h } = turned(region, turn);
    const whole = await recognize(flattened(src, m, w, h, Math.max(w, h) / lines, around), onProgress, mode);
    const panels = findPanels(whole.words, w, h);
    tried.push({ read: `find ${turn * 90}: ${panels.length}`, gate: { ok: false, meanConfidence: 0, knownRatio: 0, wordCount: whole.words.length } });
    // a variety pack: one of its lists would pass for the whole packet
    if (panels.length > 1 && secondEnglishList(cleanOcrText(whole.text))) return null;
    for (const p of panels.slice(0, MAX_PANELS)) {
      const inBox = whole.words.filter((v) => v.box.x + v.box.w / 2 > p.box.x && v.box.x + v.box.w / 2 < p.box.x + p.box.w && v.box.y + v.box.h / 2 > p.box.y && v.box.y + v.box.h / 2 < p.box.y + p.box.h);
      const earlier = [inBox.map((v) => v.text).join(' ')];
      for (const px of LINE_PX) {
        const k = Math.min(4, px / p.lineHeight, 3600 / Math.max(p.box.w, p.box.h));
        const view = new DOMMatrix()
          .translate((p.box.w * k) / 2, (p.box.h * k) / 2)
          .scale(k)
          .rotate((-p.tilt * 180) / Math.PI)
          .translate(-(p.box.x + p.box.w / 2), -(p.box.y + p.box.h / 2))
          .multiply(m);
        const ocr = await recognize(flattened(src, view, p.box.w * k, p.box.h * k, px, 4), onProgress, BLOCK);
        const reading = readPanel(ocr.text, source, ocr.words, true);
        if (reading.gate.ok && earlier.some((t) => readsDisagree(t, reading))) reading.gate = { ...reading.gate, ok: false, reason: 'Two reads of the panel differ.' };
        tried.push({ read: `panel ${turn * 90}, ${px} px`, gate: reading.gate });
        earlier.push(ocr.text);
        if (!reading.gate.ok) continue;
        const back = view.inverse();
        return { ocr: { ...ocr, width: src.width, height: src.height, words: ocr.words.map((v) => ({ ...v, box: boxThrough(back, v.box) })) }, reading, pass: 3, tried };
      }
    }
    if (panels.length) return null;
  }
  return null;
}

/**
 * Read a panel: OCR, and when that read fails the confidence gate, a second OCR of a contrast-stretched,
 * enlarged copy, then a search for the panel inside the picture. A later read is used only if it passes the
 * same gate; otherwise the first read's refusal stands. A weak read still never gives a verdict.
 */
export async function readPanelImage(src: HTMLCanvasElement, region: Box | null, source: Source, onProgress?: OcrProgress): Promise<PanelRead> {
  const tried: PanelRead['tried'] = [];
  const first = await ocrRegion(src, region, onProgress);
  const r1 = readingFromOcr(first, source);
  tried.push({ read: 'whole', gate: r1.gate });
  if (r1.gate.ok) return { ocr: first, reading: r1, pass: 1, tried };
  const again = (msg: string) => onProgress && ((_st: string, p: number) => onProgress(msg, p));
  const second = await ocrRegion(src, region, again('Reading again with more contrast'), { enhance: SECOND_READ });
  const r2 = readingFromOcr(second, source);
  tried.push({ read: 'enhanced', gate: r2.gate });
  if (r2.gate.ok) return { ocr: second, reading: r2, pass: 2, tried };
  if (r1.gate.reason === MANY_LISTS || r2.gate.reason === MANY_LISTS) return { ocr: first, reading: r1, pass: 1, tried };
  const r = region ? clampBox(region, src.width, src.height) : { x: 0, y: 0, w: src.width, h: src.height };
  const found = await readFoundPanel(src, r, source, tried, again('Looking for the ingredient list'));
  return found ?? { ocr: first, reading: r1, pass: 1, tried };
}
