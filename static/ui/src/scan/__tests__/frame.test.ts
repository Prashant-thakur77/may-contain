import { describe, expect, it } from 'vitest';
import { laplacianVariance, mapBox, SteadyCounter, trackShift, unmapBox, type Gray } from '../frame';

function pattern(w: number, h: number, ox = 0, oy = 0, blur = false): Gray {
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const sx = x - ox;
      const sy = y - oy;
      data[y * w + x] = blur ? 128 + 20 * Math.sin(sx / 9) : 20 + ((Math.imul((Math.floor(sx / 3) * 73856093) ^ (Math.floor(sy / 3) * 19349663), 2654435761) >>> 0) % 211);
    }
  return { data, width: w, height: h };
}

describe('sharpness', () => {
  it('crisp edges score far higher than a smooth gradient', () => {
    expect(laplacianVariance(pattern(80, 60))).toBeGreaterThan(1000);
    expect(laplacianVariance(pattern(80, 60, 0, 0, true))).toBeLessThan(5);
  });

  it('needs three sharp frames in a row', () => {
    const c = new SteadyCounter(50, 3);
    expect(c.push(100)).toBe(false);
    expect(c.push(100)).toBe(false);
    expect(c.push(10)).toBe(false); // a blurry frame resets the count
    expect(c.push(100)).toBe(false);
    expect(c.push(100)).toBe(false);
    expect(c.push(100)).toBe(true);
  });
});

describe('coordinate mapping', () => {
  const src = { w: 1280, h: 720 };

  it('object-fit: cover on a portrait phone crops the sides', () => {
    const el = { w: 390, h: 700 };
    // scale = max(390/1280, 700/720) = 0.9722; rendered width 1244.4, offset x = (390 - 1244.4)/2
    const b = mapBox({ x: 640, y: 360, w: 100, h: 50 }, src, el, 'cover');
    expect(b.x).toBeCloseTo(195, 3); // the frame centre lands on the element centre
    expect(b.y).toBeCloseTo(350, 3);
    expect(b.w).toBeCloseTo(97.22, 1);
  });

  it('object-fit: contain letterboxes', () => {
    const el = { w: 400, h: 400 };
    const b = mapBox({ x: 0, y: 0, w: 1280, h: 720 }, src, el, 'contain');
    expect(b).toEqual({ x: 0, y: 87.5, w: 400, h: 225 });
  });

  it('unmapBox inverts mapBox (inside the frame)', () => {
    const el = { w: 390, h: 700 };
    const box = { x: 400, y: 100, w: 300, h: 500 };
    const back = unmapBox(mapBox(box, src, el, 'cover'), src, el, 'cover');
    expect(back.x).toBeCloseTo(box.x, 6);
    expect(back.y).toBeCloseTo(box.y, 6);
    expect(back.w).toBeCloseTo(box.w, 6);
    expect(back.h).toBeCloseTo(box.h, 6);
  });

  it('unmapBox clamps a guide box that spills outside the frame', () => {
    const b = unmapBox({ x: -50, y: -50, w: 1000, h: 1000 }, src, { w: 390, h: 700 }, 'cover');
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBe(0);
    expect(b.x + b.w).toBeLessThanOrEqual(1280);
    expect(b.y + b.h).toBeLessThanOrEqual(720);
  });
});

describe('re-tracking', () => {
  it('finds the shift of a moved panel', () => {
    const ref = pattern(120, 90);
    const cur = pattern(120, 90, 4, -3);
    const t = trackShift(ref, cur, { x: 30, y: 25, w: 50, h: 40 }, 6);
    expect(t).toMatchObject({ dx: 4, dy: -3 });
    expect(t.score).toBeLessThan(1);
  });

  it('searches around the previous shift', () => {
    const ref = pattern(160, 120);
    const cur = pattern(160, 120, 12, 9);
    const t = trackShift(ref, cur, { x: 40, y: 30, w: 50, h: 40 }, 4, { dx: 10, dy: 8 });
    expect(t).toMatchObject({ dx: 12, dy: 9 });
  });
});
