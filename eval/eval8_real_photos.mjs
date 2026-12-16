// Eval 8: the packet check on real packet photos (Open Food Facts), in headless Chromium.
//   node eval/eval8_real_photos_fetch.mjs [--set heldout]   # once: download the listed photos to eval/cache/off_photos/
//   node eval/eval8_real_photos.mjs --set dev|heldout|heldout2 [--only <barcode,...>]
//   node eval/eval8_real_photos.mjs --set heldout2 --before <checkout>   # the same photos through older scan code
// Three sets, each chosen by the same rule with another seed. "dev": the first photos, used to find and fix the
// failures. "heldout": chosen after those fixes and run once; its published section is that run. Its photos were
// looked at later, while the panel search was written, so it can no longer measure that. "heldout2": chosen after
// the panel search was committed, and run once. The headline is heldout2.
// Each photo goes through the packet check's own upload path (canvasFromFile -> barcodeFromCanvas ->
// ocrRegion(whole photo) -> readingFromOcr -> computeVerdict; see eval6_packets/runner/runner.ts). The
// allergens the page would show (printed list plus CONTAINS line) are compared with the reference: the
// rules engine on the ingredients text a contributor typed for the same product.
// Writes the set's part of eval/results/eval8_real_photos.json and the .md next to it. Manual notes on misses
// come from eval/data/eval8_review.json (written after looking at each photo; they never change the counts).
// The committed results hold barcodes, image URLs, allergen sets, verdict states and reason codes only:
// the text read from each photo and the typed text stay in eval/cache/ (eval8_rows_<set>.json, eval8_text_<set>.md).
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchChromium } from '../static/ui/scripts/chromium.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const setArg = process.argv.indexOf('--set');
const SET = setArg >= 0 ? process.argv[setArg + 1] : 'dev';
if (!['dev', 'heldout', 'heldout2'].includes(SET)) throw new Error('--set must be dev, heldout or heldout2');
const LIST = join(here, 'data', SET === 'dev' ? 'eval8_photos.json' : `eval8_photos_${SET}.json`);
const BEFORE = join(here, 'data', 'eval8_dev_before.json');
const beforeArg = process.argv.indexOf('--before');
// another checkout of this repo (its node_modules may be a link to this one's, so that both use the same rules)
const CHECKOUT = beforeArg >= 0 ? resolve(process.argv[beforeArg + 1]) : null;
const EARLIER = (set) => join(here, 'data', `eval8_${set}_before.json`);
const REVIEW = join(here, 'data', 'eval8_review.json');
const CACHE = join(here, 'cache', 'off_photos');
const OUT = join(here, 'results', 'eval8_real_photos.json');
const runnerDir = join(CHECKOUT ?? repo, 'eval', 'eval6_packets', 'runner');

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
const clip = (s, n = 400) => (s && s.length > n ? s.slice(0, n) + ' …' : s ?? '');

/** A short code for the gate's reason (the reason sentences are the page's own wording). */
function reasonCode(gate) {
  if (gate.ok) return null;
  const r = gate.reason ?? '';
  if (/blurry/.test(r)) return 'blurry';
  if (/look like ingredients/.test(r)) return 'unknown_words';
  if (/part of the panel/i.test(r)) return 'partial_read';
  if (/More than one ingredient list/.test(r)) return 'multiple_lists';
  if (/No ingredient list/.test(r)) return 'no_list';
  return 'other';
}
const REASON_LABEL = {
  blurry: 'The text is blurry (mean word confidence under 70)',
  unknown_words: 'Under 60% of the words look like ingredients',
  partial_read: 'Only part of the panel was read (no CONTAINS line, and the list stops mid-way or OCR skipped lines)',
  multiple_lists: 'More than one ingredient list in English in the picture',
  no_list: 'No ingredient list found',
  other: 'Other',
};

/** The first published dev run (eval8_dev_before.json), re-scored against the reference of this run. */
function beforeRows(before, rows) {
  return rows
    .filter((r) => before.rows[r.code])
    .map((r) => {
      const b = before.rows[r.code];
      const photo = b.shown ? (b.photo ?? []) : [];
      const missed = b.shown ? r.reference.filter((a) => !photo.includes(a)) : [];
      const extra = b.shown ? photo.filter((a) => !r.reference.includes(a)) : [];
      return { code: r.code, shown: b.shown, reference: r.reference, photo, missed, extra, exact: b.shown && !missed.length && !extra.length, barcode: null, ms: 0 };
    });
}

