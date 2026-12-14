// Barcode reading: the platform BarcodeDetector when it supports EAN-13/UPC-A, else zxing-wasm with
// its wasm served from our own ocr/ folder.
import { cachedBytes, ocrBase } from './assets';
import type { Box } from './frame';
import { normalizeGtin } from './gtin';

export interface BarcodeHit {
  gtin: string;
  raw: string;
  box: Box | null;
  engine: 'native' | 'zxing';
}

interface NativeDetector {
  detect(src: ImageBitmapSource): Promise<{ rawValue: string; boundingBox?: DOMRectReadOnly }[]>;
}

let native: NativeDetector | null | undefined;
let zxingReady: Promise<typeof import('zxing-wasm/reader')> | null = null;

async function nativeDetector(): Promise<NativeDetector | null> {
  if (native !== undefined) return native;
  native = null;
  const BD = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): NativeDetector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  if (!BD) return null;
  try {
    const formats = (await BD.getSupportedFormats?.()) ?? [];
    const want = ['ean_13', 'upc_a'].filter((f) => formats.includes(f));
    if (want.length) native = new BD({ formats: want });
  } catch {
    native = null;
  }
  return native;
}

/** Load zxing-wasm lazily; its wasm comes from ocr/zxing_reader.wasm (never a CDN). */
export function loadZxing(): Promise<typeof import('zxing-wasm/reader')> {
  if (!zxingReady) {
    zxingReady = (async () => {
      const mod = await import('zxing-wasm/reader');
      const wasmUrl = ocrBase() + 'zxing_reader.wasm';
      let wasmBinary: ArrayBuffer | undefined;
      try {
        const bytes = await cachedBytes(wasmUrl);
        wasmBinary = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      } catch {
        wasmBinary = undefined; // let locateFile fetch it
      }
      await mod.prepareZXingModule({
        overrides: {
          locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
          ...(wasmBinary ? { wasmBinary } : {}),
        },
        fireImmediately: true,
      });
      return mod;
    })();
    zxingReady.catch(() => {
      zxingReady = null;
    });
  }
  return zxingReady;
}

/** Read an EAN-13 / UPC-A barcode from image data. Returns null when none is found. */
export async function readBarcode(img: ImageData, opts: { preferZxing?: boolean } = {}): Promise<BarcodeHit | null> {
  if (!opts.preferZxing) {
    const det = await nativeDetector();
    if (det) {
      try {
        for (const r of await det.detect(img)) {
          const gtin = normalizeGtin(r.rawValue);
          if (gtin) {
            const b = r.boundingBox;
            return { gtin, raw: r.rawValue, box: b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null, engine: 'native' };
          }
        }
        return null;
      } catch {
        /* fall back to zxing */
      }
    }
  }
  const zx = await loadZxing();
  const results = await zx.readBarcodes(img, { formats: ['EAN13', 'UPCA'], tryHarder: true, maxNumberOfSymbols: 1 });
  for (const r of results) {
    if (!r.isValid) continue;
    const gtin = normalizeGtin(r.text);
    if (!gtin) continue;
    const p = r.position;
    const xs = [p.topLeft.x, p.topRight.x, p.bottomLeft.x, p.bottomRight.x];
    const ys = [p.topLeft.y, p.topRight.y, p.bottomLeft.y, p.bottomRight.y];
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { gtin, raw: r.text, box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, engine: 'zxing' };
  }
  return null;
}
