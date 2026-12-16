// Finding the ingredient panel in a picture that holds more than the panel (nutrition tables, other columns,
// another language, the table it stands on), and undoing what makes print hard to read: uneven light, light
// text on a dark pack, a tilted or sideways pack. Pure functions over pixels and OCR words.
import type { Box, Gray } from './frame';
import type { OcrWord } from './verdict';

/** Sum over a (2r+1)² window for every pixel, by running sums. */
function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    let sum = 0;
    for (let x = 0; x < Math.min(w, r + 1); x += 1) sum += src[row + x]!;
    for (let x = 0; x < w; x += 1) {
      tmp[row + x] = sum / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
      if (x + r + 1 < w) sum += src[row + x + r + 1]!;
      if (x - r >= 0) sum -= src[row + x - r]!;
    }
  }
  for (let x = 0; x < w; x += 1) {
    let sum = 0;
    for (let y = 0; y < Math.min(h, r + 1); y += 1) sum += tmp[y * w + x]!;
    for (let y = 0; y < h; y += 1) {
      out[y * w + x] = sum / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1);
      if (y + r + 1 < h) sum += tmp[(y + r + 1) * w + x]!;
      if (y - r >= 0) sum -= tmp[(y - r) * w + x]!;
    }
  }
  return out;
}

/**
 * Even out the light and make all print dark on white. Each pixel is compared with the average around it
 * (`r` is about one line of text). Whether the print there is dark or light is decided by which side of the
 * average holds the few, strong pixels within `around` times `r`, so a dark pack with a white table on it comes
 * out right in both parts.
 */
export function flattenPrint(g: Gray, r: number, around = 2): Uint8ClampedArray {
  const { data, width: w, height: h } = g;
  const n = w * h;
  const mean = boxMean(data, w, h, r);
  const d = new Float32Array(n);
  const sq = new Float32Array(n);
  const cube = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const v = data[i]! - mean[i]!;
    d[i] = v;
    sq[i] = v * v;
    cube[i] = v * v * v;
  }
  const variance = boxMean(sq, w, h, r * 2);
  const lean = boxMean(cube, w, h, r * around);
  // bare areas stay white: contrast well below that of the strongest print in the picture is only noise
  const sample: number[] = [];
  for (let i = 0; i < n; i += 37) sample.push(variance[i]!);
  sample.sort((a, b) => a - b);
  const floor = Math.max(6, 0.35 * Math.sqrt(sample[Math.floor(sample.length * 0.95)] ?? 0));
  const out = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i += 1) {
    const spread = Math.max(floor, Math.sqrt(variance[i]!));
    const ink = (lean[i]! > 0 ? d[i]! : -d[i]!) / (2 * spread);
    out[i] = 255 * (1 - Math.max(0, Math.min(1, ink)));
  }
  return out;
}

function distance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const t = dp[j]!;
      dp[j] = Math.min(t + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return dp[b.length]!;
}

/** "INGREDIENTS", allowing for what OCR does to it ("AGREDIENTS", "INGRDIENTS:"). */
export function isHeading(text: string): boolean {
  const t = text.toUpperCase().replace(/[^A-Z]/g, '');
  if (t.length < 7 || t.length > 24) return false;
  if (/INGREDI|GREDIENT/.test(t)) return true;
  return t.length <= 13 && distance(t, 'INGREDIENTS') <= 3;
}

interface Line {
  box: Box;
  words: OcrWord[];
}

/** The OCR lines, each cut where a wide gap shows that its words belong to different columns. */
function linesOf(words: readonly OcrWord[]): Line[] {
  const by = new Map<number, OcrWord[]>();
  for (const w of words) if (/[A-Za-z0-9]/.test(w.text)) by.set(w.line, [...(by.get(w.line) ?? []), w]);
  const runs: OcrWord[][] = [];
  for (const line of by.values()) {
    const ws = [...line].sort((a, b) => a.box.x - b.box.x);
    const h = median(ws.map((w) => w.box.h));
    let run = [ws[0]!];
    for (const w of ws.slice(1)) {
      const last = run[run.length - 1]!.box;
      if (w.box.x - (last.x + last.w) > 1.5 * h) {
        runs.push(run);
        run = [];
      }
      run.push(w);
    }
    runs.push(run);
  }
  return runs.map((ws) => {
    const x = Math.min(...ws.map((w) => w.box.x));
    const y = Math.min(...ws.map((w) => w.box.y));
    return { words: ws, box: { x, y, w: Math.max(...ws.map((w) => w.box.x + w.box.w)) - x, h: Math.max(...ws.map((w) => w.box.y + w.box.h)) - y } };
  });
}

const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;

export interface Panel {
  /** Around the heading and the lines under it, with a margin. */
  box: Box;
  /** Height of a line of the list. */
  lineHeight: number;
  /** Tilt of the lines in radians (positive: they fall to the right). */
  tilt: number;
}

/** The panels under each "INGREDIENTS" heading in a reading of the whole picture, top to bottom. */
export function findPanels(words: readonly OcrWord[], width: number, height: number): Panel[] {
  const lines = linesOf(words);
  const out: Panel[] = [];
  for (const head of lines) {
    const word = head.words.find((w, i) => isHeading(w.text) && !/[,;)]$/.test(w.text) && !/^(?:MILK|DAIRY|SEE|IMPORTED|DOMESTIC|ORGANIC)$/i.test(head.words[i - 1]?.text ?? ''));
    if (!word) continue;
    const h = word.box.h;
    let { x, y, w } = head.box;
    let bottom = y + head.box.h;
    const used = [head];
    const below = lines.filter((l) => l !== head && l.box.y > word.box.y).sort((a, b) => a.box.y - b.box.y);
    for (const l of below) {
      const lh = median(l.words.map((v) => v.box.h));
      if (l.box.y - bottom > 2.5 * h) break;
      const overlap = Math.min(x + w, l.box.x + l.box.w) - Math.max(x, l.box.x);
      if (overlap < 0.5 * Math.min(w, l.box.w) || lh > 2.2 * h) continue;
      const x1 = Math.max(x + w, l.box.x + l.box.w);
      // once the column's width is clear, a much wider line is something else on the pack
      if (used.length >= 3 && x1 - Math.min(x, l.box.x) > 1.3 * w) continue;
      x = Math.min(x, l.box.x);
      w = x1 - x;
      bottom = Math.max(bottom, l.box.y + l.box.h);
      used.push(l);
    }
    const slopes = used.flatMap((l) => {
      const ws = l.words.filter((v) => v.text.length >= 3);
      if (ws.length < 2) return [];
      const a = ws[0]!.box;
      const b = ws[ws.length - 1]!.box;
      const dx = b.x + b.w / 2 - a.x - a.w / 2;
      return dx > 4 * h ? [Math.atan2(b.y + b.h / 2 - a.y - a.h / 2, dx)] : [];
    });
    const x0 = Math.max(0, x - 1.2 * h);
    const y0 = Math.max(0, y - 0.8 * h);
    out.push({
      box: { x: x0, y: y0, w: Math.min(width, x + w + 1.2 * h) - x0, h: Math.min(height, bottom + 2.5 * h) - y0 },
      lineHeight: h,
      tilt: median(slopes),
    });
  }
  return out.sort((a, b) => a.box.y - b.box.y);
}
