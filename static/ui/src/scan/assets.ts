// Where the OCR and barcode assets live, and a best-effort Cache API layer for the large files.

declare global {
  interface Window {
    /** Overrides the asset folder (absolute URL ending in "/"); used by tests and the harness. */
    __MC_OCR_BASE__?: string;
  }
}

/** The app's own ocr/ folder, resolved against the document (Forge serves Custom UI from a sub-path). */
export function ocrBase(): string {
  if (typeof window !== 'undefined' && window.__MC_OCR_BASE__) return window.__MC_OCR_BASE__;
  return new URL('./ocr/', document.baseURI).href;
}

const CACHE = 'may-contain-ocr-v1';

/** Fetch bytes, reading from and writing to the Cache API when it is available. Same-origin only. */
export async function cachedBytes(url: string): Promise<Uint8Array> {
  let cache: Cache | null = null;
  try {
    cache = typeof caches !== 'undefined' ? await caches.open(CACHE) : null;
  } catch {
    cache = null; // opaque origins and some iframes refuse the Cache API
  }
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) return new Uint8Array(await hit.arrayBuffer());
    } catch {
      /* fall through to the network */
    }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url.split('/').pop()} (${res.status})`);
  if (cache) {
    try {
      await cache.put(url, res.clone());
    } catch {
      /* quota or policy: carry on without caching */
    }
  }
  return new Uint8Array(await res.arrayBuffer());
}
