// End-to-end packet check on the sample card, through the standalone harness (src/scan/harness).
// Self-contained: starts its own Vite server and its own Chromium (the fake-camera run needs
// launch flags), so it does not depend on the app's router or playwright config.
//   npx playwright test tests/scan.spec.ts
import { expect, test, type Browser, type BrowserContext } from '@playwright/test';
import react from '@vitejs/plugin-react';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';
import { launchChromium } from '../scripts/chromium.mjs';
import { writeCardY4m } from './fixtures/scan/y4m';

const ui = join(dirname(fileURLToPath(import.meta.url)), '..');
const CARD = join(ui, 'public', 'sample-card.png');

let server: ViteDevServer;
let base: string;
let tmp: string;
const browsers: Browser[] = [];

test.describe.configure({ mode: 'serial' });
test.setTimeout(300_000);

test.beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'mc-scan-'));
  server = await createServer({
    root: ui,
    configFile: false,
    plugins: [react()],
    resolve: { alias: { '@shared': join(ui, '..', '..', 'src', 'shared') } },
    server: { host: '127.0.0.1', port: 5390 + Math.floor(Math.random() * 400), strictPort: false },
    logLevel: 'error',
  });
  await server.listen();
  base = server.resolvedUrls!.local[0]!;
});

test.afterAll(async () => {
  for (const b of browsers) await b.close().catch(() => undefined);
  await server?.close();
  if (tmp) await rm(tmp, { recursive: true, force: true });
});

async function launch(args: string[] = []): Promise<Browser> {
  const b = await launchChromium({ args });
  browsers.push(b);
  return b;
}

/** Every request must stay on our own origin (or be blob:/data:). */
function watchExternal(context: BrowserContext): string[] {
  const external: string[] = [];
  const own = new URL(base).host;
  context.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol === 'blob:' || u.protocol === 'data:') return;
    if (u.host !== own) external.push(r.url());
  });
  return external;
}

const harness = (q: string) => `${base}src/scan/harness/index.html?${q}`;

test('upload the sample card photo: PEANUT not declared after the recipe change', async () => {
  const browser = await launch();
  const context = await browser.newContext({ viewport: { width: 900, height: 1100 } });
  const external = watchExternal(context);
  const page = await context.newPage();
  await page.goto(harness('recipe=new'));

  const t0 = Date.now();
  await page.getByTestId('photo-input').setInputFiles(CARD);
  await expect(page.getByTestId('missing-label')).toHaveText('PEANUT — not declared', { timeout: 240_000 });
  const total = Date.now() - t0;
  const root = page.getByTestId('scan-page');
  const ocrMs = Number(await root.getAttribute('data-ocr-ms'));
  console.log(`[scan] upload path: OCR ${ocrMs} ms (recognize only), total ${total} ms including engine load and barcode`);

  await expect(root).toHaveAttribute('data-gtin', '2004011000118');
  await expect(page.getByTestId('verdict-title')).toHaveText('Not declared: PEANUT');
  await expect(page.getByTestId('verdict-sheet')).toContainText('PEANUT: in the new recipe, not on this packet');
  expect(await page.getByTestId('missing-label').count()).toBe(1);

  await page.getByRole('checkbox', { name: /Save photo/ }).check();
  await page.getByTestId('report').click();
  await expect(page.getByTestId('report-status')).toContainText('Reported on LP-1');
  const saved = await page.evaluate(() => window.__mcSaved ?? []);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ gtin: '2004011000118', issueKey: 'LP-1' });
  expect(saved[0]!.photoKey).toMatch(/^photos\//);
  expect(saved[0]!.ocrText).toContain('CONTAINS: WHEAT, MILK, SOY');
  expect(saved[0]!.result).toMatchObject({ verdict: 'missing', missing: ['peanut'] });

  expect(external, 'no external fetches').toEqual([]);
  await context.close();
});

