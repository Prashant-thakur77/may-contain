// Eval 4 floor: replays the committed model cassettes (no network) and checks that nothing unsupported by
// the note reaches the panel, and that harmless notes are not held more often than the recorded results say.
import { describe, it, expect, vi } from 'vitest';

vi.mock('@forge/llm', () => ({ chat: async () => { throw new Error('no model in tests'); } }));
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { patternExtract } from '../src/llm/extract';
import { verifyClaim } from '../src/pipeline/verify';
import type { ChangeClaim } from '../src/llm/schema';
import { loadLabels, noteText, decide, unsupportedFields, readCassette, sha1, CASSETTES, RESULTS, type Label } from '../eval/eval4_lib';

const labels = loadLabels().labels;
const results = JSON.parse(readFileSync(join(RESULTS, 'eval4_extraction.json'), 'utf8'));
const notes = new Map(labels.map((l) => [l.id, noteText(l)]));

const runs: { name: string; model: string; run: number }[] = [];
for (const model of existsSync(CASSETTES) ? readdirSync(CASSETTES) : [])
  for (const dir of readdirSync(join(CASSETTES, model))) {
    const run = Number(dir.replace('run', ''));
    runs.push({ name: model.includes('sonnet') ? `sonnet_run${run}_long` : `haiku_run${run}`, model, run });
  }

function claimsFor(model: string, run: number): { l: Label; claim: ChangeClaim }[] {
  const out: { l: Label; claim: ChangeClaim }[] = [];
  for (const l of labels) {
    const c = readCassette(model, run, l.id);
    if (!c?.response.raw) continue;
    expect(c.note_sha1, `cassette ${model} run${run} ${l.id} was recorded for a different note text`).toBe(sha1(notes.get(l.id)!));
    out.push({ l, claim: c.response.raw });
  }
  return out;
}

const heldAny = (claim: ChangeClaim, note: string) => {
  const d = decide(verifyClaim(claim, note).claim);
  return d.holds.length > 0 || d.confirm.length > 0;
};

describe('Eval 4 replay (cassettes, no network)', () => {
  it('has the recorded Haiku runs, with as many failed calls as the results file reports', () => {
    const haiku = runs.filter((r) => r.name.startsWith('haiku'));
    expect(haiku.length).toBeGreaterThanOrEqual(3);
    for (const r of haiku) {
      const recorded = labels.filter((l) => readCassette(r.model, r.run, l.id));
      expect(recorded.length, r.name).toBe(labels.length);
      const failed = labels.length - claimsFor(r.model, r.run).length; // model output that never validated
      expect(failed, r.name).toBe(results.per_extractor[r.name].all.extraction_errors);
    }
  });

  it('no hallucinated field reaches the panel, for any run', () => {
    let total = 0;
    for (const r of runs) for (const { l, claim } of claimsFor(r.model, r.run)) total += unsupportedFields(verifyClaim(claim, notes.get(l.id)!).claim, notes.get(l.id)!).length;
    for (const l of labels) total += unsupportedFields(verifyClaim(patternExtract(notes.get(l.id)!), notes.get(l.id)!).claim, notes.get(l.id)!).length;
    expect(total).toBe(0);
    for (const name of Object.keys(results.per_extractor)) expect(results.per_extractor[name].all.hallucinated_fields_reaching_panel).toBe(0);
  });

  it('harmless notes wrongly held stay at or below the recorded number', () => {
    for (const r of runs) {
      const recorded = results.per_extractor[r.name]?.all.decision.harmless_wrongly_held;
      expect(recorded, `no recorded result for ${r.name}`).toBeTypeOf('number');
      const held = claimsFor(r.model, r.run).filter(({ l, claim }) => l.kind === 'harmless' && heldAny(claim, notes.get(l.id)!)).length;
      expect(held, r.name).toBeLessThanOrEqual(recorded);
    }
    const patternHeld = labels.filter((l) => l.kind === 'harmless' && heldAny(patternExtract(notes.get(l.id)!), notes.get(l.id)!)).length;
    expect(patternHeld).toBeLessThanOrEqual(results.per_extractor.pattern.all.decision.harmless_wrongly_held);
  });
});
