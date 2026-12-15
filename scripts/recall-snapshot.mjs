// Fetches the FDA undeclared-allergen recalls reported in the last 90 days from openFDA and writes
// them to src/generated/recalls.json, which ships inside the app. The app itself makes no outside
// calls: the recall watch reads this file, so it is as fresh as the last release.
//   node scripts/recall-snapshot.mjs        (run by npm run deploy:release before each release)
// openFDA data is US government work in the public domain (https://open.fda.gov/license/).
import { mkdirSync, writeFileSync } from 'node:fs';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENDPOINT = 'https://api.fda.gov/food/enforcement.json';
const WINDOW_DAYS = 90;
setDefaultAutoSelectFamilyAttemptTimeout(3000);

const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
const now = new Date();
const from = new Date(now.getTime() - WINDOW_DAYS * 86400000);
const search = `reason_for_recall:undeclared AND report_date:[${ymd(from)} TO ${ymd(now)}]`;

const keep = (r) => {
  const d = String(r.recall_initiation_date ?? '');
  return {
    recallNumber: String(r.recall_number ?? ''),
    eventId: String(r.event_id ?? ''),
    date: /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d,
    firm: String(r.recalling_firm ?? '').slice(0, 160),
    product: String(r.product_description ?? '').replace(/\s+/g, ' ').slice(0, 400),
    reason: String(r.reason_for_recall ?? '').replace(/\s+/g, ' ').slice(0, 500),
    classification: String(r.classification ?? ''),
    status: String(r.status ?? ''),
  };
};

const recalls = [];
for (let skip = 0; skip < 5000; skip += 1000) {
  const res = await fetch(`${ENDPOINT}?${new URLSearchParams({ search, limit: '1000', skip: String(skip) })}`);
  if (res.status === 404) break;
  if (!res.ok) throw new Error(`openFDA answered ${res.status}`);
  const body = await res.json();
  recalls.push(...(body.results ?? []).map(keep));
  if (recalls.length >= Number(body.meta?.results?.total ?? 0)) break;
}
const seen = new Map();
for (const r of recalls) if (r.recallNumber && !seen.has(r.recallNumber)) seen.set(r.recallNumber, r);
const out = {
  source: 'openFDA food enforcement reports',
  search,
  fetchedAt: now.toISOString(),
  windowDays: WINDOW_DAYS,
  licence: 'US government work, public domain (https://open.fda.gov/license/)',
  recalls: [...seen.values()].sort((a, b) => b.date.localeCompare(a.date)),
};
mkdirSync(join(root, 'src', 'generated'), { recursive: true });
writeFileSync(join(root, 'src', 'generated', 'recalls.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`${out.recalls.length} recalls reported ${ymd(from)} to ${ymd(now)}`);
