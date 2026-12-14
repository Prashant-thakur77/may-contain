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
