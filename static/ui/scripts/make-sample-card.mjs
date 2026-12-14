// Renders the A5 sample card (a Hartwell Harvest Crunch Cookies packet back panel with the OLD
// label) to public/sample-card.pdf and public/sample-card.png, using Playwright's Chromium.
//   node static/ui/scripts/make-sample-card.mjs
// Hartwell Bakehouse is fictional; the GTIN is in the GS1 "20" restricted-circulation range.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCTS, printedIngredients } from '../../../src/shared/catalog.ts';
import { ean13Svg, isValidGtin } from '../src/scan/gtin.ts';
import { launchChromium } from './chromium.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', 'public');

const product = PRODUCTS.find((p) => p.id === 'prd-harvest');
if (!product) throw new Error('prd-harvest missing from catalog');
if (!isValidGtin(product.gtin)) throw new Error(`invalid GTIN ${product.gtin}`);

const ingredients = printedIngredients(product);
const contains = product.contains; // the label as printed before the peanut change
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function cardHtml() {
  const barcode = ean13Svg(product.gtin, { module: 2.2, height: 120 });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Sample card: ${esc(product.name)}</title>
<style>
  @page { size: A5; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { width: 148mm; height: 210mm; font-family: Arial, 'Liberation Sans', Helvetica, sans-serif; color: #1b1b1b; background: #fff; }
  .card { position: relative; width: 148mm; height: 210mm; padding: 9mm 10mm 8mm; display: flex; flex-direction: column; background: #fbf6ec; }
  .band { display: flex; align-items: center; gap: 5mm; padding-bottom: 4mm; border-bottom: 1.2mm solid #b5652b; }
  .brand { font-size: 9.5pt; letter-spacing: 0.28em; font-weight: 700; color: #b5652b; }
  .name { font-size: 22pt; font-weight: 800; line-height: 1.05; margin-top: 1.5mm; color: #3b2314; }
  .sub { font-size: 9.5pt; color: #6b4a33; margin-top: 1.2mm; }
  .art { flex: 0 0 auto; }
  .panel { margin-top: 6mm; border: 0.6mm solid #1b1b1b; background: #fff; padding: 3.6mm 4mm 4mm; }
  .panel h2 { margin: 0 0 2mm; font-size: 10pt; letter-spacing: 0.12em; border-bottom: 0.35mm solid #1b1b1b; padding-bottom: 1.5mm; }
  .ingredients { font-size: 15pt; line-height: 1.36; margin: 0; font-weight: 600; letter-spacing: 0.01em; }
  .rule { border-top: 0.35mm solid #1b1b1b; margin: 3mm 0 2.6mm; }
  .contains { font-size: 17pt; font-weight: 800; margin: 0; letter-spacing: 0.02em; }
  .store { margin-top: 5mm; font-size: 10.5pt; line-height: 1.45; color: #3b2314; }
  .foot { margin-top: auto; display: flex; align-items: flex-end; justify-content: space-between; gap: 6mm; }
  .facts { font-size: 11pt; line-height: 1.5; }
  .facts strong { font-size: 13pt; }
  .bc { background: #fff; padding: 2mm 2mm 1mm; }
  .bc svg { display: block; width: 52mm; height: auto; }
  .note { margin-top: 4mm; font-size: 7.5pt; color: #7a6a5c; }
</style></head>
<body><div class="card">
  <div class="band">
    <svg class="art" width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="48" r="44" fill="#e9b872"/>
      <circle cx="48" cy="48" r="44" fill="none" stroke="#c98d45" stroke-width="4"/>
      <circle cx="30" cy="34" r="6" fill="#8a5a2b"/><circle cx="58" cy="28" r="5" fill="#8a5a2b"/>
      <circle cx="66" cy="56" r="7" fill="#8a5a2b"/><circle cx="38" cy="64" r="6" fill="#8a5a2b"/>
      <ellipse cx="50" cy="46" rx="6" ry="3.5" fill="#f6dfb5" transform="rotate(-25 50 46)"/>
      <ellipse cx="24" cy="54" rx="5" ry="3" fill="#f6dfb5" transform="rotate(20 24 54)"/>
      <ellipse cx="70" cy="38" rx="5" ry="3" fill="#f6dfb5" transform="rotate(35 70 38)"/>
    </svg>
    <div>
      <div class="brand">HARTWELL BAKEHOUSE</div>
      <div class="name">${esc(product.name)}</div>
      <div class="sub">Oat cookies with roasted crunch pieces</div>
    </div>
  </div>
  <section class="panel" aria-label="Ingredient panel">
    <h2>INGREDIENT PANEL</h2>
    <p class="ingredients">${esc(ingredients)}</p>
    <div class="rule"></div>
    <p class="contains">${esc(contains)}</p>
  </section>
  <p class="store">Store in a cool, dry place. Once opened, keep in an airtight container and enjoy within 5 days.</p>
  <div class="foot">
    <div class="facts">
      <div><strong>NET WT 10 OZ (283g)</strong></div>
      <div>Baked by Hartwell Bakehouse</div>
      <div>Label version ${product.labelVersion}</div>
    </div>
    <div class="bc">${barcode}</div>
  </div>
  <div class="note">Sample card for the May Contain packet check. Hartwell Bakehouse and this product are fictional.</div>
</div></body></html>`;
}

async function main() {
  await mkdir(pub, { recursive: true });
  const html = cardHtml();
  const browser = await launchChromium();
  try {
    // 148 x 210 mm at 96 CSS px per inch is 559 x 794; scale 2.5 gives ~240 dpi for the PNG
    const page = await browser.newPage({ viewport: { width: 559, height: 794 }, deviceScaleFactor: 2.5 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.pdf({ path: join(pub, 'sample-card.pdf'), format: 'A5', printBackground: true, preferCSSPageSize: true });
    await page.screenshot({ path: join(pub, 'sample-card.png'), fullPage: false });
  } finally {
    await browser.close();
  }
  console.log('wrote public/sample-card.pdf and public/sample-card.png');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