/** What is committed for each photo: no text read from the photo and no typed text. */
function committedRow(r) {
  return {
    code: r.code,
    countries: r.countries,
    image_url: r.image_url,
    image: r.image,
    barcode: r.barcode,
    ms: r.ms,
    ocr_pass: r.ocr_pass ?? 1,
    gate: { ok: r.gate.ok, meanConfidence: r.gate.meanConfidence, knownRatio: r.gate.knownRatio, wordCount: r.gate.wordCount, reason: reasonCode(r.gate) },
    verdict: { kind: r.verdict.kind, found: r.verdict.found ?? null, declared: r.verdict.declared ?? null, missing: r.verdict.missing ?? null },
    shown: r.shown,
    page_title: r.page_title,
    reference: r.reference,
    photo: r.photo,
    missed: r.missed,
    extra: r.extra,
    exact: r.exact,
    cer_vs_typed: r.ocr.cer_vs_typed,
    miss_reasons: r.miss_reasons.map((m) => ({ allergen: m.allergen, tag: m.tag, review: m.review?.verdict ?? null })),
    extra_reasons: r.extra_reasons.map((m) => ({ allergen: m.allergen, tag: m.tag, review: m.review?.verdict ?? null })),
  };
}

const SET_NAME = { dev: 'Dev set', heldout: 'First held-out set', heldout2: 'Held-out set' };

function resultsTable(cols) {
  const L = [];
  L.push(`| Measure | ${cols.map((c) => c.title).join(' | ')} |`, `| --- | ${cols.map(() => '---').join(' | ')} |`);
  const row = (label, f) => L.push(`| ${label} | ${cols.map((c) => (c.s ? f(c.s) : '–')).join(' | ')} |`);
  row('Photos tested', (s) => s.photos);
  row('Verdict shown (passed the confidence gate)', (s) => s.verdict_shown);
  row('No verdict (grey)', (s) => s.grey_no_verdict);
  row('Verdict shown, allergens exactly as in the typed text', (s) => `${s.shown_exact_match} of ${s.verdict_shown}`);
  const al = (n) => `${n} allergen${n === 1 ? '' : 's'}`;
  row('**Unsafe**: verdict shown but an allergen in the typed text is missing', (s) => `**${s.shown_with_missed_allergen}** (${al(s.missed_allergens)})`);
  row('Unsafe, leaving out misses where the reference, not the photo reading, is wrong (checked by eye)', (s) => `${s.shown_with_missed_allergen_excluding_reference_errors} (${s.shown_with_missed_allergen_reference_errors} left out)`);
  row('Verdict shown with an extra allergen not in the typed text', (s) => `${s.shown_with_extra_allergen} (${al(s.extra_allergens)})`);
  row('Allergens in the typed text found on the photo, across shown verdicts', (s) => `${s.reference_allergens_found_in_shown} of ${s.reference_allergens_in_shown}`);
  row('Barcode read from the ingredients photo', (s) => (s.ms_median ? s.barcode_read : '–'));
  row('Median time per photo (desktop, headless)', (s) => (s.ms_median ? `${(s.ms_median / 1000).toFixed(1)} s` : '–'));
  return L;
}

