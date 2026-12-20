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

// Eval 4: extract any note text with the model only (no pattern fallback), then quote-check it.
registerDevOp('extractText', async ({ text, model }) => {
  const t0 = Date.now();
  try {
    const r = await extractWithModel(String(text), model);
    const v = verifyClaim(r.claim, String(text));
    return { model: r.model, ms: Date.now() - t0, usage: r.usage, raw: r.claim, claim: v.claim, fields: v.fields, dropped: v.dropped };
  } catch (e: any) {
    return { error: String(e?.message ?? e).slice(0, 400), ms: Date.now() - t0 };
  }
});

// Eval 3: the LLM-alone baseline. One prompt holds a numbered batch of ingredient lists.
const BASELINE_PROMPT = `You are checking food ingredient lists for the 9 US major food allergens: milk, egg, fish, crustacean shellfish, tree nuts, peanuts, wheat, soybeans, sesame.
For each numbered ingredient list, say which of these allergens it contains. Use only these ids: milk, egg, fish, crustacean, tree_nut, peanut, wheat, soy, sesame.
Return only JSON: {"results":[{"n":1,"allergens":["milk","wheat"]}, ...]} with one entry per list, in order.`;
registerDevOp('llmAllergens', async ({ labels, model }) => {
  const { chat } = await import('@forge/llm');
  const list = (labels as { id: string; text: string }[]).map((l, i) => `${i + 1}. ${l.text}`).join('\n\n');
  const t0 = Date.now();
  const res: any = await chat({ model: model ?? 'claude-haiku-5-5', temperature: 0, max_completion_tokens: 4000, messages: [{ role: 'system', content: BASELINE_PROMPT }, { role: 'user', content: list }] } as any);
  const c = res?.choices?.[0]?.message?.content;
  const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((p: any) => p?.text ?? '').join('') : '';
  let parsed: any = null;
  try {
    const t = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    parsed = JSON.parse(t);
  } catch {
    return { error: 'unparseable', text: text.slice(0, 500), ms: Date.now() - t0, usage: res?.usage };
  }
  const out = (labels as { id: string }[]).map((l, i) => ({ id: l.id, allergens: (parsed.results ?? []).find((r: any) => r.n === i + 1)?.allergens ?? null }));
  return { results: out, ms: Date.now() - t0, usage: res?.usage, model: model ?? 'claude-haiku-5-5' };
});

import api, { assumeTrustedRoute } from '@forge/api';
registerDevOp('twg', async ({ accountId, query, variables, operationName }) => {
  const res = await api.asUser(accountId).requestTeamworkGraph(query, variables ?? {}, operationName);
  return { status: res.status, body: await res.text() };
});

import { Queue } from '@forge/events';
import { loadDemoState, loadFilmState } from './demo/manifest';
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
registerDevOp('film', async ({ accountId, includeOthers }) => new Queue({ key: 'mc-demo' }).push({ body: { action: 'film', accountId, includeOthers: !!includeOthers } }));
registerDevOp('filmState', async () => loadFilmState());
registerDevOp('send', async ({ accountId, sampleId, text }) => sendSupplierChange(accountId, { sampleId, text }));
registerDevOp('holds', async () => listHolds({}));
registerDevOp('change', async ({ key }) => changePanel(key));
registerDevOp('answer', async ({ accountId, ...rest }) => answerHold(accountId, rest));
registerDevOp('complete', async ({ accountId, holdId }) => completeLabelUpdate(accountId, holdId));
registerDevOp('escalate', async ({ now }) => escalateHolds(now ?? Date.now()));
registerDevOp('holdsFor', async ({ key }) => repo.holdsForIssue(key));

import { listHoldsAction, explainAction, usingAction, checkAction, whatIfAction, recallAction, linePlanAction, labelCheckAction, statementsAction, fileChangeAction, bagAction, drillAction, forCoordinators } from './rovo/actions';
registerDevOp('rovo', async ({ action, payload, accountId }) => ({ list: listHoldsAction, explain: explainAction, using: forCoordinators(usingAction), check: checkAction, whatif: forCoordinators(whatIfAction), recall: forCoordinators(recallAction), line: forCoordinators(linePlanAction), labels: forCoordinators(labelCheckAction), statements: forCoordinators(statementsAction), file: fileChangeAction, bag: bagAction, drill: drillAction } as Record<string, (p: any, a?: string) => Promise<unknown>>)[action](payload ?? {}, accountId));

import { tinyPdf } from './dev/tinyPdf';
import { noteFromIssue } from './pipeline/noteText';
registerDevOp('pdfNote', async ({ key, line }) => {
  const form = new FormData();
  form.append('file', new Blob([tinyPdf(line ?? 'Item CAL-441: replacing roasted soy nuts with roasted peanuts') as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), 'spec-change.pdf');
  const res = await api.asApp().requestJira(assumeTrustedRoute(`/rest/api/3/issue/${key}/attachments`), { method: 'POST', headers: { 'X-Atlassian-Token': 'no-check' }, body: form } as any);
  return { attach: res.status, note: await noteFromIssue(key) };
});

/** Put a file on a request (base64), and hand a request to the same consumer the issue trigger uses. */
registerDevOp('attach', async ({ key, name, type, base64 }) => {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(Buffer.from(base64, 'base64'))], { type }), name);
  const res = await api.asApp().requestJira(assumeTrustedRoute(`/rest/api/3/issue/${key}/attachments`), { method: 'POST', headers: { 'X-Atlassian-Token': 'no-check' }, body: form } as any);
  return { status: res.status };
});
registerDevOp('intake', async ({ key }) => new Queue({ key: 'mc-change' }).push({ body: { intakeKey: key } }));

