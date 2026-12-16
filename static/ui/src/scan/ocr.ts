// tesseract.js, loaded lazily, with every file (worker, core, eng.traineddata) served from our own
// ocr/ folder. Nothing is fetched from a CDN.
import { ocrBase } from './assets';
import type { OcrResult, OcrWord } from './verdict';

type TWorker = import('tesseract.js').Worker;

export type OcrProgress = (status: string, progress: number) => void;

// A–Z, a–z, 0–9 and the punctuation found on ingredient panels.
export const OCR_WHITELIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;()[]%&\'-/*"';

/** Page segmentation: one block of text (a panel filling the frame), or let tesseract find the columns. */
export const BLOCK = '6';
export const COLUMNS = '3';
export const ONE_COLUMN = '4';
let segmentation = BLOCK;

let workerPromise: Promise<TWorker> | null = null;
let progressCb: OcrProgress | null = null;
export let ocrMode: 'worker' | 'blob-worker' | null = null;

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what} timed out`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

async function create(): Promise<TWorker> {
  const mod = (await import('tesseract.js')) as unknown as { createWorker?: typeof import('tesseract.js').createWorker; default?: { createWorker: typeof import('tesseract.js').createWorker } };
  const createWorker = mod.createWorker ?? mod.default!.createWorker;
  const base = ocrBase();
  progressCb?.('Loading the text reader', 0.05);
  progressCb?.('Starting the text reader', 0.3);
  const logger = (m: { status: string; progress: number }) => {
    if (m.status === 'recognizing text') progressCb?.('Reading the panel', 0.4 + 0.6 * m.progress);
  };
  const options = (blob: boolean) => ({
    workerPath: base + 'worker.min.js',
    corePath: base, // a folder: the worker picks the relaxed-SIMD, SIMD or plain LSTM core
    langPath: base,
    gzip: false,
    // tesseract keeps eng.traineddata in IndexedDB after the first load. (Handing it the bytes from
    // the Cache API instead is not possible: tesseract.js 7 joins Lang objects by their data, not
    // their code, when it initialises.)
    cacheMethod: 'write',
    workerBlobURL: blob,
    logger,
    errorHandler: () => undefined,
  });
  let lastError: unknown = null;
  // 1) a same-origin worker (needs no blob: in the CSP); 2) a blob worker that imports the same script.
  for (const blob of [false, true]) {
    try {
      const w = await withTimeout(createWorker('eng', 1, options(blob)), 90_000, 'Starting the text reader');
      await w.setParameters({
        tessedit_pageseg_mode: BLOCK as never,
        tessedit_char_whitelist: OCR_WHITELIST,
        preserve_interword_spaces: '1',
        user_defined_dpi: '300',
      });
      segmentation = BLOCK;
      ocrMode = blob ? 'blob-worker' : 'worker';
      return w;
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`The text reader could not start in this browser (${String((lastError as Error)?.message ?? lastError)}).`);
}

/** Start loading the OCR engine (call on the first tap so it is warm when the panel is in view). */
export function warmOcr(onProgress?: OcrProgress): Promise<TWorker> {
  if (onProgress) progressCb = onProgress;
  if (!workerPromise) {
    workerPromise = create();
    workerPromise.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}

/** Run OCR on a canvas. Word boxes are returned in the canvas's pixel space. */
export async function recognize(canvas: HTMLCanvasElement, onProgress?: OcrProgress, mode: string = BLOCK): Promise<OcrResult> {
  if (onProgress) progressCb = onProgress;
  const worker = await warmOcr();
  if (mode !== segmentation) {
    await worker.setParameters({ tessedit_pageseg_mode: mode as never });
    segmentation = mode;
  }
  const t0 = performance.now();
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
  const ms = Math.round(performance.now() - t0);
  const words: OcrWord[] = [];
  let line = 0;
  for (const b of data.blocks ?? []) {
    for (const p of b.paragraphs) {
      for (const l of p.lines) {
        for (const w of l.words) {
          words.push({
            text: w.text,
            confidence: w.confidence,
            box: { x: w.bbox.x0, y: w.bbox.y0, w: w.bbox.x1 - w.bbox.x0, h: w.bbox.y1 - w.bbox.y0 },
            line,
          });
        }
        line += 1;
      }
    }
  }
  return { text: data.text, words, ms, width: canvas.width, height: canvas.height };
}

export async function terminateOcr(): Promise<void> {
  const p = workerPromise;
  workerPromise = null;
  if (p) await (await p).terminate().catch(() => undefined);
}