test('upload the sample card with the old recipe: Match', async () => {
  const browser = await launch();
  const context = await browser.newContext({ viewport: { width: 900, height: 1100 } });
  const page = await context.newPage();
  await page.goto(harness('recipe=old'));
  await page.getByTestId('photo-input').setInputFiles(CARD);
  await expect(page.getByTestId('verdict-title')).toHaveText('Match', { timeout: 240_000 });
  await expect(page.getByTestId('match-label')).toBeVisible();
  await context.close();
});

test('paste text for a product that is not Hartwell: text-only check', async () => {
  const browser = await launch();
  const context = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const page = await context.newPage();
  await page.goto(harness('gtin=0036000291452'));
  await expect(page.getByTestId('not-hartwell')).toBeVisible();
  await page.getByRole('button', { name: 'Check the text only' }).click();
  await page.getByRole('button', { name: 'Paste text' }).click();
  await page.getByLabel(/Ingredient panel text/).fill('Ingredients: oats, roasted peanuts, sugar, whey. Contains: milk.');
  await page.getByRole('button', { name: 'Check this text' }).click();
  await expect(page.getByTestId('verdict-title')).toHaveText('Not declared: PEANUT');
  await expect(page.getByTestId('verdict-sheet')).toContainText('Text only (not a Hartwell product)');
  await context.close();
});

test('fake camera showing the sample card: barcode read, then PEANUT not declared', async () => {
  // 1) build the fake camera clip from the PNG (portrait, like a phone held upright)
  const decoder = await launch();
  const dp = await decoder.newPage();
  await dp.goto(`${base}sample-card.png`);
  const y4m = join(tmp, 'sample-card.y4m');
  await writeCardY4m(dp, `${base}sample-card.png`, y4m, { width: 1080, height: 1520, cardWidth: 0.8, frames: 2 });
  await dp.close();

  // 2) a browser whose camera is that clip
  const browser = await launch([
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-video-capture=${y4m}`,
  ]);
  const context = await browser.newContext({ viewport: { width: 412, height: 860 }, permissions: ['camera'] });
  const external = watchExternal(context);
  const page = await context.newPage();
  await page.goto(harness('recipe=new&job=LP-1'));

  const t0 = Date.now();
  await page.getByTestId('start-camera').click();
  const root = page.getByTestId('scan-page');
  await expect(root).toHaveAttribute('data-gtin', '2004011000118', { timeout: 60_000 });
  const tBarcode = Date.now() - t0;
  await expect(root).toHaveAttribute('data-barcode-engine', /zxing|native/);
  await expect(page.getByTestId('product')).toContainText('Harvest Crunch Cookies');
  await expect(page.getByTestId('missing-label')).toHaveText('PEANUT — not declared', { timeout: 240_000 });
  const total = Date.now() - t0;
  const ocrMs = Number(await root.getAttribute('data-ocr-ms'));
  console.log(
    `[scan] fake camera: barcode after ${tBarcode} ms (${await root.getAttribute('data-barcode-engine')}), OCR ${ocrMs} ms, verdict after ${total} ms`,
  );
  await expect(page.getByTestId('verdict-title')).toHaveText('Not declared: PEANUT');

  // the label stays on the packet while re-tracking runs (every 500 ms)
  const box1 = await page.getByTestId('missing-label').boundingBox();
  await page.waitForTimeout(1500);
  const box2 = await page.getByTestId('missing-label').boundingBox();
  expect(box1 && box2).toBeTruthy();
  expect(Math.abs(box1!.y - box2!.y)).toBeLessThan(12);
  // the label sits inside the video stage
  const stage = await page.locator('.mc-scan-stage').boundingBox();
  expect(box2!.y).toBeGreaterThan(stage!.y);
  expect(box2!.y + box2!.height).toBeLessThan(stage!.y + stage!.height);

  expect(external, 'no external fetches').toEqual([]);
  await context.close();
});
