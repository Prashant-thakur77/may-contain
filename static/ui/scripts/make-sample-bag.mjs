// Renders the label of a delivered ingredient bag (fictional Ostrander Seasonings) to public/sample-bag.png, for
// trying the goods-in check with a camera. Its list has a part the statement on file does not.
//   node static/ui/scripts/make-sample-bag.mjs
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './chromium.mjs';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sample bag label</title><style>
  * { box-sizing: border-box; } body { margin: 0; width: 760px; height: 1000px; background: #c9b79a; font-family: Arial, 'Liberation Sans', Helvetica, sans-serif; color: #171512; }
  .label { margin: 40px; height: 920px; background: #fff; border: 3px solid #171512; padding: 30px 34px; display: flex; flex-direction: column; }
  .brand { font-weight: 700; letter-spacing: .2em; font-size: 17px; } h1 { font-size: 54px; line-height: 1; margin: 10px 0 0; }
  .meta { display: flex; justify-content: space-between; border-top: 3px solid; border-bottom: 3px solid; padding: 12px 0; margin: 22px 0 26px; font-size: 24px; font-weight: 700; }
  p { margin: 0 0 22px; font-size: 27px; line-height: 1.4; font-weight: 600; } .contains { font-weight: 800; } .foot { margin-top: auto; font-size: 19px; line-height: 1.5; }
  .note { font-size: 13px; color: #6a6258; margin-top: 12px; }
</style></head><body><div class="label">
  <div class="brand">OSTRANDER SEASONINGS</div><h1>SEASONING 44</h1>
  <div class="meta"><span>ITEM OST-644</span><span>LOT 24-1187</span></div>
  <p>INGREDIENTS: SALT, ONION POWDER, SOY SAUCE POWDER (SOYBEANS, WHEAT, SALT), GARLIC POWDER, YEAST EXTRACT.</p>
  <p class="contains">CONTAINS: SOY, WHEAT.</p>
  <div class="foot">NET WT 25 KG<br>Store in a cool, dry place.<div class="note">Sample for the May Contain goods-in check. The supplier and the product are fictional.</div></div>
</div></body></html>`;

const browser = await launchChromium();
try {
  const page = await browser.newPage({ viewport: { width: 760, height: 1000 }, deviceScaleFactor: 1.5 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: join(pub, 'sample-bag.png') });
} finally {
  await browser.close();
}
console.log('wrote public/sample-bag.png');
