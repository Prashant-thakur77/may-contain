// Records short frame-by-frame scrolls of the live website pages shown in the film's website scene.
// Usage (from video/): node tools/site_pages.mjs   -> film/public/site/<page>.mp4
import { chromium } from 'playwright';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const SITE = 'https://may-contain.prashantthakur.dev/';
const PAGES = [
  ['try-it', 'Seven steps'],
  ['get-started', 'Install on Jira'],
  ['proof', 'Why not just ask a model'],
  ['research', 'Milk, then soy'],
  ['developers', 'For any agent'],
];
const fps = 30, secs = 4.5, hold0 = 0.4, move = 2.8;
const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
fs.mkdirSync('film/public/site', { recursive: true });
for (const [path, head] of PAGES) {
  const dir = `work/siteframes_${path}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  await p.goto(SITE + path + '/', { waitUntil: 'networkidle' });
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  const target = await p.evaluate(h => { const e = [...document.querySelectorAll('h1,h2,h3')].find(x => x.textContent.includes(h)); return e ? Math.max(0, e.getBoundingClientRect().top + scrollY - 120) : 900; }, head);
  for (let y = 0; y < target + 900; y += 450) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(80); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600);
  const N = Math.round(secs * fps);
  for (let i = 0; i < N; i++) {
    const u = Math.min(1, Math.max(0, (i / fps - hold0) / move));
    await p.evaluate(v => scrollTo(0, v), Math.round(ease(u) * target));
    await p.waitForTimeout(25);
    await p.screenshot({ path: `${dir}/f${String(i).padStart(4, '0')}.png` });
  }
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(fps), '-i', `${dir}/f%04d.png`, '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', `film/public/site/${path}.mp4`]);
  console.log(path, 'target', Math.round(target));
}
await b.close();
