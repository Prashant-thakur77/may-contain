// Eval 8, step 1: pick real packet photos from Open Food Facts and download them to a local cache.
//   node eval/eval8_real_photos_fetch.mjs --select [--set heldout]   # build the selection file
//   node eval/eval8_real_photos_fetch.mjs [--set heldout]            # download the listed photos to eval/cache/off_photos/
// A third set, heldout2 (eval/data/eval8_photos_heldout2.json, seed eval8-heldout2-2026, every dev and heldout
// barcode excluded, pool pages 1-20), was selected after the panel search was added and its code committed.
// Sets: dev (eval/data/eval8_photos.json, seed eval8-2026) and heldout (eval/data/eval8_photos_heldout.json,
// seed eval8-heldout-2026, every dev barcode excluded, pool pages 1-12 instead of 1-6 so the fish stratum can
// be filled). The held-out set was selected after the fixes made on the dev set, by the same rule otherwise.
// Neither the photos nor the typed ingredients texts are committed (eval/cache/ is gitignored). The
// selection file lists each barcode, the product revision, the image revision and its URL, so anyone can
// download the same photos, and the typed text as it was at that product revision, again.
//
// Selection rule (--select), fixed before any photo was read:
//   1. Candidate pool: for each of the United States, the United Kingdom and Canada, the first
//      POOL_PAGES pages of POOL_PAGE_SIZE products from the Open Food Facts search service, most
//      scanned first, restricted to products whose ingredients photo is selected and whose
//      ingredients are marked completed.
//   2. Keep a product when its English ingredients text (typed by a person) has at least 20
//      characters and Open Food Facts' own ingredient parser recognises at least 80% of its
//      ingredients (this drops machine OCR dumps saved as the text), it has a selected English ingredients photo whose longer side is at least
//      MIN_LONG_SIDE px, and that photo was not uploaded by a producer account (those are print
//      artwork, not photos).
//   3. Order the kept products by sha256(`${SEED}:${barcode}`).
//   4. Reference allergens for each product: the rules engine on the typed text (US market).
//   5. Walk the allergens in TARGET order; for each, take products in hash order that contain it until
//      PER_ALLERGEN are chosen (a product counts for every allergen it contains). Then take NONE_COUNT
//      products with no allergen. Each pick is re-read from the product API; if it no longer passes
//      step 2 it is skipped.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, parseContainsLine, splitLabel } from '@may-contain/rules';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const setArg = process.argv.indexOf('--set');
const SET = setArg >= 0 ? process.argv[setArg + 1] : 'dev';
if (!['dev', 'heldout', 'heldout2'].includes(SET)) throw new Error('--set must be dev, heldout or heldout2');
const DEV_LIST = join(here, 'data', 'eval8_photos.json');
const listOf = (set) => (set === 'dev' ? DEV_LIST : join(here, 'data', `eval8_photos_${set}.json`));
const LIST = listOf(SET);
const EARLIER = { dev: [], heldout: ['dev'], heldout2: ['dev', 'heldout'] }[SET];
const CACHE = join(here, 'cache', 'off_photos');
const UA = 'may-contain-eval/1.0';

const SEED = { dev: 'eval8-2026', heldout: 'eval8-heldout-2026', heldout2: 'eval8-heldout2-2026' }[SET];
const COUNTRIES = ['en:united-states', 'en:united-kingdom', 'en:canada'];
// The held-out pool reads 12 pages: the first 6 held only the 7 fish products the dev set already took.
const POOL_PAGES = { dev: 6, heldout: 12, heldout2: 20 }[SET];
const POOL_PAGE_SIZE = 100;
const MIN_LONG_SIDE = 800;
const TARGET = ['milk', 'peanut', 'tree_nut', 'wheat', 'soy', 'egg', 'sesame', 'fish'];
const PER_ALLERGEN = 7;
const NONE_COUNT = 10;
const MAX_UNKNOWN_SHARE = 0.2;

/** The typed text reads as an ingredient list: OFF's parser knows at least 80% of its ingredients. */
const parsesAsList = (p) => (p.ingredients_n ?? 0) > 0 && (p.unknown_ingredients_n ?? 0) / p.ingredients_n <= MAX_UNKNOWN_SHARE;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
    if (res.status === 429 || res.status >= 500) {
      await sleep(5000 * (attempt + 1));
      continue;
    }
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`not JSON from ${url}: ${text.slice(0, 120)}`);
    }
  }
  throw new Error(`Open Food Facts kept failing for ${url}`);
}

