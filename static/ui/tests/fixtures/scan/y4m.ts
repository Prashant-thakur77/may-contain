// Builds a .y4m "camera" clip of the sample card for Chromium's fake video capture.
// The PNG is decoded and composited by the browser (a canvas), then converted to 4:2:0 YUV here.
import type { Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

export interface FakeCameraOptions {
  width: number;
  height: number;
  /** Card width as a fraction of the frame width. */
  cardWidth: number;
  frames?: number;
  background?: string;
}

export async function writeCardY4m(page: Page, pngUrl: string, out: string, o: FakeCameraOptions): Promise<void> {
  const rgbaB64 = await page.evaluate(
    async ({ url, o }) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = o.width;
      c.height = o.height;
      const g = c.getContext('2d')!;
      g.fillStyle = o.background ?? '#5b5f66';
      g.fillRect(0, 0, c.width, c.height);
      const w = o.width * o.cardWidth;
      const h = (w * img.height) / img.width;
      g.drawImage(img, (o.width - w) / 2, (o.height - h) / 2, w, h);
      const data = g.getImageData(0, 0, c.width, c.height).data;
      let s = '';
      for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000));
      return btoa(s);
    },
    { url: pngUrl, o },
  );
  const rgba = Buffer.from(rgbaB64, 'base64');
  const { width: W, height: H } = o;
  const y = Buffer.alloc(W * H);
  const u = Buffer.alloc((W / 2) * (H / 2));
  const v = Buffer.alloc((W / 2) * (H / 2));
  for (let j = 0; j < H; j += 1)
    for (let i = 0; i < W; i += 1) {
      const p = (j * W + i) * 4;
      y[j * W + i] = Math.round(0.299 * rgba[p]! + 0.587 * rgba[p + 1]! + 0.114 * rgba[p + 2]!);
    }
  for (let j = 0; j < H / 2; j += 1)
    for (let i = 0; i < W / 2; i += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const p = ((j * 2 + dy) * W + i * 2 + dx) * 4;
        r += rgba[p]!;
        g += rgba[p + 1]!;
        b += rgba[p + 2]!;
      }
      r /= 4;
      g /= 4;
      b /= 4;
      u[j * (W / 2) + i] = Math.max(0, Math.min(255, Math.round(128 - 0.168736 * r - 0.331264 * g + 0.5 * b)));
      v[j * (W / 2) + i] = Math.max(0, Math.min(255, Math.round(128 + 0.5 * r - 0.418688 * g - 0.081312 * b)));
    }
  const parts: Buffer[] = [Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`)];
  for (let f = 0; f < (o.frames ?? 2); f += 1) parts.push(Buffer.from('FRAME\n'), y, u, v);
  await writeFile(out, Buffer.concat(parts));
}
