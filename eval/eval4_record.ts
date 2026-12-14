// Eval 4 recorder: sends each supplier note to the dev web trigger's extractText op and saves the reply as a
// cassette under eval/cassettes/eval4/<model>/run<k>/<id>.json. Cached: a cassette that exists for the same
// note text and has no error is never requested again.
//
//   npx vite-node eval/eval4_record.ts                 # 3 Haiku runs over all notes + Sonnet run 1 for long notes
//   npx vite-node eval/eval4_record.ts -- --runs 1     # only run 1
//
// Must run from the repo root (scripts/dev.sh reads the trigger URL and key from .forge/; they are never printed).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadLabels, noteText, sha1, readCassette, cassettePath, ROOT, type Cassette } from './eval4_lib';

const HAIKU = 'claude-haiku-5-5';
const SONNET = 'claude-sonnet-5-5';
const CONCURRENCY = 2; // the trigger is shared with other work
const MAX_ATTEMPTS = 4;
const CALL_TIMEOUT_MS = 45_000;

const argRuns = process.argv.indexOf('--runs');
const RUNS = argRuns > 0 ? Number(process.argv[argRuns + 1]) : 3;

function call(text: string, model: string): Promise<{ ok: boolean; body: any; why?: string }> {
  return new Promise((resolve) => {
    const payload = JSON.stringify({ op: 'extractText', args: { text, model } });
    const child = spawn('bash', ['scripts/dev.sh', payload], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', () => {}); // curl errors can name the trigger URL: never kept
    const timer = setTimeout(() => child.kill('SIGKILL'), CALL_TIMEOUT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return resolve({ ok: false, body: null, why: `transport failure (exit ${code})` });
      try {
        const body = JSON.parse(out.trim());
        if (body?.error) return resolve({ ok: false, body: { ms: body.ms }, why: redact(String(body.error)).slice(0, 200) });
        if (!body?.raw) return resolve({ ok: false, body: null, why: 'reply without a claim' });
        resolve({ ok: true, body });
      } catch {
        resolve({ ok: false, body: null, why: 'reply was not JSON' });
      }
    });
  });
}

// Error text from the trigger can name the site (an ARI); keep it out of committed cassettes.
const redact = (s: string) => s.replace(/ari:cloud:[^\s)]+/g, '<site>');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Job {
  id: string;
  text: string;
  model: string;
  run: number;
}

const quotaHit = new Set<string>();
// The trigger's LLM token quota is a rolling window shared with other work: on a quota error every worker
// pauses (90 s, growing to 5 min) and the same call is tried again, up to QUOTA_WAIT_CAP_MS in total.
const QUOTA_WAIT_CAP_MS = 90 * 60_000;
let pauseUntil = 0;
let quotaWaited = 0;
let quotaStreak = 0;

async function runJob(j: Job): Promise<string> {
  const hash = sha1(j.text);
  const prior = readCassette(j.model, j.run, j.id);
  if (prior && !prior.response.error && prior.note_sha1 === hash) return 'cached';
  let last: { ok: boolean; body: any; why?: string } = { ok: false, body: null };
  let attempts = 0;
  while (attempts < MAX_ATTEMPTS) {
    const wait = pauseUntil - Date.now();
    if (wait > 0) await sleep(wait);
    last = await call(j.text, j.model);
    if (last.ok) {
      quotaStreak = 0;
      break;
    }
    if (/usage limit/i.test(last.why ?? '')) {
      if (quotaWaited >= QUOTA_WAIT_CAP_MS) {
        quotaHit.add(j.model);
        return `quota: gave up after waiting ${Math.round(quotaWaited / 60000)} min`;
      }
      const pause = Math.min(300_000, 90_000 * 2 ** Math.min(quotaStreak, 2));
      quotaStreak++;
      if (pauseUntil < Date.now() + pause) {
        pauseUntil = Date.now() + pause;
        quotaWaited += pause;
        console.log(`token limit reached; pausing ${pause / 1000} s`);
      }
      continue; // not counted as an attempt
    }
    attempts++;
    if (attempts < MAX_ATTEMPTS) await sleep(4000 * 3 ** (attempts - 1)); // 4 s, 12 s, 36 s
  }
  const cassette: Cassette = {
    id: j.id,
    model: j.model,
    run: j.run,
    note_sha1: hash,
    recorded_at: new Date().toISOString(),
    response: last.ok ? last.body : { error: last.why ?? 'failed', ms: last.body?.ms },
    attempts: last.ok ? attempts + 1 : attempts,
  };
  const p = cassettePath(j.model, j.run, j.id);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(cassette, null, 2) + '\n');
  return last.ok ? `ok ${last.body.ms} ms` : `error: ${last.why}`;
}

async function main() {
  const labels = loadLabels().labels;
  const jobs: Job[] = [];
  for (let run = 1; run <= RUNS; run++) for (const l of labels) jobs.push({ id: l.id, text: noteText(l), model: HAIKU, run });
  for (const l of labels) {
    const text = noteText(l);
    if (text.length > 2000) jobs.push({ id: l.id, text, model: SONNET, run: 1 });
  }
  const t0 = Date.now();
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      if (quotaHit.has(j.model)) {
        done++;
        continue;
      }
      const r = await runJob(j);
      done++;
      if (r !== 'cached') console.log(`[${done}/${jobs.length}] ${j.model} run${j.run} ${j.id}: ${r}`);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(`done in ${Math.round((Date.now() - t0) / 1000)} s${quotaHit.size ? `; stopped early for ${[...quotaHit].join(', ')} (token limit); rerun later to fill the gaps` : ''}`);
}

main();
