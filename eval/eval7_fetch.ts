// Eval 7, step 1: fetch every openFDA food enforcement record whose reason for recall says
// "undeclared", and keep the fields the study reads. openFDA data is US government work in the
// public domain (https://open.fda.gov/license/).
//   npx vite-node eval/eval7_fetch.ts
// Output: eval/data/openfda_undeclared.json (one row per recall record, plus the query and date).
import { mkdir, writeFile } from 'node:fs/promises';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ENDPOINT = 'https://api.fda.gov/food/enforcement.json';
const SEARCH = 'reason_for_recall:undeclared';
const KEEP = ['recall_number', 'event_id', 'recall_initiation_date', 'report_date', 'classification',
  'status', 'voluntary_mandated', 'country', 'reason_for_recall', 'product_description'] as const;

setDefaultAutoSelectFamilyAttemptTimeout(3000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(params: Record<string, string>): Promise<any> {
  const url = `${ENDPOINT}?${new URLSearchParams(params).toString()}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
    const body = await res.json();
    await sleep(400);
    return body;
  }
  throw new Error(`openFDA kept failing for ${url}`);
}

async function main() {
  const first = await get({ search: SEARCH, limit: '1' });
  const total: number = first.meta.results.total;
  const rows: Record<string, string>[] = [];
  // openFDA allows skip up to 25,000 and limit up to 1,000; sort makes paging stable.
  for (let skip = 0; skip < total; skip += 1000) {
    const page = await get({ search: SEARCH, limit: '1000', skip: String(skip), sort: 'report_date:asc' });
    for (const r of page.results ?? []) {
      const row: Record<string, string> = {};
      for (const k of KEEP) row[k] = String(r[k] ?? '');
      row.product_description = row.product_description.slice(0, 240);
      rows.push(row);
    }
    console.log(`fetched ${rows.length} of ${total}`);
  }
  const seen = new Set(rows.map((r) => r.recall_number));
  if (seen.size !== total) throw new Error(`expected ${total} distinct records, got ${seen.size}`);
  await mkdir(join(here, 'data'), { recursive: true });
  await writeFile(join(here, 'data', 'openfda_undeclared.json'), JSON.stringify({
    endpoint: ENDPOINT, search: SEARCH, fetched_at: new Date().toISOString(),
    last_updated: first.meta.last_updated, licence: 'openFDA data: US government work, public domain (https://open.fda.gov/license/)',
    records: rows,
  }) + '\n');
}

main().catch((e) => { console.error(e); process.exit(1); });
