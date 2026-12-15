// Eval 6 runner: scores a folder of packet photos against hand transcriptions with the packet check's
// own browser code (OCR, barcode, cleaning, rules, verdict) in headless Chromium.
//   node eval/eval6_packets/run.mjs --set <dir> --out <file.json> [--kind real|synthetic] [--only <id,...>]
// <dir> holds photos/<id>.jpg|jpeg|png and truth/<id>.json (see README.md).
// Before the first run: npm install, `npx playwright install chromium`, and
// `node static/ui/scripts/copy-ocr-assets.mjs` (the OCR worker, cores and eng.traineddata).
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchChromium } from '../../static/ui/scripts/chromium.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');

function args() {
  const a = process.argv.slice(2);
  const get = (k, d) => {
    const i = a.indexOf(`--${k}`);
    return i >= 0 ? a[i + 1] : d;
  };
  const set = resolve(get('set', join(here, 'synthetic')));
  const kind = get('kind', existsSync(join(set, '.synthetic')) || /synthetic/.test(set) ? 'synthetic' : 'real');
  const out = resolve(get('out', join(repo, 'eval', 'results', kind === 'synthetic' ? 'eval6_packets_synthetic.json' : 'eval6_packets.json')));
  const only = get('only', '');
  return { set, kind, out, only: only ? new Set(only.split(',')) : null };
}

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

async function loadSet(set, only) {
  const truthDir = join(set, 'truth');
  const photoDir = join(set, 'photos');
  const items = [];
  const problems = [];
  for (const f of (await readdir(truthDir)).filter((x) => x.endsWith('.json')).sort()) {
    const truth = JSON.parse(await readFile(join(truthDir, f), 'utf8'));
    const id = truth.id ?? f.replace(/\.json$/, '');
    truth.id = id;
    if (only && !only.has(id)) continue;
    if (!truth.ingredients || !truth.condition) {
      problems.push(`${f}: needs "ingredients" and "condition"`);
      continue;
    }
    if (!['flat', 'curved', 'low_light'].includes(truth.condition)) problems.push(`${f}: condition should be flat, curved or low_light (got ${truth.condition})`);
    const ext = Object.keys(MIME).find((e) => existsSync(join(photoDir, id + e)));
    if (!ext) {
      problems.push(`${f}: no photos/${id}.jpg (or .jpeg/.png/.webp)`);
      continue;
    }
    items.push({ truth, photo: join(photoDir, id + ext), mime: MIME[ext] });
  }
  return { items, problems };
}

const median = (xs) => {
  const s = xs.filter((x) => x !== null && x !== undefined).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs) => {
  const s = xs.filter((x) => x !== null && x !== undefined);
  return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null;
};
const r4 = (x) => (x === null ? null : Math.round(x * 10000) / 10000);

/** What went wrong on one photo, as short tags (empty when everything matched). */
function failureTags(r) {
  const t = [];
  if (r.barcode.expected && !r.barcode.read) t.push('barcode_not_read');
  if (r.barcode.misread) t.push('barcode_misread');
  if (!r.ocr.gate.ok) t.push('gate_refused');
  else if (!r.ocr.contains_line_read) t.push('contains_line_not_found');
  if (r.ocr.gate.ok && r.ocr.cer_panel !== null && r.ocr.cer_panel > 0.3) t.push('gate_passed_with_cer_over_0.3');
  if (r.verdict_text_only.agreement === 'different') t.push('text_verdict_different');
  if (r.verdict_app_flow.agreement === 'different') t.push('app_verdict_different');
  if (r.verdict_text_only.unsafe || r.verdict_app_flow.unsafe) t.push('UNSAFE');
  return t;
}

function failuresOf(rows) {
  const out = {};
  for (const r of rows) for (const tag of r.failures) (out[tag] ??= []).push(r.id);
  return out;
}

function summarise(rows) {
  const withGtin = rows.filter((r) => r.barcode.expected);
  const agree = (key) => ({
    same: rows.filter((r) => r[key].agreement === 'same').length,
    grey_no_verdict: rows.filter((r) => r[key].agreement === 'grey').length,
    different: rows.filter((r) => r[key].agreement === 'different').length,
    unsafe_different: rows.filter((r) => r[key].unsafe).length,
  });
  return {
    photos: rows.length,
    barcode: {
      with_barcode_in_truth: withGtin.length,
      read_correctly: withGtin.filter((r) => r.barcode.correct).length,
      not_read: withGtin.filter((r) => !r.barcode.read).length,
      misread: withGtin.filter((r) => r.barcode.misread).length,
    },
    ocr: {
      cer_panel_median: r4(median(rows.map((r) => r.ocr.cer_panel))),
      cer_panel_mean: r4(mean(rows.map((r) => r.ocr.cer_panel))),
      cer_list_median: r4(median(rows.map((r) => r.ocr.cer_list))),
      gate_passed: rows.filter((r) => r.ocr.gate.ok).length,
      ocr_ms_median: median(rows.map((r) => r.ocr.ms)),
    },
    verdict_text_only: agree('verdict_text_only'),
    verdict_app_flow: agree('verdict_app_flow'),
    failures: failuresOf(rows),
  };
}

