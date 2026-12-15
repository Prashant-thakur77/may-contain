// Halftone plates drawn at build time: a shape is a density field, each plate is a rotated dot screen.
// Dots are real circles, so the art is sharp at any size and recolours from the plate tokens.

export type Field = (x: number, y: number) => number; // 0..1 ink density for x,y in 0..1

const ell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number, rot = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  const dx = x - cx, dy = y - cy;
  const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
  return u * u + v * v; // < 1 inside
};
const soft = (d: number, edge = 0.18) => Math.max(0, Math.min(1, (1 - d) / edge));
const light = (x: number, y: number, lx = 0.3, ly = 0.25) => 1 - 0.55 * Math.min(1, Math.hypot(x - lx, y - ly) * 1.3);

export const SHAPES: Record<string, Field> = {
  // a peanut shell: two lobes and a waist, shaded from the top left
  peanut: (x, y) => {
    const a = ell(x, y, 0.38, 0.36, 0.22, 0.25, -0.5), b = ell(x, y, 0.62, 0.64, 0.24, 0.27, -0.5);
    const waist = ell(x, y, 0.5, 0.5, 0.14, 0.2, -0.5);
    const inside = Math.max(soft(a), soft(b), soft(waist) * 0.9);
    const ridge = 0.12 * Math.sin((x + y) * 38) ** 2;
    return inside * Math.min(1, 1.05 - light(x, y) * 0.75 + ridge);
  },
  // an ear of wheat: paired grains up a stem
  wheat: (x, y) => {
    let v = 0;
    for (let i = 0; i < 6; i++) {
      const cy = 0.18 + i * 0.1;
      v = Math.max(v, soft(ell(x, y, 0.42, cy, 0.075, 0.12, 0.5)), soft(ell(x, y, 0.58, cy + 0.03, 0.075, 0.12, -0.5)));
    }
    const stem = Math.abs(x - 0.5) < 0.014 && y > 0.6 && y < 0.95 ? 1 : 0;
    return Math.max(v * (1.1 - light(x, y, 0.4, 0.2) * 0.6), stem);
  },
  // a hazelnut: round body, pale cap
  hazelnut: (x, y) => {
    const body = soft(ell(x, y, 0.5, 0.56, 0.32, 0.31));
    const cap = soft(ell(x, y, 0.5, 0.3, 0.22, 0.09));
    return Math.max(body * (1.1 - light(x, y, 0.35, 0.4) * 0.8), cap * 0.35);
  },
  // a sesame seed, big
  sesame: (x, y) => soft(ell(x, y, 0.5, 0.52, 0.2, 0.34, 0.25)) * (1.05 - light(x, y, 0.4, 0.3) * 0.7),
  // a milk drop
  milk: (x, y) => {
    const d = ell(x, y, 0.5, 0.62, 0.28, 0.27);
    const tip = y < 0.62 && Math.abs(x - 0.5) < (y - 0.14) * 0.6 ? 1 : 0;
    return Math.max(soft(d), tip) * (0.95 - light(x, y, 0.38, 0.55) * 0.7);
  },
  // the hold tag
  tag: (x, y) => {
    const inTag = x > 0.24 && x < 0.76 && y > 0.12 && y < 0.92 && y > 0.12 + Math.abs(x - 0.5) * 0.55;
    const hole = Math.hypot(x - 0.5, y - 0.26) < 0.05;
    return inTag && !hole ? (y > 0.74 ? 1 : 0.5 + 0.3 * (1 - y)) : 0;
  },
  // a flat field that fades from one corner, for swatches
  wash: (x, y) => Math.max(0, 1 - Math.hypot(x - 0.1, y - 0.1) * 0.85),
};

export interface Plate { colour: string; angle: number; dx?: number; dy?: number; gain?: number }

/** Dots for one plate as an SVG path (one path per plate keeps the DOM small). */
export function platePath(field: Field, size: number, cell: number, p: Plate): string {
  const a = (p.angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const half = size * 0.75;
  const parts: string[] = [];
  for (let i = -half; i <= half * 2; i += cell) {
    for (let j = -half; j <= half * 2; j += cell) {
      const x = size / 2 + (i - size / 2) * c - (j - size / 2) * s + (p.dx ?? 0);
      const y = size / 2 + (i - size / 2) * s + (j - size / 2) * c + (p.dy ?? 0);
      if (x < 0 || y < 0 || x > size || y > size) continue;
      const d = Math.min(1, field(x / size, y / size) * (p.gain ?? 1));
      if (d < 0.04) continue;
      const r = (cell / 2) * Math.sqrt(d) * 1.08;
      parts.push(`M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2 * r).toFixed(1)} 0`);
    }
  }
  return parts.join('');
}
