// Eval 5, step 1: fetch openFDA food enforcement records whose reason for recall says "undeclared"
// and names a supplier or vendor. Saves every raw response under eval/data/openfda/ with the query,
// the URL and the fetch date. openFDA data is US government work in the public domain.
//   npx vite-node eval/eval5_fetch_openfda.ts
// No API key: openFDA allows about 240 requests a minute without one; this script waits 400 ms
// between requests.
import { mkdir, writeFile } from 'node:fs/promises';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'data', 'openfda');
const ENDPOINT = 'https://api.fda.gov/food/enforcement.json';

/**
 * Two queries. LITERAL is the query written in the plan's brief. openFDA matches whole tokens, so it
 * misses "suppliers", "supplier's" and "vendors"; WILDCARD adds a trailing wildcard and is the
 * query whose event count (36) the plan quotes. The eval runs on WILDCARD and marks which events
 * LITERAL also returns.
 */
const QUERIES = {
  literal: 'reason_for_recall:(undeclared AND (supplier OR vendor))',
  wildcard: 'reason_for_recall:(undeclared AND (supplier* OR vendor*))',
} as const;

// Some networks answer slowly on the first address family; give each attempt 3 s instead of 250 ms.
setDefaultAutoSelectFamilyAttemptTimeout(3000);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(params: Record<string, string>): Promise<{ url: string; status: number; body: any }> {
  const url = `${ENDPOINT}?${new URLSearchParams(params).toString()}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (res.status === 429 || res.status >= 500) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    const body = await res.json();
    await sleep(400);
    return { url, status: res.status, body };
  }
  throw new Error(`openFDA kept failing for ${url}`);
}

async function save(name: string, payload: unknown): Promise<void> {
  await writeFile(join(out, name), JSON.stringify(payload, null, 1) + '\n');
}

async function main() {
  await mkdir(out, { recursive: true });
  const fetchedAt = new Date().toISOString();
  const index: any = { endpoint: ENDPOINT, fetched_at: fetchedAt, licence: 'openFDA data: US government work, public domain (https://open.fda.gov/license/)', queries: {} };

  // Total size of the food enforcement dataset, for context
  const all = await get({ limit: '1' });
  index.total_food_enforcement_records = all.body?.meta?.results?.total ?? null;
  index.last_updated = all.body?.meta?.last_updated ?? null;

  for (const [key, search] of Object.entries(QUERIES)) {
    const files: string[] = [];
    // exact counts: product-level records, and distinct event ids
    const count = await get({ search, limit: '1' });
    const total: number = count.body?.meta?.results?.total ?? 0;
    const byEvent = await get({ search, count: 'event_id', limit: '1000' });
    await save(`${key}_count_event_id.json`, { query: search, fetched_at: fetchedAt, url: byEvent.url, status: byEvent.status, response: byEvent.body });
    files.push(`${key}_count_event_id.json`);
    // all records, 100 per page
    const pageSize = 100;
    for (let skip = 0; skip < total; skip += pageSize) {
      const page = await get({ search, limit: String(pageSize), skip: String(skip) });
      const name = `${key}_records_skip${String(skip).padStart(4, '0')}.json`;
      await save(name, { query: search, fetched_at: fetchedAt, url: page.url, status: page.status, response: page.body });
      files.push(name);
    }
    index.queries[key] = { search, records: total, events: (byEvent.body?.results ?? []).length, files };
    console.log(`${key}: ${total} records, ${(byEvent.body?.results ?? []).length} events`);
  }
  await save('index.json', index);
  console.log(`saved to ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