function setSection(name, set, review) {
  const L = [];
  const rows = set.rows;
  L.push(`## ${SET_NAME[name]}: every miss, extra and grey photo`, '');
  L.push(`Selection: \`${set.list}\` (chosen ${set.selected_at}). Run ${set.run_at}.`, '');
  L.push('### Every miss (verdict shown, allergen missing)', '');
  const misses = rows.filter((x) => x.shown && x.missed.length);
  if (!misses.length) L.push('None.', '');
  for (const x of misses) {
    for (const m of x.miss_reasons) {
      const rv = review.misses?.[`${x.code}:${m.allergen}`];
      L.push(`- **${x.code}** (page showed "${x.page_title}", allergens: ${names(x.photo)}): missed **${m.allergen}**. Automatic: ${m.tag}.${rv ? ` Review: ${rv.verdict.replace(/_/g, ' ')}. ${rv.note}` : ''}`);
    }
  }
  L.push('', '### Extra allergens (verdict shown, allergen not in the typed text)', '');
  const extras = rows.filter((x) => x.shown && x.extra.length);
  if (!extras.length) L.push('None.', '');
  for (const x of extras) {
    for (const m of x.extra_reasons) {
      const rv = review.extras?.[`${x.code}:${m.allergen}`];
      L.push(`- **${x.code}**: extra **${m.allergen}**. Automatic: ${m.tag}.${rv ? ` Review: ${rv.verdict.replace(/_/g, ' ')}. ${rv.note}` : ''}`);
    }
  }
  L.push('', '### Grey (no verdict)', '', "By the gate's reason:", '');
  const grey = rows.filter((x) => !x.shown);
  const byReason = {};
  for (const x of grey) (byReason[x.gate.reason ?? 'other'] ??= []).push(x.code);
  for (const [k, ids] of Object.entries(byReason)) L.push(`- ${REASON_LABEL[k] ?? k}: ${ids.length} (${ids.join(', ')})`);
  const notes = review.grey ?? {};
  if (grey.some((x) => notes[x.code])) {
    L.push('', `By what is in the photo (sorted by eye, eval/data/eval8_review.json):`, '');
    for (const [k, label] of Object.entries(review.grey_categories ?? {})) {
      const ids = grey.filter((x) => notes[x.code]?.category === k);
      if (!ids.length) continue;
      L.push(`- ${label}: ${ids.length}`);
      for (const x of ids) L.push(`  - ${x.code}: ${notes[x.code].note}`);
    }
    const unsorted = grey.filter((x) => !notes[x.code]);
    if (unsorted.length) L.push(`- Not sorted by eye: ${unsorted.length} (${unsorted.map((x) => x.code).join(', ')})`);
  }
  L.push('', '### Every photo', '');
  L.push('| Barcode | Image px | OCR pass | Gate (conf / known) | Page title | Typed text allergens | Photo allergens | Missed | Extra | CER vs typed |');
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const x of rows) {
    L.push(`| ${x.code} | ${x.image.width}x${x.image.height} | ${x.ocr_pass} | ${x.gate.ok ? 'pass' : `refused: ${x.gate.reason}`} (${x.gate.meanConfidence} / ${x.gate.knownRatio}) | ${x.shown ? x.page_title : 'grey'} | ${names(x.reference)} | ${x.shown ? names(x.photo) : '–'} | ${x.shown ? names(x.missed) : '–'} | ${x.shown ? names(x.extra) : '–'} | ${x.cer_vs_typed ?? '–'} |`);
  }
  L.push('');
  return L;
}

function markdown(r, review) {
  const L = [];
  const ho1 = r.sets.heldout;
  const ho = r.sets.heldout2;
  const dev = r.sets.dev;
  L.push('# Eval 8: packet check on real packet photos', '');
  L.push(`Public photos of real ingredient panels from Open Food Facts, taken by contributors, each compared with the ingredient text typed for the same product. ${r.engine}.`, '');
  L.push('Reference: the rules engine (US market) on the typed text (list plus Contains statement; "may contain" wording left out). Photo: the allergens the packet check would show for the photo (the printed list plus the CONTAINS line, text-only, because these products are not in the catalog).', '');
  L.push(`Three sets, chosen by the same rule with different seeds and no product in common. **Dev**: ${dev?.summary.photos} photos, used to find and fix failures, so their "after" numbers are tuned and flatter the app. **First held-out**: ${ho1?.summary.photos} photos chosen after the first round of fixes and run once, with the reader released in 2.2.0. They were looked at later, while the panel search was written, so they no longer measure it and their numbers stay as first published. **Held-out**: ${ho?.summary.photos} photos chosen after the panel search was finished and committed, and run once. These are the numbers to quote. The same photos were also run through the 2.2.0 reader${ho?.before ? ` (commit ${ho.before.commit})` : ''}, with the same rules, for the comparison.`, '');
  L.push('Rules fixes made after a held-out run are not in its numbers, and no held-out set was run again: a "may contain" sentence joined to the list by a comma (first held-out set, 4000417702005) and a closing "baked in a peanut free facility" sentence (held-out set, 0056951449436) are now read past.', '');
  L.push('## Results', '');
  L.push(
    ...resultsTable([
      { title: 'Held-out (headline)', s: ho?.summary },
      { title: 'Held-out photos, 2.2.0 reader', s: ho?.before?.summary },
      { title: 'First held-out, 2.2.0 reader', s: ho1?.summary },
      { title: 'Dev, before (as first published)', s: dev?.before?.summary_as_published },
      { title: 'Dev, before (re-scored with the fixed reference)', s: dev?.before?.summary_rescored },
      { title: 'Dev, after', s: dev?.summary },
    ]),
  );
  L.push('', '"Before, re-scored" keeps the photo results of the first run but scores them against the current reference: the rules fix below changed the reference allergens of 2 dev products, whose typed text has a "may contain" sentence the old rules read as ingredients.', '');
  L.push('## Changes made on the photos that were looked at', '');
  for (const c of r.changes) L.push(`- ${c}`);
  L.push('');
  for (const name of ['heldout2', 'heldout', 'dev']) if (r.sets[name]) L.push(...setSection(name, r.sets[name], review));
  L.push('## Method and limits', '');
  for (const m of r.method) L.push(`- ${m}`);
  L.push('');
  return L.join('\n');
}

