// Eval 8: the packet check on real packet photos (Open Food Facts), in headless Chromium.
//   node eval/eval8_real_photos_fetch.mjs      # once: download the listed photos to eval/cache/off_photos/
//   node eval/eval8_real_photos.mjs [--only <barcode,...>]
// Each photo goes through the packet check's own upload path (canvasFromFile -> barcodeFromCanvas ->
// ocrRegion(whole photo) -> readingFromOcr -> computeVerdict; see eval6_packets/runner/runner.ts). The
// allergens the page would show (printed list plus CONTAINS line) are compared with the reference: the
// rules engine on the ingredients text a contributor typed for the same product.
// Writes eval/results/eval8_real_photos.json and .md. Manual notes on misses come from
// eval/data/eval8_review.json (written after looking at each photo; they never change the counts).
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchChromium } from '../static/ui/scripts/chromium.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const LIST = join(here, 'data', 'eval8_photos.json');
const REVIEW = join(here, 'data', 'eval8_review.json');
const CACHE = join(here, 'cache', 'off_photos');
const OUT = join(here, 'results', 'eval8_real_photos.json');
const runnerDir = join(here, 'eval6_packets', 'runner');

const onlyArg = process.argv.indexOf('--only');
const only = onlyArg >= 0 ? new Set(process.argv[onlyArg + 1].split(',')) : null;

const words = (s) => (s.toUpperCase().match(/[A-Z]{2,}/g) ?? []);
function lev(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return dp[b.length];
}

/** The verdict title the page shows for an uploaded photo with no barcode read (ScanPage VerdictSheet). */
function pageTitle(v, barcode) {
  if (v.kind === 'unreadable') return "Can't read clearly. Try flatter or brighter";
  if (v.kind !== 'text-only') return v.kind;
  if (v.missing.length) return `Not declared: ${v.missing.map((a) => a.toUpperCase()).join(', ')}`;
  if (!v.declared) return 'No CONTAINS line found';
  return barcode ? 'Printed list and CONTAINS line agree (text only)' : 'Not checked against the recipe: no barcode read';
}

/** Why an allergen in the typed text is not among the photo's allergens (automatic first guess). */
function missReason(row, allergen) {
  const ev = (row.reference_evidence[allergen] ?? []).filter((e) => !e.startsWith('('));
  const terms = ev.length ? ev : [allergen];
  const cleaned = row.ocr.cleaned;
  const has = (text, term) => new RegExp(`(?<![A-Z])${term.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![A-Z])`).test(text);
  for (const t of terms) {
    if (has(row.ocr.precautionary ?? '', t)) return { tag: 'read_as_may_contain', detail: `"${t}" was read but landed in the may-contain sentence` };
    if (has(row.ocr.ingredients, t)) return { tag: 'in_list_not_matched', detail: `"${t}" is in the list read from the photo` };
    if (has(cleaned, t)) return { tag: 'cut_from_panel', detail: `"${t}" was read, but the panel cut (INGREDIENTS to the first full stop or CONTAINS sentence) left it out` };
  }
  // a near miss: an OCR word within 2 edits of an evidence word
  const ocrWords = words(cleaned);
  for (const t of terms) {
    for (const tw of words(t)) {
      if (tw.length < 4) continue;
      const near = ocrWords.find((w) => Math.abs(w.length - tw.length) <= 2 && lev(w, tw) <= 2);
      if (near) return { tag: 'ocr_misread', detail: `"${tw}" read as "${near}"` };
    }
  }
  return { tag: 'not_read', detail: `none of ${terms.map((t) => `"${t}"`).join(', ')} found in the OCR text` };
}

function extraReason(row, allergen) {
  const ev = row.photo_evidence[allergen] ?? [];
  const typed = row.typed.toUpperCase();
  const inTyped = ev.filter((e) => typed.includes(e.toUpperCase()));
  if (!ev.length) return { tag: 'contains_line_only', detail: 'declared on the CONTAINS line read from the photo, not found in the typed list' };
  if (inTyped.length) return { tag: 'typed_not_counted', detail: `"${inTyped[0]}" is in the typed text, but the rules did not count it there (a may-contain sentence, or an exempt refined oil)` };
  return { tag: 'not_in_typed', detail: `photo list matched ${ev.map((e) => `"${e}"`).join(', ')}, which is not in the typed text` };
}