const pct = (n, d) => (d ? `${n}/${d}` : '–');

function markdown(r) {
  const L = [];
  L.push(`# Eval 6: packet check${r.kind === 'synthetic' ? ' (SYNTHETIC set)' : ''}`, '');
  if (r.warning) L.push(`> **${r.warning}**`, '');
  L.push(`Set: \`${r.set}\`. Run ${r.run_at}. ${r.engine.ocr}; barcode: ${r.engine.barcode}; ${r.engine.browser}.`, '');
  L.push('## By condition', '');
  L.push('| Condition | Photos | Barcode read correctly | Panel CER (median / mean) | Gate passed | Text-only verdict: same / grey / different / unsafe | App-flow verdict: same / grey / different / unsafe |');
  L.push('| --- | --- | --- | --- | --- | --- | --- |');
  const line = (name, s) => {
    const t = s.verdict_text_only;
    const a = s.verdict_app_flow;
    L.push(`| ${name} | ${s.photos} | ${pct(s.barcode.read_correctly, s.barcode.with_barcode_in_truth)} | ${s.ocr.cer_panel_median ?? '–'} / ${s.ocr.cer_panel_mean === null ? '–' : s.ocr.cer_panel_mean.toFixed(3)} | ${pct(s.ocr.gate_passed, s.photos)} | ${t.same} / ${t.grey_no_verdict} / ${t.different} / ${t.unsafe_different} | ${a.same} / ${a.grey_no_verdict} / ${a.different} / ${a.unsafe_different} |`);
  };
  for (const [k, s] of Object.entries(r.summary.by_condition)) line(k, s);
  line('**All**', r.summary.overall);
  L.push('', '## What broke', '');
  for (const [k, s] of Object.entries(r.summary.by_condition)) {
    const f = Object.entries(s.failures);
    L.push(`- **${k}**: ${f.length ? f.map(([tag, ids]) => `${tag} ${ids.length} (${ids.join(', ')})`).join('; ') : 'nothing'}`);
  }
  L.push('', '## Every photo', '');
  L.push('| Photo | Condition | Barcode | Panel CER | Gate (conf / known) | Text-only verdict | App-flow verdict | Failures |');
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const x of r.rows) {
    const bc = x.barcode.correct ? 'read' : x.barcode.read ? `MISREAD ${x.barcode.read}` : 'not read';
    const g = `${x.ocr.gate.ok ? 'pass' : 'refused'} (${x.ocr.gate.meanConfidence} / ${x.ocr.gate.knownRatio})`;
    L.push(`| ${x.id} | ${x.condition}${x.variant !== 'standard' ? ' + ' + x.variant : ''} | ${bc} | ${x.ocr.cer_panel} | ${g} | ${x.verdict_text_only.agreement} | ${x.verdict_app_flow.agreement}${x.verdict_app_flow.unsafe ? ' (UNSAFE)' : ''} | ${x.failures.join(', ')} |`);
  }
  L.push('', 'Method:', '');
  for (const [k, v] of Object.entries(r.method)) L.push(`- ${k}: ${v}`);
  L.push('');
  return L.join('\n');
}