/** Cache-only companion with the text (never committed): OCR panel next to the typed text, per photo. */
function textMarkdown(rows) {
  const L = [`# Eval 8 ${SET}: text read from each photo (local cache, not committed)`, ''];
  for (const x of rows) {
    L.push(`## ${x.code} (${x.shown ? 'shown' : 'grey'}; gate ${x.gate.meanConfidence} / ${x.gate.knownRatio}${x.gate.reason ? `; ${x.gate.reason}` : ''})`, '');
    L.push(`Typed: ${clip(x.typed, 900)}`, '', `Cleaned OCR: ${clip(x.ocr.cleaned, 1500)}`, '', `Panel: ${clip(x.ocr.panel, 900)}`, '');
    L.push(`Ingredients: ${x.ocr.ingredients}`, '', `Contains: ${x.ocr.contains_line ?? '-'} | Precautionary: ${x.ocr.precautionary ?? '-'}`, '');
  }
  return L.join('\n');
}

const CHANGES = [
  'Rules (every paste and label check, not only photos): a precautionary sentence followed by an advisory sentence ("Caution: ...", "Store in ...", "Made in Canada") is split off, and so is one introduced by a reason clause ("Due to processing on shared equipment, may contain ..."). An advisory sentence that names an allergen is never skipped.',
  'Gate: no verdict when no CONTAINS line was read and the read looks partial: the text stops mid-list (on a comma, an open bracket, a colon or a joining word), or two lines of the list are more than 2.5 line heights apart (OCR skipped the lines between).',
  'Gate: no verdict when a second ingredient list in English follows the first (a variety pack); a second list in another language is cut off instead.',
  'Cleaning: a stray full stop next to a comma or colon is dropped ("WATER,." and "SOY.:"), a split "I NGREDIENTS" heading is joined, "AY CONTAIN" becomes "MAY CONTAIN", words joined in the facility sentence are split ("INA FACILITY", "ALSOUSES"), "OH" after an oil name becomes "OIL", and two known words run together are split ("COCOAPOWDER").',
  'Panel cut: without a CONTAINS line, a full stop followed by more list words is read as a comma; a full stop inside brackets that close soon after ("S. THERMOPHILUS") does not end the list; "may contain" after a closing bracket with no full stop starts a new sentence; "Made in <country>" is no longer kept as a precautionary sentence.',
  'Gate vocabulary: 968 words found in at least 3 of the 2,645 US ingredient lists in eval/labels.json, plus about 360 British spellings, herbs, spices, teas, produce, grains and additives.',
  'OCR: when the first read fails the gate, a second read of a contrast-stretched grey copy at 1.5 times the size; it is used only if it passes the same gate.',
  'Panel search (after 2.2.0): when both reads fail, the light is evened out so that all print is dark on white, the "Ingredients" heading is looked for upright and then on its side, and the column under it is cut out, straightened, brought to a fixed letter size and read on its own. It must pass the same gate, and must not have lost an allergen that the earlier read of the same panel named.',
  'Heading (after 2.2.0): "ingredients" inside an ingredient ("modified milk ingredients"), in "see ingredients in bold" or in an origin line no longer starts the list.',
  'Gate (after 2.2.0): no verdict when list items with another allergen stand just before or after the part read as the panel, or when the part read as the list is a sentence.',
];

