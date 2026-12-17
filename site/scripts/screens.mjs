// Turns the UI end-to-end screenshots into the images the website and the README show.
//   cd static/ui && MC_DPR=2 npx playwright test     (writes test-results/screens at 2x)
//   node site/scripts/screens.mjs                    (crops, writes site/public/screens/*.webp, fixes sizes in the pages)
import { readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../..', import.meta.url));
const from = `${root}static/ui/test-results/screens/`;
const to = `${root}site/public/screens/`;
const DPR = 2;

// name on the site -> [screenshot, options in CSS pixels: top = first row to keep, height = tallest crop]
const SHOTS = {
  'start-ready': ['start-ready-light', { height: 1240 }],
  'change-held': ['change-held-light'],
  'change-passed': ['change-passed-light'],
  'change-unknown': ['change-unknown-light'],
  'answer-open': ['answer-open-light'],
  'answer-changed-label': ['answer-changed-label-light'],
  'answer-not-affected': ['answer-not-affected-light'],
  'holds-busy': ['holds-busy-light'],
  'holds-empty': ['holds-empty-light'],
  'glance-held': ['glance-held-light'],
  'goods-in': ['goods-in-new-allergen-light'],
  'line-plan': ['line-plan-new-allergen-light'],
  drill: ['drill-open-light', { height: 830 }],
  'label-check': ['label-check-light', { height: 1120 }],
  'proof-check': ['label-check-proof-light', { top: 2665 }],
  matrix: ['matrix-products-light'],
  questionnaire: ['matrix-questionnaire-light'],
  statements: ['statements-light', { height: 1000 }],
  'what-if': ['statements-what-if-light', { top: 2423 }],
  audit: ['audit-light'],
  import: ['import-errors-light', { top: 752, height: 600 }],
  settings: ['settings-light', { height: 1200 }],
  results: ['results-light', { height: 1400 }],
  'demo-1-building': ['demo-1-building'],
  'demo-2-holds': ['demo-2-holds'],
  'demo-3-refused': ['demo-3-refused'],
  'demo-4-label-update': ['demo-4-label-update'],
  'demo-5-released': ['demo-5-released'],
  'demo-6-harmless': ['demo-6-harmless', { top: 850, height: 790 }],
};

const sizes = {};
for (const [name, [src, opt = {}]] of Object.entries(SHOTS)) {
  const file = `${from}${src}.png`;
  if (!existsSync(file)) throw new Error(`${src}.png is missing: run the UI end-to-end tests with MC_DPR=2 first`);
  const { width: W, height: H } = await sharp(file).metadata();
  const top = (opt.top ?? 0) * DPR;
  const height = Math.min((opt.height ?? 1e6) * DPR, H - top);
  const cut = await sharp(file).extract({ left: 0, top, width: W, height }).flatten({ background: '#fff' }).png().toBuffer();
  const { info } = await sharp(cut).trim({ threshold: 4 }).toBuffer({ resolveWithObject: true });
  const pad = 12 * DPR;
  const left = Math.max(0, -info.trimOffsetLeft - pad), y = Math.max(0, -info.trimOffsetTop - pad);
  const width = Math.min(W - left, info.width + 2 * pad), h = Math.min(height - y, info.height + 2 * pad);
  await sharp(cut).extract({ left, top: y, width, height: h }).webp({ quality: 84 }).toFile(`${to}${name}.webp`);
  sizes[name] = [Math.round(width / DPR), Math.round(h / DPR)];
}
for (const f of readdirSync(to)) if (f.endsWith('.webp') && !SHOTS[f.slice(0, -5)]) { rmSync(to + f); console.log('removed', f); }

// the width and height the pages give each image, so nothing shifts while it loads
const pages = `${root}site/src/pages/`;
for (const f of readdirSync(pages)) {
  if (!f.endsWith('.astro')) continue;
  const s = readFileSync(pages + f, 'utf8');
  const out = s
    .replace(/S\('([a-z0-9-]+)', \d+, \d+/g, (m, n) => (sizes[n] ? `S('${n}', ${sizes[n].join(', ')}` : m))
    .replace(/((?:img: '(?:\/screens\/)?|src: ')([a-z0-9-]+)(?:\.webp)?', w: )\d+(, hh?: )\d+/g, (m, a, n, b) => (sizes[n] ? `${a}${sizes[n][0]}${b}${sizes[n][1]}` : m));
  if (out !== s) writeFileSync(pages + f, out);
}
console.log(sizes);
