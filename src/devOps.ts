// Smoke-test operations for the development web trigger (see src/dev.ts).
import { registerDevOp } from './dev';
import { emptyManifest, loadManifest, saveManifest } from './demo/manifest';
import { ensureLabelPrintProject, ensureRequestType, ensureServiceProject, validatorAttached, appIds } from './demo/jiraSetup';

registerDevOp('ids', async () => appIds());
registerDevOp('setupJira', async ({ lead }) => {
  const m = (await loadManifest()) ?? emptyManifest();
  try {
    await ensureServiceProject(m, lead);
    await ensureRequestType(m);
    await ensureLabelPrintProject(m, lead);
  } finally {
    await saveManifest(m);
  }
  return { manifest: m, validator: m.workflows ? await validatorAttached(m.workflows.print) : null };
});
registerDevOp('manifest', async () => loadManifest());

import { extract, extractWithModel, patternExtract } from './llm/extract';
import { verifyClaim } from './pipeline/verify';
import { SAMPLE_NOTES } from './shared/catalog';
registerDevOp('extract', async ({ model, ids, pattern }) => {
  const out: any[] = [];
  for (const n of SAMPLE_NOTES.filter((s) => !ids || ids.includes(s.id))) {
    const t0 = Date.now();
    try {
      const r = pattern ? { claim: patternExtract(n.text), model: 'pattern', ms: 0, fallback: true } : model ? await extractWithModel(n.text, model) : await extract(n.text);
      const v = verifyClaim(r.claim, n.text);
      out.push({ id: n.id, model: r.model, ms: Date.now() - t0, fallback: r.fallback, usage: (r as any).usage, claim: v.claim, dropped: v.dropped });
    } catch (e: any) {
      out.push({ id: n.id, error: String(e?.message ?? e).slice(0, 400) });
    }
  }
  return out;
});

import api from '@forge/api';
registerDevOp('twg', async ({ accountId, query, variables, operationName }) => {
  const res = await api.asUser(accountId).requestTeamworkGraph(query, variables ?? {}, operationName);
  return { status: res.status, body: await res.text() };
});

import { Queue } from '@forge/events';
import { loadDemoState } from './demo/manifest';
import { sendSupplierChange, answerHold, completeLabelUpdate } from './answers';
import { listHolds, changePanel } from './views';
import { escalateHolds } from './jobs';
import * as repo from './db/repo';
registerDevOp('markSpikeCreated', async () => {
  const m = await loadManifest();
  if (m?.sup) { m.sup.created = true; m.sup.requestTypeCreated = true; await saveManifest(m); }
  return m;
});
registerDevOp('build', async ({ accountId }) => new Queue({ key: 'mc-demo' }).push({ body: { action: 'build', accountId } }));
registerDevOp('remove', async () => new Queue({ key: 'mc-demo' }).push({ body: { action: 'remove' } }));
registerDevOp('demoState', async () => loadDemoState());
registerDevOp('send', async ({ accountId, sampleId, text }) => sendSupplierChange(accountId, { sampleId, text }));
registerDevOp('holds', async () => listHolds({}));
registerDevOp('change', async ({ key }) => changePanel(key));
registerDevOp('answer', async ({ accountId, ...rest }) => answerHold(accountId, rest));
registerDevOp('complete', async ({ accountId, holdId }) => completeLabelUpdate(accountId, holdId));
registerDevOp('escalate', async ({ now }) => escalateHolds(now ?? Date.now()));
registerDevOp('holdsFor', async ({ key }) => repo.holdsForIssue(key));