function summarise(rows, reviewOf) {
  const shown = rows.filter((r) => r.shown);
  const unsafe = shown.filter((r) => r.missed.length > 0);
  // a miss blamed (by eye, in eval8_review.json) on the typed text or on the rules engine's reading of it
  const notPhoto = (r) => r.missed.length > 0 && r.missed.every((a) => ['typed_text_wrong', 'reference_wrong'].includes(reviewOf(r.code, a)?.verdict));
  return {
    photos: rows.length,
    verdict_shown: shown.length,
    grey_no_verdict: rows.length - shown.length,
    shown_exact_match: shown.filter((r) => r.exact).length,
    shown_with_missed_allergen: unsafe.length,
    missed_allergens: unsafe.reduce((n, r) => n + r.missed.length, 0),
    shown_with_missed_allergen_excluding_reference_errors: unsafe.filter((r) => !notPhoto(r)).length,
    shown_with_missed_allergen_reference_errors: unsafe.filter(notPhoto).length,
    shown_with_extra_allergen: shown.filter((r) => r.extra.length > 0).length,
    extra_allergens: shown.reduce((n, r) => n + r.extra.length, 0),
    reference_allergens_in_shown: shown.reduce((n, r) => n + r.reference.length, 0),
    reference_allergens_found_in_shown: shown.reduce((n, r) => n + r.reference.filter((a) => r.photo.includes(a)).length, 0),
    barcode_read: rows.filter((r) => r.barcode).length,
    ms_median: [...rows.map((r) => r.ms)].sort((a, b) => a - b)[Math.floor(rows.length / 2)],
  };
}

const names = (xs) => (xs?.length ? xs.join(', ') : 'none');
const clip = (s, n = 400) => (s.length > n ? s.slice(0, n) + ' …' : s);