import { checkGate } from './jobs';
registerDevOp('checkGate', async () => checkGate());

import { kvs } from '@forge/kvs';
registerDevOp('quiet', async ({ on }) => (on ? kvs.set('dev:quiet', true) : kvs.delete('dev:quiet')).then(() => ({ quiet: !!on })));

// Coordinator registers (label check and the rest), for checking a deployment from the command line.
import { getLabelCheck, openLabelFix, completeLabelFix, getPalRegister } from './registers/labelCheck';
registerDevOp('labelCheck', async ({ accountId }) => {
  const v = await getLabelCheck(accountId);
  return { counts: v.counts, rows: v.rows.map((r) => ({ product: r.product, status: r.status, findings: r.findings.map((f) => `${f.severity}:${f.kind}:${f.ruleId}:${f.matched.map((m) => m.words).join('|')}`), fix: r.labelFix?.issueKey })) };
});
registerDevOp('labelFix', async ({ accountId, productId, issueKey }) => (issueKey ? completeLabelFix(accountId, issueKey) : openLabelFix(accountId, productId)));
registerDevOp('palRegister', async () => getPalRegister());

import { loadSiteData } from './registers/data';
import { allergenMatrix, questionnaire } from './shared/registers';
registerDevOp('matrix', async ({ line, supplier }) => {
  const m = allergenMatrix(await loadSiteData(), { line, supplier });
  const cell = (r: any) => Object.fromEntries(Object.entries(r.cells).filter(([, c]: any) => c.state !== 'none').map(([a, c]: any) => [a, c.state]));
  return { allergens: m.allergens.map((a) => a.id), products: m.products.map((r) => ({ name: r.name, cells: cell(r) })), ingredients: m.ingredients.length };
});
registerDevOp('questionnaire', async ({ productId }) => questionnaire(await loadSiteData(), productId));

import { getAudit } from './registers/audit';
registerDevOp('audit', async ({ accountId, from, to }) => {
  const v = await getAudit(accountId, from, to);
  return { changes: v.changes.map((c) => ({ key: c.requestKey, status: c.status, summary: c.summary, fields: c.fields.length, rules: c.rules.map((r) => r.ruleId), holds: c.holds.map((h) => ({ key: h.issueKey, allergen: h.allergen, answers: h.answers.map((a) => `${a.choice}:${a.by}`), labelUpdate: h.labelUpdate, releasedAt: h.releasedAt })) })), other: v.other.map((o) => `${o.kind}: ${o.detail}`) };
});

import { getStatements, requestReconfirmation, checkReconfirmationReply, markReconfirmed, whatIfPreview } from './registers/statements';
registerDevOp('recalls', async ({ accountId, text }) => {
  const { getRecallWatch, checkRecallNotice } = await import('./registers/recallWatch');
  const v = await getRecallWatch(accountId);
  const pasted = text ? await checkRecallNotice(text) : null;
  return {
    fetchedAt: v.fetchedAt, recallsChecked: v.recallsChecked, allergenRecalls: v.allergenRecalls, matches: v.matches.length, recent: v.recent.slice(0, 3).map((x) => `${x.recall.date} ${x.allergens.map((a) => a.id).join(',')}`),
    pasted: pasted && { allergens: pasted.allergens.map((a) => a.id), matches: pasted.matches.map((m) => `${m.why} ${m.ingredient.itemCode} ${m.notOnStatement.map((a) => a.id).join(',')}`) },
  };
});

registerDevOp('statements', async ({ accountId }) => {
  const v = await getStatements(accountId);
  return { counts: v.counts, rows: v.rows.slice(0, 8).map((r) => ({ item: r.itemCode, status: r.status, daysLeft: r.daysLeft, request: r.request?.key, change: r.request?.changeStatus })) };
});
registerDevOp('reconfirm', async ({ accountId, ingredientId, reply, text, months }) =>
  months ? markReconfirmed(accountId, ingredientId, months) : reply ? checkReconfirmationReply(accountId, ingredientId, text) : requestReconfirmation(accountId, ingredientId),
);
registerDevOp('whatIf', async (p) => whatIfPreview(p));

import { onIssueDeleted } from './printJobs';
import { getInventory, previewImport, removeItem, runImport } from './registers/importer';
registerDevOp('import', async ({ accountId, kind, csv, run }) => (run ? runImport(accountId, kind, csv) : previewImport(accountId, kind, csv)));
// The app ignores events it causes itself, so a delete made through this tool needs the handler called by hand
registerDevOp('deleted', async ({ accountId, key }) => onIssueDeleted(key, accountId));
registerDevOp('inventory', async ({ accountId }) => getInventory(accountId));
registerDevOp('removeItem', async ({ accountId, kind, id }) => removeItem(accountId, kind, id));

import { checkProof } from './registers/labelCheck';
registerDevOp('proof', async (p) => checkProof(p));
import { answerDrill, getDrills, missDrill, startDrill } from './registers/drill';
import { checkDeliveredBag, getGoodsIn, openFromBag } from './registers/goodsIn';
registerDevOp('drill', async ({ accountId, start, answer, miss }) => (start ? startDrill(accountId, start) : answer ? answerDrill(accountId, answer) : miss ? missDrill(accountId, miss) : getDrills(accountId)));
registerDevOp('goodsIn', async ({ accountId, open, list, ...p }) => (list ? getGoodsIn(accountId) : open ? openFromBag(accountId, open) : checkDeliveredBag(accountId, p)));
