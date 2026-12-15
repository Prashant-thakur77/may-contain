// Browser-side glue: canvases in, OCR words (in source pixels) and a reading out.
import { readBarcode, type BarcodeHit } from './barcode';
import { clampBox, enhanceForOcr, type Box } from './frame';
import { recognize, type OcrProgress } from './ocr';
import { readPanel, type OcrResult, type PacketReading, type Source } from './verdict';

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
  /** 1: the first read passed the gate (or both failed); 2: the second, enhanced read passed. */
  pass: 1 | 2;
}

/**
 * Read a panel: OCR, and when that read fails the confidence gate, a second OCR of a contrast-stretched,
 * enlarged copy. The second read is used only if it passes the same gate; otherwise the first read's
 * refusal stands. A weak read still never gives a verdict.
 */
export async function readPanelImage(src: HTMLCanvasElement, region: Box | null, source: Source, onProgress?: OcrProgress): Promise<PanelRead> {
  const first = await ocrRegion(src, region, onProgress);
  const r1 = readingFromOcr(first, source);
  if (r1.gate.ok) return { ocr: first, reading: r1, pass: 1 };
  const second = await ocrRegion(src, region, onProgress && ((_st, p) => onProgress('Reading again with more contrast', p)), { enhance: SECOND_READ });
  const r2 = readingFromOcr(second, source);
  return r2.gate.ok ? { ocr: second, reading: r2, pass: 2 } : { ocr: first, reading: r1, pass: 1 };
}