/** Allergens the rules engine finds in typed panel text: the list plus its Contains statement (not "may contain"). */
export function referenceAllergens(text) {
  const s = splitLabel(text);
  const found = analyze(s.ingredients, { market: 'US' }).allergens;
  const declared = s.containsLine ? parseContainsLine(s.containsLine, 'US') : [];
  return [...new Set([...found, ...declared])].sort();
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const hashOrder = (code) => sha256(`${SEED}:${code}`);
const textFile = (code) => join(CACHE, `${code}.json`);

function imageUrl(code, rev) {
  const c = String(code);
  const folder = c.length > 8 ? c.padStart(13, '0').replace(/^(\d{3})(\d{3})(\d{3})(\d+)$/, '$1/$2/$3/$4') : c;
  return `https://images.openfoodfacts.org/images/products/${folder}/ingredients_en.${rev}.full.jpg`;
}

/** Product API check of step 2; returns the row to record, or a reason to skip. */
async function confirm(code) {
  const p = (await getJson(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,rev,ingredients_text_en,images,countries_tags,ingredients_n,unknown_ingredients_n`)).product;
  if (!p) return { skip: 'not found' };
  const text = (p.ingredients_text_en ?? '').trim();
  if (text.length < 20) return { skip: 'no English ingredients text' };
  if (!parsesAsList(p)) return { skip: 'typed text does not parse as an ingredient list' };
  const sel = p.images?.ingredients_en;
  if (!sel?.rev) return { skip: 'no selected English ingredients photo' };
  const full = sel.sizes?.full ?? {};
  const longSide = Math.max(full.w ?? 0, full.h ?? 0);
  if (longSide < MIN_LONG_SIDE) return { skip: `photo too small (${longSide} px)` };
  const uploader = String(p.images?.[sel.imgid]?.uploader ?? '');
  if (uploader.startsWith('org-')) return { skip: 'producer artwork' };
  const url = p.image_ingredients_url ?? imageUrl(p.code, sel.rev);
  return {
    row: {
      code: p.code,
      product_rev: p.rev,
      image_rev: Number(sel.rev),
      image_id: sel.imgid ?? null,
      image_url: url.replace(/\.(?:100|200|400)\.jpg$/, '.full.jpg'),
      image_size: { w: full.w ?? null, h: full.h ?? null },
      countries: (p.countries_tags ?? []).filter((c) => COUNTRIES.includes(c)),
      typed_sha256: sha256(text),
      reference_allergens: referenceAllergens(text),
    },
    text,
  };
}

async function select() {
  const pool = new Map();
  for (const country of COUNTRIES) {
    for (let page = 1; page <= POOL_PAGES; page++) {
      const q = `countries:"${country}" AND states:"en:ingredients-photo-selected" AND states:"en:ingredients-completed"`;
      const params = new URLSearchParams({ q, page: String(page), page_size: String(POOL_PAGE_SIZE), sort_by: '-unique_scans_n', fields: 'code,ingredients_text_en,images,ingredients_n,unknown_ingredients_n' });
      const d = await getJson(`https://search.openfoodfacts.org/search?${params}`);
      for (const h of d.hits ?? []) {
        const text = (h.ingredients_text_en ?? '').trim();
        const en = h.images?.selected?.ingredients?.en;
        const full = en?.sizes?.full ?? {};
        if (text.length < 20 || !parsesAsList(h) || !en || Math.max(full.w ?? 0, full.h ?? 0) < MIN_LONG_SIDE) continue;
        if (!pool.has(h.code)) pool.set(h.code, { code: h.code, text });
      }
      console.log(`${country} page ${page}: pool ${pool.size}`);
      await sleep(2000);
    }
  }
  // a held-out set never repeats a product of an earlier set
  const exclude = new Set();
  for (const set of EARLIER) for (const p of JSON.parse(await readFile(listOf(set), 'utf8')).photos) exclude.add(p.code);
  for (const code of exclude) pool.delete(code);
  const ordered = [...pool.values()].map((p) => ({ ...p, allergens: referenceAllergens(p.text), key: hashOrder(p.code) })).sort((a, b) => a.key.localeCompare(b.key));

  const picked = new Map();
  const skipped = [];
  const take = async (cand) => {
    if (picked.has(cand.code) || skipped.some((s) => s.code === cand.code)) return false;
    const c = await confirm(cand.code);
    await sleep(700);
    if (c.skip) {
      skipped.push({ code: cand.code, reason: c.skip });
      return false;
    }
    picked.set(cand.code, c.row);
    await mkdir(CACHE, { recursive: true });
    await writeFile(textFile(cand.code), JSON.stringify({ code: cand.code, rev: c.row.product_rev, ingredients_text_en: c.text }) + '\n');
    return true;
  };
  const count = (a) => [...picked.values()].filter((r) => r.reference_allergens.includes(a)).length;
  for (const a of TARGET) {
    for (const cand of ordered) {
      if (count(a) >= PER_ALLERGEN) break;
      if (cand.allergens.includes(a)) await take(cand);
    }
    console.log(`${a}: ${count(a)}`);
  }
  let none = 0;
  for (const cand of ordered) {
    if (none >= NONE_COUNT) break;
    if (cand.allergens.length === 0 && (await take(cand))) {
      const row = picked.get(cand.code);
      if (row.reference_allergens.length === 0) none += 1;
    }
  }
  const photos = [...picked.values()].sort((a, b) => hashOrder(a.code).localeCompare(hashOrder(b.code)));
  const out = {
    eval: 'Eval 8: packet check on real packet photos',
    set: SET,
    source: 'Open Food Facts (openfoodfacts.org): selected English ingredients photos and the English ingredients text typed by contributors. Neither is stored in this repository; download both with eval/eval8_real_photos_fetch.mjs.',
    selected_at: new Date().toISOString().slice(0, 10),
    rule: {
      pool: `search.openfoodfacts.org, q = countries:"<country>" AND states:"en:ingredients-photo-selected" AND states:"en:ingredients-completed", sort_by -unique_scans_n, pages 1-${POOL_PAGES} of ${POOL_PAGE_SIZE}, countries ${COUNTRIES.join(', ')}`,
      keep: `ingredients_text_en of 20+ characters, with Open Food Facts' parser knowing at least ${100 - MAX_UNKNOWN_SHARE * 100}% of its ingredients; selected English ingredients photo with longer side >= ${MIN_LONG_SIDE} px; photo not uploaded by a producer (org-) account`,
      order: `sha256("${SEED}:" + barcode), ascending`,
      strata: `${PER_ALLERGEN} products per allergen in the order ${TARGET.join(', ')} (a product counts for every allergen it contains), then ${NONE_COUNT} with none; allergens from the rules engine on the typed text, US market`,
      image: 'the full-size selected ingredients image (ingredients_en.<image_rev>.full.jpg): the crop a contributor chose from their photo',
      ...(exclude.size ? { excluded: `the ${exclude.size} barcodes of the earlier sets (${EARLIER.map((s) => relative(repo, listOf(s))).join(', ')})` } : {}),
      pool_size: pool.size,
    },
    skipped,
    photos,
  };
  await mkdir(dirname(LIST), { recursive: true });
  await writeFile(LIST, JSON.stringify(out, null, 1) + '\n');
  console.log(`wrote ${relative(repo, LIST)}: ${photos.length} photos, ${skipped.length} skipped on re-read`);
}

async function download() {
  const { photos } = JSON.parse(await readFile(LIST, 'utf8'));
  await mkdir(CACHE, { recursive: true });
  let got = 0;
  for (const p of photos) {
    // the typed text as it was at the recorded product revision
    if (!existsSync(textFile(p.code))) {
      const prod = (await getJson(`https://world.openfoodfacts.org/api/v2/product/${p.code}.json?rev=${p.product_rev}&fields=ingredients_text_en`)).product;
      const text = (prod?.ingredients_text_en ?? '').trim();
      if (sha256(text) !== p.typed_sha256) console.warn(`${p.code}: typed text at rev ${p.product_rev} differs from the one selected`);
      await writeFile(textFile(p.code), JSON.stringify({ code: p.code, rev: p.product_rev, ingredients_text_en: text }) + '\n');
      await sleep(700);
    }
    const file = join(CACHE, `${p.code}.jpg`);
    if (existsSync(file)) continue;
    const res = await fetch(p.image_url, { headers: { 'user-agent': UA } });
    if (!res.ok) {
      console.warn(`${p.code}: HTTP ${res.status} for ${p.image_url}`);
      continue;
    }
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    got += 1;
    await sleep(300);
  }
  console.log(`${got} downloaded, ${photos.length} listed, cache ${relative(repo, CACHE)}`);
}

if (process.argv.includes('--select')) await select();
else await download();