function markdown(r) {
  const s = r.summary;
  const L = [];
  L.push('# Eval 8: packet check on real packet photos', '');
  L.push(`Photos: ${s.photos} selected ingredient photos of real packets from Open Food Facts, taken by contributors (selection rule in \`eval/data/eval8_photos.json\`, chosen ${r.selected_at}). Run ${r.run_at}. ${r.engine}.`, '');
  L.push('Reference: the rules engine (US market) on the ingredients text a contributor typed for the same product (list plus Contains statement; "may contain" wording left out). Photo: the allergens the packet check would show for this photo (the printed list plus the CONTAINS line, text-only, because these products are not in the catalog).', '');
  L.push('## Results', '');
  L.push('| Measure | Count |', '| --- | --- |');
  L.push(`| Photos tested | ${s.photos} |`);
  L.push(`| Verdict shown (passed the confidence gate) | ${s.verdict_shown} |`);
  L.push(`| No verdict: "Can't read clearly" (grey) | ${s.grey_no_verdict} |`);
  L.push(`| Verdict shown, allergens exactly as in the typed text | ${s.shown_exact_match} of ${s.verdict_shown} |`);
  L.push(`| **Unsafe**: verdict shown but an allergen in the typed text is missing | **${s.shown_with_missed_allergen}** of ${s.verdict_shown} (${s.missed_allergens} allergens) |`);
  L.push(`| Unsafe, leaving out misses where the reference, not the photo reading, is wrong (checked by eye) | ${s.shown_with_missed_allergen_excluding_reference_errors} (${s.shown_with_missed_allergen_reference_errors} left out) |`);
  L.push(`| Verdict shown with an extra allergen not in the typed text | ${s.shown_with_extra_allergen} (${s.extra_allergens} allergens) |`);
  L.push(`| Allergens in the typed text found on the photo, across shown verdicts | ${s.reference_allergens_found_in_shown} of ${s.reference_allergens_in_shown} |`);
  L.push(`| Barcode read from the ingredients photo (rarely in frame) | ${s.barcode_read} |`);
  L.push(`| Median time per photo (desktop, headless) | ${(s.ms_median / 1000).toFixed(1)} s |`);
  L.push('');
  L.push('## Every miss (verdict shown, allergen missing)', '');
  const misses = r.rows.filter((x) => x.shown && x.missed.length);
  if (!misses.length) L.push('None.', '');
  for (const x of misses) {
    for (const m of x.miss_reasons) {
      const rv = m.review;
      L.push(`- **${x.code}** (page showed "${x.page_title}", allergens: ${names(x.photo)}): missed **${m.allergen}**. Automatic: ${m.tag} (${m.detail}).${rv ? ` Review: ${rv.verdict.replace(/_/g, ' ')}. ${rv.note}` : ''}`);
    }
  }
  L.push('', '## Extra allergens (verdict shown, allergen not in the typed text)', '');
  const extras = r.rows.filter((x) => x.shown && x.extra.length);
  if (!extras.length) L.push('None.', '');
  for (const x of extras) for (const m of x.extra_reasons) L.push(`- **${x.code}**: extra **${m.allergen}**. ${m.tag} (${m.detail}).${m.review ? ` Review: ${m.review.verdict.replace(/_/g, ' ')}. ${m.review.note}` : ''}`);
  L.push('', '## Grey (no verdict)', '');
  const grey = r.rows.filter((x) => !x.shown);
  const byReason = {};
  for (const x of grey) (byReason[x.gate.reason?.replace(/\d+/g, 'N') ?? 'other'] ??= []).push(x.code);
  L.push('By the gate\'s reason:', '');
  for (const [k, ids] of Object.entries(byReason)) L.push(`- ${k}: ${ids.length} (${ids.join(', ')})`);
  if (r.grey_review) {
    L.push('', 'By what is in the photo (sorted by eye, eval/data/eval8_review.json):', '');
    for (const [k, label] of Object.entries(r.grey_review.categories)) {
      const ids = grey.filter((x) => r.grey_review.by_code[x.code]?.category === k);
      if (!ids.length) continue;
      L.push(`- ${label}: ${ids.length}`);
      for (const x of ids) L.push(`  - ${x.code}: ${r.grey_review.by_code[x.code].note}`);
    }
  }
  L.push('', '## Every photo', '');
  L.push('| Barcode | Image px | Gate (conf / known) | Page title | Typed text allergens | Photo allergens | Missed | Extra | CER vs typed |');
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const x of r.rows) {
    L.push(`| ${x.code} | ${x.image.width}x${x.image.height} | ${x.gate.ok ? 'pass' : 'refused'} (${x.gate.meanConfidence} / ${x.gate.knownRatio}) | ${x.shown ? x.page_title : 'grey: ' + x.page_title} | ${names(x.reference)} | ${x.shown ? names(x.photo) : '–'} | ${x.shown ? names(x.missed) : '–'} | ${x.shown ? names(x.extra) : '–'} | ${x.ocr.cer_vs_typed ?? '–'} |`);
  }
  L.push('', '## OCR text next to the typed text, for every miss', '');
  for (const x of misses) {
    L.push(`### ${x.code}`, '', `Typed: ${clip(x.typed, 600)}`, '', `Read from the photo (panel): ${clip(x.ocr.panel, 600)}`, '');
  }
  L.push('## Method and limits', '');
  for (const m of r.method) L.push(`- ${m}`);
  L.push('');
  return L.join('\n');
}

