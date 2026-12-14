// Copies the packet-check OCR and barcode assets into public/ocr/ so the app never fetches them
// from a CDN at runtime. Run once after `npm install` (and again after upgrading tesseract.js or
// zxing-wasm):  node static/ui/scripts/copy-ocr-assets.mjs
//
// eng.traineddata comes from node_modules when a @tesseract.js-data/eng package is installed;
// otherwise it is downloaded once from the tessdata_fast repository (Apache-2.0) and kept in
// public/ocr/ so it ships with the app.
import { createRequire } from 'node:module';
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'public', 'ocr');
const require = createRequire(join(here, '..', 'package.json'));

const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));

// tesseract.js resolves its own copy of tesseract.js-core, so resolve from there.
const tessDir = pkgDir('tesseract.js');
const coreDir = dirname(createRequire(join(tessDir, 'package.json')).resolve('tesseract.js-core/package.json'));
// zxing-wasm does not export package.json; resolve the wasm through its public export instead.
const zxingWasm = require.resolve('zxing-wasm/reader/zxing_reader.wasm');

// Only the LSTM cores are needed (we create the worker with OEM 1). The worker picks one of these
// three at runtime from feature detection; each embeds its wasm, so there is no separate .wasm fetch.
const CORE_FILES = [
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js',
];

const TRAINEDDATA_URL = 'https://github.com/tesseract-ocr/tessdata_fast/raw/main/eng.traineddata';

async function size(p) {
  return (await stat(p)).size;
}

async function findTraineddata() {
  for (const name of ['@tesseract.js-data/eng']) {
    let dir;
    try {
      dir = pkgDir(name);
    } catch {
      continue;
    }
    const stack = [dir];
    while (stack.length) {
      const d = stack.pop();
      for (const e of await readdir(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (e.name === 'eng.traineddata' || e.name === 'eng.traineddata.gz') return p;
      }
    }
  }
  return null;
}

async function main() {
  await mkdir(out, { recursive: true });
  const copied = [];

  await copyFile(join(tessDir, 'dist', 'worker.min.js'), join(out, 'worker.min.js'));
  copied.push('worker.min.js');
  for (const f of CORE_FILES) {
    await copyFile(join(coreDir, f), join(out, f));
    copied.push(f);
  }
  await copyFile(zxingWasm, join(out, 'zxing_reader.wasm'));
  copied.push('zxing_reader.wasm');

  const target = join(out, 'eng.traineddata');
  const local = await findTraineddata();
  if (local) {
    const buf = await readFile(local);
    await writeFile(target, local.endsWith('.gz') ? gunzipSync(buf) : buf);
    console.log(`eng.traineddata from ${local}`);
  } else if (existsSync(target) && (await size(target)) > 1_000_000) {
    console.log('eng.traineddata already present, not downloading');
  } else {
    console.log(`downloading ${TRAINEDDATA_URL} (build-prep only; the app never fetches it from there)`);
    const res = await fetch(TRAINEDDATA_URL, { redirect: 'follow' });
    if (!res.ok) throw new Error(`download failed: ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1_000_000) throw new Error(`eng.traineddata looks wrong (${buf.length} bytes)`);
    await writeFile(target, buf);
  }
  copied.push('eng.traineddata');

  let total = 0;
  for (const f of copied) {
    const s = await size(join(out, f));
    total += s;
    console.log(`${f.padEnd(42)} ${(s / 1024 / 1024).toFixed(2)} MB`);
  }
  console.log(`${'total'.padEnd(42)} ${(total / 1024 / 1024).toFixed(2)} MB`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