async function main() {
  const { set, kind, out, only } = args();
  const { items, problems } = await loadSet(set, only);
  if (problems.length) console.warn('manifest problems:\n  ' + problems.join('\n  '));
  if (!items.length) throw new Error(`no scorable photos in ${set}`);
  const ocrDir = join(repo, 'static', 'ui', 'public', 'ocr');
  for (const f of ['worker.min.js', 'eng.traineddata', 'zxing_reader.wasm']) {
    if (!existsSync(join(ocrDir, f))) throw new Error(`missing ${relative(repo, join(ocrDir, f))}: run node static/ui/scripts/copy-ocr-assets.mjs`);
  }

  const server = await createServer({
    root: join(here, 'runner'),
    configFile: false,
    publicDir: join(repo, 'static', 'ui', 'public'),
    resolve: { alias: { '@shared': join(repo, 'src', 'shared') } },
    server: { host: '127.0.0.1', port: 5800 + Math.floor(Math.random() * 300), strictPort: false, fs: { allow: [repo] } },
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
    // Vite may re-optimise dependencies on first use and reload the page; wait for it to settle
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 120_000 });
    let n = 0;
    for (const it of items) {
      n += 1;
      const b64 = (await readFile(it.photo)).toString('base64');
      const row = await page.evaluate((a) => window.__evalOne(a), { b64, mime: it.mime, truth: it.truth });
      row.photo = relative(repo, it.photo);
      row.failures = failureTags(row);
      rows.push(row);
      console.log(
        `${String(n).padStart(3)}/${items.length} ${it.truth.id.padEnd(34)} barcode ${row.barcode.correct ? 'ok ' : row.barcode.read ? 'BAD' : '-- '} ` +
          `CER ${row.ocr.cer_panel?.toFixed(3)} gate ${row.ocr.gate.ok ? 'ok  ' : 'FAIL'} text ${row.verdict_text_only.agreement.padEnd(9)} app ${row.verdict_app_flow.agreement}`,
      );
    }
  } finally {
    await browser.close();
    await server.close();
  }

  const conditions = [...new Set(rows.map((r) => `${r.condition}${r.variant && r.variant !== 'standard' ? ' + ' + r.variant : ''}`))];
  const by = {};
  for (const c of conditions) by[c] = summarise(rows.filter((r) => `${r.condition}${r.variant && r.variant !== 'standard' ? ' + ' + r.variant : ''}` === c));
  const synthetic = kind === 'synthetic';
  const SYN = 'SYNTHETIC renders of fictional packets, not real photos; the real-photo run (40 photos of real packets) is pending.';
  const result = {
    eval: 'Eval 6: packet check',
    kind,
    ...(synthetic
      ? {
          warning: SYN,
          what_the_simulation_leaves_out: [
            'No lens blur, defocus or motion blur from a hand-held phone (low light adds a 1.1 px blur only); tiny type is therefore easier here than on a real packet.',
            'No perspective tilt, creases, wrinkles, transparent windows, metallic inks or coloured backgrounds; one clean sans-serif layout for every packet.',
            'Every word on these packets is in the confidence gate\'s vocabulary (it includes all Hartwell label words), so the known-word check is easier than on real packets.',
            'Every Hartwell label is internally consistent (the Contains line matches the list), so a text-only false "agree" caused by an allergen word lost in OCR can only show up where that allergen is also missing from the Contains line, which never happens in this set.',
            'Images are 1500 x 2000 px with the panel filling most of the frame; real photos vary in resolution and framing.',
          ],
        }
      : {}),
    set: relative(repo, set),
    run_at: new Date().toISOString(),
    engine: { browser: 'headless Chromium (Playwright)', ocr: `tesseract.js, ${ocrMode ?? 'unknown'} mode, PSM 6, whitelist as in the app`, barcode: 'BarcodeDetector if present, else zxing-wasm (as in the app)' },
    method: {
      path: 'The app\'s upload path: canvasFromFile -> barcodeFromCanvas -> ocrRegion(whole photo) -> readingFromOcr -> computeVerdict (static/ui/src/scan).',
      cer: 'Levenshtein distance / length of the transcription, on the panel as the rules see it (after the app\'s cleaning and the cut from INGREDIENTS to the end of the Contains sentence). cer_list is the ingredient list alone.',
      verdict_text_only: 'Printed list vs printed Contains line, as for a non-Hartwell packet. "same" = identical verdict to the transcription; "grey_no_verdict" = the photo got "Can\'t read clearly" or no Contains line (safe, no verdict shown); "different" = a coloured verdict that differs; "unsafe_different" = it misses an allergen the transcription flags.',
      verdict_app_flow: 'The barcode read from the photo picks the product (Hartwell catalog, recipe after the soy-nut to peanut change); without a barcode the app falls back to the text-only check. Compared with the same on the transcription and its GTIN.',
    },
    summary: { ...(synthetic ? { note: SYN } : {}), overall: summarise(rows), by_condition: by },
    problems,
    rows,
  };
  if (synthetic) {
    result.summary.overall.note = SYN;
    for (const k of Object.keys(by)) by[k].note = SYN;
  }
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(result, null, 1) + '\n');
  await writeFile(out.replace(/\.json$/, '.md'), markdown(result));
  console.log(JSON.stringify(result.summary, null, 1));
  console.log(`wrote ${relative(repo, out)} and the .md next to it`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
