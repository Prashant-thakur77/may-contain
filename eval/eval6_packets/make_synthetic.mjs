// Eval 6, synthetic set: renders the back panels of the 12 fictional Hartwell Bakehouse products and
// turns each into a simulated photo under three conditions, plus a few harder variants.
// THESE ARE SYNTHETIC RENDERS, NOT PHOTOS. They exist so the scoring tooling can be run and its
// failure modes seen before real packets are photographed (see README.md).
//   node eval/eval6_packets/make_synthetic.mjs [outDir]
// Writes <outDir>/photos/<id>.jpg and <outDir>/truth/<id>.json (default outDir: eval/eval6_packets/synthetic).
// Deterministic: every random choice comes from a PRNG seeded by the image id.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCTS, printedIngredients } from '../../src/shared/catalog.ts';
import { ean13Svg, isValidGtin } from '../../static/ui/src/scan/gtin.ts';
import { launchChromium } from '../../static/ui/scripts/chromium.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.argv[2] ?? join(here, 'synthetic'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const SUBTITLE = { Cookies: 'Baked cookies', Crackers: 'Baked crackers', Bars: 'Baked oat bars' };

/** One A5 back panel, in the style of the sample card. `ingPt` is the ingredient type size. */
function panelHtml(p, { ingPt = 11, containsPt = 12 } = {}) {
  const barcode = ean13Svg(p.gtin, { module: 2.2, height: 110 });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; } html, body { margin: 0; padding: 0; }
  body { width: 148mm; height: 210mm; font-family: Arial, 'Liberation Sans', Helvetica, sans-serif; color: #1b1b1b; }
  .card { width: 148mm; height: 210mm; padding: 9mm 10mm 8mm; display: flex; flex-direction: column; background: #f7f1e6; }
  .band { padding-bottom: 4mm; border-bottom: 1.2mm solid #8a4f2a; }
  .brand { font-size: 9pt; letter-spacing: 0.28em; font-weight: 700; color: #8a4f2a; }
  .name { font-size: 20pt; font-weight: 800; margin-top: 1.5mm; color: #3b2314; }
  .sub { font-size: 9.5pt; color: #6b4a33; margin-top: 1mm; }
  .panel { margin-top: 6mm; border: 0.5mm solid #1b1b1b; background: #fff; padding: 3.2mm 3.6mm 3.6mm; }
  .ingredients { font-size: ${ingPt}pt; line-height: 1.32; margin: 0; font-weight: 600; }
  .rule { border-top: 0.3mm solid #1b1b1b; margin: 2.6mm 0 2.2mm; }
  .contains { font-size: ${containsPt}pt; font-weight: 800; margin: 0; }
  .store { margin-top: 5mm; font-size: 9.5pt; line-height: 1.45; color: #3b2314; }
  .foot { margin-top: auto; display: flex; align-items: flex-end; justify-content: space-between; gap: 6mm; }
  .facts { font-size: 10.5pt; line-height: 1.5; }
  .bc { background: #fff; padding: 2mm 2mm 1mm; } .bc svg { display: block; width: 50mm; height: auto; }
  .note { margin-top: 3mm; font-size: 7pt; color: #7a6a5c; }
</style></head><body><div class="card">
  <div class="band"><div class="brand">HARTWELL BAKEHOUSE</div><div class="name">${esc(p.name)}</div><div class="sub">${SUBTITLE[p.line] ?? ''}</div></div>
  <section class="panel"><p class="ingredients">${esc(printedIngredients(p))}</p><div class="rule"></div><p class="contains">${esc(p.contains)}</p></section>
  <p class="store">Store in a cool, dry place. Once opened, keep in an airtight container.</p>
  <div class="foot"><div class="facts"><div><strong>NET WT 8 OZ (227g)</strong></div><div>Label version ${p.labelVersion}</div></div><div class="bc">${barcode}</div></div>
  <div class="note">Fictional product. Synthetic render for testing.</div>
</div></body></html>`;
}

// The image operations run in the page, on a canvas. Everything here is plain browser JS.
const PAGE_OPS = String.raw`
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
async function loadImg(url) { const i = new Image(); i.src = url; await i.decode(); return i; }

window.__compose = async ({ cardUrl, id, op, W, H }) => {
  const r = rng(hash(id));
  const img = await loadImg(cardUrl);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const g = out.getContext('2d');
  // a plain table top
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#6d6458'); bg.addColorStop(1, '#4e473f');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const cw = W * (0.84 + 0.04 * r()); const ch = cw * img.height / img.width;
  const cx = W / 2 + (r() - 0.5) * W * 0.03, cy = H / 2 + (r() - 0.5) * H * 0.03;
  const angle = (r() - 0.5) * (Math.PI / 180) * 3; // within ±1.5 degrees

  if (op.kind === 'curved') {
    // the packet wraps round a vertical cylinder: columns compress toward the edges, text lines bow,
    // and the sides fall into shade
    const alpha = (op.wrapDeg ?? 62) * Math.PI / 180;
    const bow = op.bow ?? 0.022 * ch;
    const tmp = document.createElement('canvas'); tmp.width = Math.ceil(cw) + 2; tmp.height = Math.ceil(ch + 2 * bow) + 2;
    const t = tmp.getContext('2d');
    for (let x = 0; x < cw; x++) {
      const s = (x + 0.5) / cw * 2 - 1;
      const th = Math.asin(s * Math.sin(alpha));
      const u = (th / alpha + 1) / 2;
      const sx = Math.min(img.width - 1, Math.max(0, Math.floor(u * img.width)));
      const dy = bow * (1 - Math.cos(th)) / (1 - Math.cos(alpha));
      t.drawImage(img, sx, 0, 1, img.height, x, bow + dy, 1, ch);
      const shade = 0.5 + 0.5 * Math.cos(th);
      t.fillStyle = 'rgba(0,0,0,' + (1 - shade).toFixed(3) + ')';
      t.fillRect(x, bow + dy, 1, ch);
      if (op.glare) {
        // a specular band from a glossy film: bright, narrow, centred at the glare angle
        const d = (th - op.glare.atDeg * Math.PI / 180) / (op.glare.widthDeg * Math.PI / 180);
        const a = op.glare.peak * Math.exp(-d * d);
        if (a > 0.01) { t.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; t.fillRect(x, bow + dy, 1, ch); }
      }
    }
    g.save(); g.translate(cx, cy); g.rotate(angle); g.drawImage(tmp, -cw / 2, -ch / 2 - bow); g.restore();
  } else {
    g.save(); g.translate(cx, cy); g.rotate(angle);
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 18; g.drawImage(img, -cw / 2, -ch / 2, cw, ch); g.restore();
  }

  // camera: optional darkening + blur, then sensor noise
  let src = out;
  if (op.dark || op.blur) {
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const g2 = c2.getContext('2d');
    g2.filter = [op.dark ? 'brightness(' + op.dark + ') contrast(0.85)' : '', op.blur ? 'blur(' + op.blur + 'px)' : ''].join(' ').trim();
    g2.drawImage(out, 0, 0); src = c2;
  }
  const sg = src.getContext('2d');
  const d = sg.getImageData(0, 0, W, H); const p = d.data; const sigma = op.noise ?? 3;
  for (let i = 0; i < p.length; i += 4) {
    const l = gauss(r) * sigma;
    p[i] = p[i] + l + gauss(r) * sigma * 0.4; p[i + 1] = p[i + 1] + l + gauss(r) * sigma * 0.4; p[i + 2] = p[i + 2] + l + gauss(r) * sigma * 0.4;
  }
  sg.putImageData(d, 0, 0);
  return src.toDataURL('image/jpeg', 0.88).split(',')[1];
};
`;

// Conditions. `condition` is the manifest field (flat | curved | low_light); `variant` marks the harder ones.
const CONDITIONS = [
  { condition: 'flat', variant: 'standard', op: { kind: 'flat', noise: 3 } },
  { condition: 'curved', variant: 'standard', op: { kind: 'curved', wrapDeg: 62, noise: 3 } },
  { condition: 'low_light', variant: 'standard', op: { kind: 'flat', dark: 0.33, blur: 1.1, noise: 11 } },
];
// Harder variants on four products each
const HARD = [
  { condition: 'flat', variant: 'tiny_font', ingPt: 6, containsPt: 6.5, op: { kind: 'flat', noise: 3 }, products: ['prd-harvest', 'prd-choco', 'prd-caesar', 'prd-cheddar'] },
  { condition: 'curved', variant: 'glossy_band', op: { kind: 'curved', wrapDeg: 62, noise: 3, glare: { atDeg: 12, widthDeg: 7, peak: 0.9 } }, products: ['prd-harvest', 'prd-seasalt', 'prd-cocoa', 'prd-ginger'] },
];

async function main() {
  for (const p of PRODUCTS) if (!isValidGtin(p.gtin)) throw new Error(`invalid GTIN ${p.gtin}`);
  await rm(join(outDir, 'photos'), { recursive: true, force: true });
  await rm(join(outDir, 'truth'), { recursive: true, force: true });
  await mkdir(join(outDir, 'photos'), { recursive: true });
  await mkdir(join(outDir, 'truth'), { recursive: true });

  const jobs = [];
  for (const p of PRODUCTS) for (const c of CONDITIONS) jobs.push({ p, c, ingPt: 11, containsPt: 12 });
  for (const h of HARD) for (const pid of h.products) jobs.push({ p: PRODUCTS.find((x) => x.id === pid), c: h, ingPt: h.ingPt ?? 11, containsPt: h.containsPt ?? 12 });

  const browser = await launchChromium();
  try {
    const card = await browser.newPage({ viewport: { width: 559, height: 794 }, deviceScaleFactor: 2 });
    const work = await browser.newPage();
    await work.setContent('<!doctype html><html><body></body></html>');
    await work.addScriptTag({ content: PAGE_OPS });
    for (const { p, c, ingPt, containsPt } of jobs) {
      const id = `${p.id.replace(/^prd-/, '')}_${c.condition}${c.variant === 'standard' ? '' : '_' + c.variant}`;
      await card.setContent(panelHtml(p, { ingPt, containsPt }), { waitUntil: 'load' });
      const png = await card.screenshot({ type: 'png' });
      const cardUrl = `data:image/png;base64,${png.toString('base64')}`;
      const b64 = await work.evaluate((a) => window.__compose(a), { cardUrl, id, op: c.op, W: 1500, H: 2000 });
      await writeFile(join(outDir, 'photos', `${id}.jpg`), Buffer.from(b64, 'base64'));
      const truth = {
        id,
        gtin: p.gtin,
        ingredients: printedIngredients(p),
        contains: p.contains,
        condition: c.condition,
        variant: c.variant,
        synthetic: true,
        notes: `SYNTHETIC render of the fictional ${p.name} back panel (ingredient type ${ingPt} pt on A5), not a photo.`,
      };
      await writeFile(join(outDir, 'truth', `${id}.json`), JSON.stringify(truth, null, 1) + '\n');
      console.log('wrote', id);
    }
  } finally {
    await browser.close();
  }
  console.log(`${jobs.length} synthetic images in ${outDir}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
