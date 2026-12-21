// Records the live website home page as a frame-by-frame scroll for the end card.
// Usage (from video/): node tools/site_roll.mjs && ffmpeg -y -framerate 30 -i work/siteframes/f%04d.png -c:v libx264 -crf 14 -pix_fmt yuv420p film/public/site/home_scroll.mp4
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = 'work/siteframes'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
await p.goto('https://may-contain.prashantthakur.dev/', { waitUntil: 'networkidle' });
await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
const target = await p.evaluate(() => { const h = [...document.querySelectorAll('h1,h2,h3')].find(e => /Eleven people/.test(e.textContent)); return h ? h.getBoundingClientRect().top + scrollY - 180 : 4000; });
for (let y = 0; y < target + 1000; y += 500) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(100); }
await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(1000);
const fps = 30, N = Math.round(8.2 * fps), hold0 = 0.8 * fps, hold1 = 1.6 * fps;
const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
for (let i = 0; i < N; i++) {
  const u = Math.min(1, Math.max(0, (i - hold0) / (N - hold0 - hold1)));
  await p.evaluate(v => scrollTo(0, v), Math.round(ease(u) * target));
  await p.waitForTimeout(30);
  await p.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.png` });
}
console.log('target', target, 'frames', N);
await b.close();