async function main() {
  const list = JSON.parse(await readFile(LIST, 'utf8'));
  const review = existsSync(REVIEW) ? JSON.parse(await readFile(REVIEW, 'utf8')) : { misses: {}, extras: {} };
  const reviewOf = (code, a) => review.misses?.[`${code}:${a}`] ?? null;
  const items = list.photos.filter((p) => !only || only.has(p.code));
  const missing = items.filter((p) => !existsSync(join(CACHE, `${p.code}.jpg`)) || !existsSync(join(CACHE, `${p.code}.json`)));
  if (missing.length) throw new Error(`${missing.length} photos not downloaded: run node eval/eval8_real_photos_fetch.mjs`);

  const server = await createServer({
    root: runnerDir,
    configFile: false,
    publicDir: join(repo, 'static', 'ui', 'public'),
    resolve: { alias: { '@shared': join(repo, 'src', 'shared') } },
    server: { host: '127.0.0.1', port: 6100 + Math.floor(Math.random() * 300), strictPort: false, fs: { allow: [repo] }, hmr: false, watch: null },
    optimizeDeps: { include: ['tesseract.js', 'zxing-wasm/reader', '@may-contain/rules'] },
    logLevel: 'error',
  });
  await server.listen();
  const base = server.resolvedUrls.local[0];
  const browser = await launchChromium();
  const rows = [];
  let ocrMode = null;
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error('[page]', e.message));
    await page.goto(`${base}index.html`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 120_000 });
    ({ ocrMode } = await page.evaluate(() => window.__warm()));
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 120_000 });
    let n = 0;
    for (const p of items) {
      n += 1;
      const b64 = (await readFile(join(CACHE, `${p.code}.jpg`))).toString('base64');
      const typed = JSON.parse(await readFile(join(CACHE, `${p.code}.json`), 'utf8')).ingredients_text_en;
      const row = await page.evaluate((a) => window.__evalAllergens(a), { b64, mime: 'image/jpeg', typed });
      const out = { code: p.code, countries: p.countries, image_url: p.image_url, typed, ...row, page_title: pageTitle(row.verdict, row.barcode) };
      out.miss_reasons = row.missed.map((a) => ({ allergen: a, ...missReason(out, a), review: reviewOf(p.code, a) }));
      out.extra_reasons = row.extra.map((a) => ({ allergen: a, ...extraReason(out, a), review: review.extras?.[`${p.code}:${a}`] ?? null }));
      rows.push(out);
      console.log(`${String(n).padStart(3)}/${items.length} ${p.code.padEnd(14)} ${row.shown ? 'shown' : 'GREY '} ref ${names(row.reference).padEnd(30)} photo ${row.shown ? names(row.photo) : '-'}${row.missed.length ? '  MISSED ' + row.missed.join(',') : ''}${row.extra.length ? '  extra ' + row.extra.join(',') : ''}`);
    }
  } finally {
    await browser.close();
    await server.close();
  }
  if (only) return;
  const committed = rows.map((r) => (r.shown && (r.missed.length || r.extra.length) ? r : { ...r, typed: undefined, reference_split: undefined }));
  const result = {
    eval: 'Eval 8: packet check on real packet photos',
    kind: 'real',
    selected_at: list.selected_at,
    run_at: new Date().toISOString(),
    engine: `headless Chromium (Playwright), tesseract.js ${ocrMode ?? 'unknown'} mode with the app's settings, barcode as in the app`,
    method: [
      'Photos: the full-size selected English ingredients image of each product on Open Food Facts (the crop a contributor chose from their own photo). Not stored in this repository; eval/eval8_real_photos_fetch.mjs downloads them from the URLs in eval/data/eval8_photos.json.',
      'Photo path: the packet check upload path on the whole image (canvasFromFile, barcodeFromCanvas, ocrRegion, readingFromOcr with the confidence gate and panel cut, computeVerdict without a catalog match).',
      'Verdict shown: the confidence gate passed, so the page lists the allergens it read. Grey: the gate refused ("Can\'t read clearly"), no allergen verdict.',
      'Photo allergens: the allergens the rules found in the printed list read from the photo, plus those on the CONTAINS line read from it.',
      'Reference allergens: the rules engine on the typed text after the same cleaning (list plus Contains statement; not "may contain" wording), US market.',
      'Unsafe: a verdict was shown and an allergen in the reference is not among the photo allergens. Extra: the reverse.',
      'The typed text is written by volunteers and can be out of date or wrong, and the rules engine can misread it (the reference is the engine\'s reading, not a hand count). Each miss and extra was checked against the photo by eye (eval/data/eval8_review.json). Misses blamed on the reference are still counted as unsafe; a second count leaves them out.',
      'Selected crops vary from a whole side of a box to one strip of text; many are low resolution. This is closer to a phone photo of a panel than the synthetic renders, but it is not the in-app camera flow (no guide box, no retake).',
      'Open Food Facts typed text and photos are not always of the same label version.',
      'This eval counts every photo that passed the gate as a verdict shown, because the page then lists the allergens it read. Eval 6 counts a text-only result with nothing missing as grey (the page shows it in grey, e.g. "No CONTAINS line found"); by that rule the one photo-reading miss here would count as grey, not unsafe.',
    ],
    summary: summarise(rows, reviewOf),
    grey_review: review.grey ? { categories: review.grey_categories, by_code: review.grey } : null,
    rows: committed,
  };
  await writeFile(OUT, JSON.stringify(result, null, 1) + '\n');
  await writeFile(OUT.replace(/\.json$/, '.md'), markdown(result));
  console.log(JSON.stringify(result.summary, null, 1));
  console.log(`wrote ${relative(repo, OUT)} and the .md next to it`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
