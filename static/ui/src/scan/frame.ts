// Pure image helpers: grayscale, sharpness, steady-hand counting, re-tracking and the mapping from
// captured-frame pixels to the on-screen video or image element.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Gray {
  data: Float32Array;
  width: number;
  height: number;
}

/** RGBA pixels → luma, downscaled by an integer factor (box filter). */
export function toGray(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, step = 1): Gray {
  const w = Math.max(1, Math.floor(width / step));
  const h = Math.max(1, Math.floor(height / step));
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let sum = 0;
      let n = 0;
      for (let dy = 0; dy < step; dy += 1) {
        const row = (y * step + dy) * width;
        for (let dx = 0; dx < step; dx += 1) {
          const i = (row + x * step + dx) * 4;
          sum += 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
          n += 1;
        }
      }
      out[y * w + x] = sum / n;
    }
  }
  return { data: out, width: w, height: h };
}

/** Variance of the 4-neighbour Laplacian: high for crisp text, low for blur. */
export function laplacianVariance(g: Gray): number {
  const { data, width: w, height: h } = g;
  if (w < 3 || h < 3) return 0;
  let sum = 0;
  let sum2 = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      const v = data[i - 1]! + data[i + 1]! + data[i - w]! + data[i + w]! - 4 * data[i]!;
      sum += v;
      sum2 += v * v;
      n += 1;
    }
  }
  const mean = sum / n;
  return sum2 / n - mean * mean;
}

/** Counts consecutive sharp frames; `push` returns true once `needed` sharp frames arrive in a row. */
export class SteadyCounter {
  count = 0;
  constructor(
    readonly threshold = 60,
    readonly needed = 3,
  ) {}
  push(variance: number): boolean {
    this.count = variance >= this.threshold ? this.count + 1 : 0;
    return this.count >= this.needed;
  }
  reset(): void {
    this.count = 0;
  }
}

export type Fit = 'cover' | 'contain' | 'fill';

/**
 * Map a box in source pixels (the captured frame or photo) to CSS pixels inside an element that
 * shows that source with `object-fit: fit` (centred).
 */
export function mapBox(box: Box, src: { w: number; h: number }, el: { w: number; h: number }, fit: Fit): Box {
  let sx = el.w / src.w;
  let sy = el.h / src.h;
  if (fit === 'cover') sx = sy = Math.max(sx, sy);
  else if (fit === 'contain') sx = sy = Math.min(sx, sy);
  const ox = (el.w - src.w * sx) / 2;
  const oy = (el.h - src.h * sy) / 2;
  return { x: ox + box.x * sx, y: oy + box.y * sy, w: box.w * sx, h: box.h * sy };
}

/** The inverse: a box in element CSS pixels → source pixels (used for the guide box crop). */
export function unmapBox(box: Box, src: { w: number; h: number }, el: { w: number; h: number }, fit: Fit): Box {
  let sx = el.w / src.w;
  let sy = el.h / src.h;
  if (fit === 'cover') sx = sy = Math.max(sx, sy);
  else if (fit === 'contain') sx = sy = Math.min(sx, sy);
  const ox = (el.w - src.w * sx) / 2;
  const oy = (el.h - src.h * sy) / 2;
  const x = (box.x - ox) / sx;
  const y = (box.y - oy) / sy;
  const r = clampBox({ x, y, w: box.w / sx, h: box.h / sy }, src.w, src.h);
  return r;
}

export function clampBox(b: Box, w: number, h: number): Box {
  const x = Math.max(0, Math.min(w, b.x));
  const y = Math.max(0, Math.min(h, b.y));
  return { x, y, w: Math.max(0, Math.min(w, b.x + b.w) - x), h: Math.max(0, Math.min(h, b.y + b.h) - y) };
}