async function main() {
  const list = JSON.parse(await readFile(LIST, 'utf8'));
  const review = existsSync(REVIEW) ? JSON.parse(await readFile(REVIEW, 'utf8')) : { misses: {}, extras: {} };
  const reviewOf = (code, a) => review.misses?.[`${code}:${a}`] ?? null;
  const items = list.photos.filter((p) => !only || only.has(p.code));
  // --rescore: rebuild the results from the cached rows of the last run (after adding review notes), no OCR
  if (process.argv.includes('--rescore')) return write(list, review, reviewOf, JSON.parse(await readFile(join(here, 'cache', `eval8_rows_${SET}.json`), 'utf8')), null);
  const missing = items.filter((p) => !existsSync(join(CACHE, `${p.code}.jpg`)) || !existsSync(join(CACHE, `${p.code}.json`)));
  if (missing.length) throw new Error(`${missing.length} photos not downloaded: run node eval/eval8_real_photos_fetch.mjs${SET === 'dev' ? '' : ` --set ${SET}`}`);

  const server = await createServer({
    root: runnerDir,
    configFile: false,
    publicDir: join(repo, 'static', 'ui', 'public'),
    resolve: { alias: { '@shared': join(repo, 'src', 'shared') } },
    server: { host: '127.0.0.1', port: 6100 + Math.floor(Math.random() * 300), strictPort: false, fs: { allow: [repo, ...(CHECKOUT ? [CHECKOUT] : [])] }, hmr: false, watch: null },
    // force: the rules package is a workspace link whose dist changes without a lockfile change, so a cached
    // pre-bundle would run old rules
    optimizeDeps: { include: ['tesseract.js', 'zxing-wasm/reader', '@may-contain/rules'], force: true },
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
      console.log(`${String(n).padStart(3)}/${items.length} ${p.code.padEnd(14)} ${row.shown ? 'shown' : 'GREY '} p${row.ocr_pass ?? 1} ref ${names(row.reference).padEnd(30)} photo ${row.shown ? names(row.photo) : '- ' + (row.gate.reason ?? '')}${row.missed.length ? '  MISSED ' + row.missed.join(',') : ''}${row.extra.length ? '  extra ' + row.extra.join(',') : ''}`);
    }
  } finally {
    await browser.close();
    await server.close();
  }
  if (CHECKOUT) {
    const { execFileSync } = await import('node:child_process');
    const commit = execFileSync('git', ['-C', CHECKOUT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    const out = { set: SET, commit, run_at: new Date().toISOString(), summary: summarise(rows, reviewOf), rows: Object.fromEntries(rows.map((r) => [r.code, { shown: r.shown, photo: r.photo, missed: r.missed, extra: r.extra, reason: reasonCode(r.gate) }])) };
    await writeFile(EARLIER(SET), JSON.stringify(out, null, 1) + '\n');
    console.log(JSON.stringify(out.summary, null, 1));
    return;
  }
  // the full rows, with the text read from each photo and the typed text, stay in the gitignored cache
  await writeFile(join(here, 'cache', `eval8_rows_${SET}${only ? '_only' : ''}.json`), JSON.stringify(rows, null, 1) + '\n');
  await writeFile(join(here, 'cache', `eval8_text_${SET}${only ? '_only' : ''}.md`), textMarkdown(rows));
  if (only) return;
  await write(list, review, reviewOf, rows, ocrMode);
}

async function write(list, review, reviewOf, rows, ocrMode) {
  for (const r of rows) {
    for (const m of r.miss_reasons) m.review = reviewOf(r.code, m.allergen);
    for (const m of r.extra_reasons) m.review = review.extras?.[`${r.code}:${m.allergen}`] ?? null;
  }
  const committed = rows.map(committedRow);
  const prev = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : {};
  const runAt = ocrMode ? new Date().toISOString() : (prev.sets?.[SET]?.run_at ?? null);
  const section = { list: relative(repo, LIST), selected_at: list.selected_at, run_at: runAt, summary: summarise(rows, reviewOf), rows: committed };
  if (SET === 'dev' && existsSync(BEFORE)) {
    const before = JSON.parse(await readFile(BEFORE, 'utf8'));
    const rescored = summarise(beforeRows(before, rows), reviewOf);
    delete rescored.barcode_read;
    delete rescored.ms_median;
    section.before = { source: relative(repo, BEFORE), summary_as_published: before.summary_as_published, summary_rescored: rescored };
  }
  if (SET !== 'dev' && existsSync(EARLIER(SET))) {
    const before = JSON.parse(await readFile(EARLIER(SET), 'utf8'));
    section.before = { source: relative(repo, EARLIER(SET)), commit: before.commit, run_at: before.run_at, summary: summarise(rows.map((r) => ({ ...r, ...before.rows[r.code], photo: before.rows[r.code].photo ?? [] })), reviewOf) };
    section.before.summary.ms_median = before.summary.ms_median;
  }
  const sets = { ...(prev.sets ?? {}), [SET]: section };
  const result = {
    eval: 'Eval 8: packet check on real packet photos',
    kind: 'real',
    headline: sets.heldout2 ? 'heldout2' : sets.heldout ? 'heldout' : 'dev',
    engine: `headless Chromium (Playwright), tesseract.js ${ocrMode ?? prev.engine?.match(/tesseract\.js (\S+) mode/)?.[1] ?? 'unknown'} mode with the app's settings, barcode as in the app`,
    licence: 'Photos and typed texts are from Open Food Facts (photos CC BY-SA, database ODbL). Neither is stored here: this file holds barcodes, image URLs, allergen sets, verdict states and reason codes only.',
    changes: CHANGES,
    method: [
      'Photos: the full-size selected English ingredients image of each product on Open Food Facts (the crop a contributor chose from their own photo). Not stored in this repository; eval/eval8_real_photos_fetch.mjs downloads them from the URLs in the selection files.',
      'Sets: dev (eval/data/eval8_photos.json, seed eval8-2026) was used to find and fix failures. Held-out (eval/data/eval8_photos_heldout.json, seed eval8-heldout-2026, dev barcodes excluded, same pool, filters and strata) was selected after the fixes and run once. Held-out 2 (eval/data/eval8_photos_heldout2.json, seed eval8-heldout2-2026, the barcodes of both earlier sets excluded, pool pages 1-20) was selected after the panel search was committed and run once.',
      'Photo path: the packet check upload path on the whole image (canvasFromFile, barcodeFromCanvas, readPhoto: OCR, and a second OCR read of an enhanced copy when the first fails the gate, readingFromOcr with the confidence gate and panel cut, computeVerdict without a catalog match).',
      'Verdict shown: the confidence gate passed, so the page lists the allergens it read. Grey: the gate refused, no allergen verdict.',
      'Photo allergens: the allergens the rules found in the printed list read from the photo, plus those on the CONTAINS line read from it.',
      'Reference allergens: the rules engine on the typed text after the same cleaning (list plus Contains statement; not "may contain" wording), US market.',
      'Unsafe: a verdict was shown and an allergen in the reference is not among the photo allergens. Extra: the reverse.',
      "The typed text is written by volunteers and can be out of date or wrong, and the rules engine can misread it (the reference is the engine's reading, not a hand count). Each miss and extra was checked against the photo by eye (eval/data/eval8_review.json). Misses blamed on the reference are still counted as unsafe; a second count leaves them out.",
      'Selected crops vary from a whole side of a box to one strip of text; many are low resolution. This is closer to a phone photo of a panel than the synthetic renders, but it is not the in-app camera flow (no guide box, no retake).',
      'Open Food Facts typed text and photos are not always of the same label version.',
      'This eval counts every photo that passed the gate as a verdict shown, because the page then lists the allergens it read. Eval 6 counts a text-only result with nothing missing as grey (the page shows it in grey, e.g. "No CONTAINS line found").',
    ],
    summary: (sets.heldout2 ?? sets.heldout ?? sets.dev).summary,
    sets,
  };
  await writeFile(OUT, JSON.stringify(result, null, 1) + '\n');
  await writeFile(OUT.replace(/\.json$/, '.md'), markdown(result, review));
  console.log(JSON.stringify(section.summary, null, 1));
  console.log(`wrote the ${SET} part of ${relative(repo, OUT)} and the .md next to it`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