export function unionBoxes(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Cheap re-track: find the translation (in `cur` pixels) that best aligns the template region of
 * `ref` inside `cur`, searching ±radius around a previous shift. Mean absolute difference; returns the shift and its score.
 */
export function trackShift(
  ref: Gray,
  cur: Gray,
  region: Box,
  radius: number,
  around: { dx: number; dy: number } = { dx: 0, dy: 0 },
): { dx: number; dy: number; score: number } {
  const r = clampBox(
    { x: Math.round(region.x), y: Math.round(region.y), w: Math.round(region.w), h: Math.round(region.h) },
    ref.width,
    ref.height,
  );
  let best = { dx: 0, dy: 0, score: Infinity };
  if (r.w < 4 || r.h < 4) return best;
  // sample every other pixel to keep it cheap
  const stride = 2;
  for (let dy = around.dy - radius; dy <= around.dy + radius; dy += 1) {
    for (let dx = around.dx - radius; dx <= around.dx + radius; dx += 1) {
      let sad = 0;
      let n = 0;
      for (let y = r.y; y < r.y + r.h; y += stride) {
        const cy = y + dy;
        if (cy < 0 || cy >= cur.height) continue;
        for (let x = r.x; x < r.x + r.w; x += stride) {
          const cx = x + dx;
          if (cx < 0 || cx >= cur.width) continue;
          sad += Math.abs(ref.data[y * ref.width + x]! - cur.data[cy * cur.width + cx]!);
          n += 1;
        }
      }
      if (n === 0) continue;
      const score = sad / n + 0.02 * (Math.abs(dx - around.dx) + Math.abs(dy - around.dy)); // prefer small moves on ties
      if (score < best.score) best = { dx, dy, score };
    }
  }
  return best;
}

/**
 * Prepare a crop for a second OCR read, in place: grey, contrast stretched so the darkest and lightest
 * 1% of pixels become black and white (faded print, coloured labels), then optionally binarised with
 * Otsu's threshold (dark text on light or light text on dark: the text side becomes black).
 */
export function enhanceForOcr(rgba: Uint8ClampedArray, binarize = false): void {
  const n = rgba.length / 4;
  const hist = new Uint32Array(256);
  const lum = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    const v = Math.round(0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!);
    lum[i] = v;
    hist[v]! += 1;
  }
  const cut = n * 0.01;
  let lo = 0;
  for (let acc = 0; lo < 255 && acc + hist[lo]! <= cut; lo += 1) acc += hist[lo]!;
  let hi = 255;
  for (let acc = 0; hi > 0 && acc + hist[hi]! <= cut; hi -= 1) acc += hist[hi]!;
  const span = Math.max(1, hi - lo);
  const map = new Uint8Array(256);
  for (let v = 0; v < 256; v += 1) map[v] = Math.max(0, Math.min(255, Math.round(((v - lo) * 255) / span)));
  let threshold = -1;
  let invert = false;
  if (binarize) {
    const h2 = new Float64Array(256);
    for (let v = 0; v < 256; v += 1) h2[map[v]!] += hist[v]!;
    let sum = 0;
    for (let v = 0; v < 256; v += 1) sum += v * h2[v]!;
    let wB = 0;
    let sumB = 0;
    let best = -1;
    for (let t = 0; t < 256; t += 1) {
      wB += h2[t]!;
      if (wB === 0) continue;
      const wF = n - wB;
      if (wF === 0) break;
      sumB += t * h2[t]!;
      const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
      if (between > best) {
        best = between;
        threshold = t;
      }
    }
    // text is the smaller side; if most pixels are dark, the print is light on dark
    let dark = 0;
    for (let v = 0; v <= threshold; v += 1) dark += h2[v]!;
    invert = dark > n / 2;
  }
  for (let i = 0; i < n; i += 1) {
    let v = map[lum[i]!]!;
    if (threshold >= 0) v = (v > threshold) !== invert ? 255 : 0;
    rgba[i * 4] = v;
    rgba[i * 4 + 1] = v;
    rgba[i * 4 + 2] = v;
  }
}
