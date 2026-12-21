// Bridge resolvers for every Custom UI surface (docs/api.md). Each returns {ok, data} or {ok:false, error}.
import Resolver from '@forge/resolver';
import { objectStore } from '@forge/object-store';
import { Queue } from '@forge/events';
import { analyze, scoreLabels, splitLabel, parseContainsLine, RULES_VERSION, LEGACY_RULES_SHA1 } from '@may-contain/rules';
import * as repo from '../db/repo';
import { removeDemoRefusal } from '../shared/importCsv';
import { migrate, newId } from '../db/sql';
import { jira } from '../jira/client';
import { holdDetail, listHolds, answerHistory, changePanel, enforced, OPEN_STATES } from '../views';
import { answerHold, completeLabelUpdate, reopenHold, sendSupplierChange, fixField, confirmExtraction, retryChange, addNoteText, checkedByHand, UserError } from '../answers';
import { loadDemoState, saveDemoState, loadManifest, saveManifest, emptyManifest, loadFilmState, saveFilmState } from '../demo/manifest';
import { removeDemo, STEPS, OWN_STEPS } from '../demo/build';
import { appIds, supKey, lpKey } from '../demo/jiraSetup';
import { siteUrl, cloudId } from '../pipeline/process';
import { getSettings, saveSettings, ruleOptions } from '../settings';
import { person, isJiraAdmin, issueStatus } from '../jira/holds';
import { tokenFor, HOLDS_CHANNEL, DEMO_CHANNEL } from '../realtime';
import { issueKeyOrThrow, requireBrowse, requireEditOrAdmin, filterVisible } from '../jira/access';
import { SAMPLE_NOTES } from '../shared/catalog';
import { RESULTS } from './results';
import { selfTests } from './selftest';
import type { Settings } from '../shared/types';
import { loadSiteData } from '../registers/data';
import { allergenMatrix, questionnaire } from '../shared/registers';
import { getLabelCheck, openLabelFix, completeLabelFix, getPalRegister, savePalEntry, checkProof, requireCoordinator, canCoordinate } from '../registers/labelCheck';
import { getAudit } from '../registers/audit';
import { previewImport, runImport, getInventory, removeItem } from '../registers/importer';
import { linkChoices, linkPrintJob } from '../printJobs';
import { getRecallWatch, checkRecallNotice, requestFromRecall } from '../registers/recallWatch';
import { getStatements, saveStatementDates, requestReconfirmation, checkReconfirmationReply, markReconfirmed, whatIfPreview } from '../registers/statements';
import { getGoodsIn, checkDeliveredBag, openFromBag } from '../registers/goodsIn';
import { getLinePlan, saveLinePlan } from '../registers/linePlan';
import { answerDrill, getDrills, missDrill, startDrill } from '../registers/drill';

const resolver = new Resolver();

type Ctx = { accountId: string; cloudId?: string; extension?: any; moduleKey?: string };

function define(name: string, fn: (payload: any, ctx: Ctx) => Promise<unknown>) {
  resolver.define(name, async (req: any) => {
    const ctx: Ctx = { accountId: req.context?.accountId, cloudId: req.context?.cloudId, extension: req.context?.extension, moduleKey: req.context?.moduleKey };
    try {
      if (ctx.cloudId) await cloudId(ctx.cloudId);
      return { ok: true, data: await fn(req.payload ?? {}, ctx) };
    } catch (e: any) {
      if (e instanceof UserError) return { ok: false, error: { code: e.code, message: e.message } };
      console.error(`resolver ${name} failed`, e);
      return { ok: false, error: { code: 'internal', message: String(e?.message ?? e).slice(0, 300) } };
    }
  });
}

/** Pages that show recipes, labels and supplier statements: only for people who can see the Label print project. */
function defineForCoordinators(name: string, fn: (p: any, ctx: Ctx) => Promise<unknown>) {
  define(name, async (p, ctx) => {
    await requireCoordinator(ctx.accountId, 'see recipes, labels and supplier statements');
    return fn(p, ctx);
  });
}

/** The issue the surface is on; a key passed in the payload must be one the user can see. */
async function issueFor(p: any, ctx: Ctx): Promise<string> {
  const own = ctx.extension?.issue?.key;
  if (p?.issueKey && p.issueKey !== own) {
    const k = issueKeyOrThrow(p.issueKey);
    await requireBrowse(ctx.accountId, k);
    return k;
  }
  return issueKeyOrThrow(own ?? p?.issueKey);
}

async function appUrls() {
  const { appId, envId } = appIds();
  const site = await siteUrl();
  const base = `${site}/jira/apps/${appId}/${envId}`;
  return { holds: `${base}/holds`, scan: `${base}/scan`, results: `${base}/results`, settings: `${site}/jira/settings/apps/${appId}/${envId}`, start: `${base}/start` };
}

// ---------- start / demo ----------

define('getStart', async (_p, ctx) => {
  await migrate();
  const m = await loadManifest();
  const site = await siteUrl();
  const demo = await currentDemoState();
  const mode = m?.mode === 'own' ? 'own' : m && (m.sqlSeeded || demo.status !== 'none') ? 'demo' : 'none';
  return {
    demo,
    mode,
    canAdmin: await isJiraAdmin(ctx.accountId),
    user: await person(ctx.accountId),
    samples: mode === 'own' ? [] : SAMPLE_NOTES.map((s) => ({ id: s.id, title: s.title, from: s.from, text: s.text, expect: s.expect })),
    masterData: m?.masterData ?? 'sql',
    siteUrl: site,
    appUrls: await appUrls(),
    counts: await repo.setupCounts(),
    projects: m?.sup && m?.lp ? { sup: supKey(m), lp: lpKey(m), supUrl: `${site}/jira/servicedesk/projects/${supKey(m)}/queues`, lpUrl: `${site}/jira/core/projects/${lpKey(m)}/board` } : undefined,
  };
});

async function currentDemoState() {
  const s = await loadDemoState();
  if (s.status === 'none' && (await loadManifest())?.sqlSeeded) return { status: 'ready' as const, steps: [], links: [] };
  return s;
}

define('buildDemo', async (_p, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Building the demo creates projects and a workflow. Ask a Jira admin to click this.');
  const m = await loadManifest();
  if (m?.mode === 'own') {
    // An own-data site with nothing imported yet may still try the demo in its two projects.
    const c = await repo.setupCounts();
    if (c.ingredients || c.products || c.labels || c.printJobs) throw new UserError('own_data', 'This site holds your own data, so the demo bakery is not added to it. Try the demo on another site.');
    await saveManifest({ ...m, mode: 'demo' });
  }
  const state = { status: 'building' as const, steps: STEPS.map((s) => ({ ...s, state: 'todo' as const })), links: [] };
  await saveDemoState(state);
  await new Queue({ key: 'mc-demo' }).push({ body: { action: 'build', accountId: ctx.accountId } });
  return state;
});
define('setupOwn', async (_p, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Setting up creates two projects and a workflow. Ask a Jira admin to click this.');
  const m = await loadManifest();
  if (m && m.mode !== 'own' && (m.sqlSeeded || m.sup)) throw new UserError('demo_present', 'The demo is on this site. Click "Keep the projects, remove the demo data" instead.');
  const state = { status: 'building' as const, steps: OWN_STEPS.map((s) => ({ ...s, state: 'todo' as const })), links: [] };
  await saveManifest({ ...(m ?? emptyManifest()), mode: 'own', ownerAccountId: ctx.accountId });
  await saveDemoState(state);
  await new Queue({ key: 'mc-demo' }).push({ body: { action: 'own', accountId: ctx.accountId } });
  return state;
});
define('keepProjects', async (_p, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Removing the demo data deletes work items. Ask a Jira admin to click this.');
  const m = await loadManifest();
  if (!m?.sup || !m.lp) throw new UserError('no_demo', 'There are no demo projects to keep.');
  await saveDemoState({ status: 'removing', steps: [], links: [] });
  await new Queue({ key: 'mc-demo' }).push({ body: { action: 'keep', accountId: ctx.accountId } });
  return { status: 'removing', steps: [], links: [] };
});
define('getDemoState', async () => currentDemoState());
define('removeDemo', async (_p, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Removing the demo deletes projects. Ask a Jira admin to click this.');
  const m = await loadManifest();
  if (m?.mode === 'own') throw new UserError('own_data', 'This site holds your own data, so May Contain will not delete its projects. Delete them in Jira if you no longer need them.');
  // Deleting the projects would take imported print jobs with them: refuse, and point to the way that keeps them.
  const found = await repo.importedData(m?.issues ?? []);
  const refusal = removeDemoRefusal({ rows: found.rows, printJobs: found.printJobs.length });
  if (refusal) throw new UserError('imported_data', refusal);
  await saveDemoState({ status: 'removing', steps: [], links: [] });
  await new Queue({ key: 'mc-demo' }).push({ body: { action: 'remove', accountId: ctx.accountId } });
  return { status: 'removing', steps: [], links: [] };
});
define('buildFilm', async (p, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Adding film data creates print jobs. Ask a Jira admin to click this.');
  if (!(await loadManifest())?.sqlSeeded) throw new UserError('no_demo', 'Build the demo first.');
  const state = { status: 'building' as const, detail: 'Queued' };
  await saveFilmState(state);
  await new Queue({ key: 'mc-demo' }).push({ body: { action: 'film', accountId: ctx.accountId, includeOthers: !!p?.includeOthers } });
  return state;
});
define('getFilmState', async () => loadFilmState());
define('sendSupplierChange', async (p, ctx) => {
  await requireCoordinator(ctx.accountId, 'send a supplier change');
  return sendSupplierChange(ctx.accountId, p);
});

// ---------- holds page ----------

define('listHolds', async (p, ctx) => {
  const res = await listHolds(p);
  return { ...res, settingsUrl: (await appUrls()).settings, holds: await filterVisible(ctx.accountId, res.holds, (h) => h.issueKey), passes: await filterVisible(ctx.accountId, res.passes, (x) => x.requestKey), waiting: await filterVisible(ctx.accountId, res.waiting, (x) => x.requestKey) };
});
define('getRealtimeToken', async (p) => {
  const channel = p?.channel === DEMO_CHANNEL ? DEMO_CHANNEL : HOLDS_CHANNEL;
  return { channel, token: await tokenFor(channel) };
});

// ---------- answer panel ----------

define('getAnswerPanel', async (p, ctx) => {
  const issueKey = await issueFor(p, ctx);
  const site = await siteUrl();
  const job = await repo.printJob(issueKey);
  const urls = await appUrls();
  if (!job) {
    const choose = await linkChoices(issueKey);
    return { ...(choose ? { choose } : { notPrintJob: true }), job: { issueKey, status: await issueStatus(issueKey).catch(() => ''), product: '', gtin: '', labelVersion: 0 }, label: { ingredients: '', containsLine: '', palLine: '' }, holds: [], history: [], scanUrl: urls.scan, canAnswer: false, enforced: await enforced() };
  }
  const label = await repo.labelById(job.label_version_id);
  const prod = await repo.product(job.product_id);
  const holds = await repo.holdsForIssue(issueKey);
  const visible = holds.filter((h) => OPEN_STATES.includes(h.state) || h.answered_at);
  const details = await Promise.all(visible.map((h) => holdDetail(h, site)));
  const canAnswer = holds.some((h) => h.owner_account === ctx.accountId || h.backup_account === ctx.accountId) || (await isJiraAdmin(ctx.accountId));
  return {
    job: { issueKey, status: await issueStatus(issueKey).catch(() => job.status), product: prod?.name ?? '', gtin: prod?.gtin ?? '', labelVersion: label?.version ?? 0 },
    label: { ingredients: label?.ingredients_text ?? '', containsLine: label?.contains_line ?? '', palLine: label?.pal_line ?? '' },
    holds: details,
    history: await answerHistory(holds.map((h) => h.id)),
    scanUrl: `${urls.scan}?gtin=${prod?.gtin ?? ''}&job=${issueKey}`,
    canAnswer,
    enforced: await enforced(),
    settingsUrl: urls.settings,
  };
});
define('answerHold', async (p, ctx) => answerHold(ctx.accountId, p));
define('linkPrintJob', async (p, ctx) => linkPrintJob(ctx.accountId, p.issueKey, p.productId));
define('completeLabelUpdate', async (p, ctx) => completeLabelUpdate(ctx.accountId, p.holdId));
define('reopenHold', async (p, ctx) => reopenHold(ctx.accountId, p.holdId, p.reason));

// ---------- change panel ----------

define('getChangePanel', async (p, ctx) => changePanel(await issueFor(p, ctx)));
async function requireChangeEditor(changeId: unknown, ctx: Ctx) {
  const ch = await repo.change(String(changeId ?? ''));
  if (!ch) throw new UserError('not_found', 'That supplier change is gone.');
  await requireEditOrAdmin(ctx.accountId, ch.request_key);
}
define('confirmExtraction', async (p, ctx) => {
  await requireChangeEditor(p.changeId, ctx);
  return confirmExtraction(ctx.accountId, p.changeId);
});
define('fixField', async (p, ctx) => {
  await requireChangeEditor(p.changeId, ctx);
  await fixField(ctx.accountId, p);
  const ch = await repo.change(p.changeId);
  return changePanel(ch!.request_key);
});
define('retryChange', async (p, ctx) => {
  await requireChangeEditor(p.changeId, ctx);
  return retryChange(String(p.changeId));
});
define('addNoteText', async (p, ctx) => {
  await requireChangeEditor(p.changeId, ctx);
  return addNoteText(ctx.accountId, String(p.changeId), p.text);
});
define('checkedByHand', async (p, ctx) => {
  await requireChangeEditor(p.changeId, ctx);
  return checkedByHand(ctx.accountId, String(p.changeId), p.reason);
});

// ---------- glance ----------

define('getGlance', async (p, ctx) => {
  const issueKey = await issueFor(p, ctx);
  const urls = await appUrls();
  const job = await repo.printJob(issueKey);
  if (!job) return (await linkChoices(issueKey)) ? { status: 'held', text: 'Choose the product this job prints', scanUrl: urls.scan } : { status: 'none', text: 'Not a May Contain print job', scanUrl: urls.scan };
  const prod = await repo.product(job.product_id);
  const scanUrl = `${urls.scan}?gtin=${prod?.gtin ?? ''}&job=${issueKey}`;
  const open = (await repo.holdsForIssue(issueKey)).filter((h) => OPEN_STATES.includes(h.state));
  if (!open.length) return { status: 'clear', text: 'No open allergen questions', scanUrl };
  const d = await holdDetail(open[0]);
  const names = [...new Set(await Promise.all(open.map(async (h) => (await holdDetail(h)).allergenLabel)))].join(', ');
  return { status: 'held', text: `Allergen hold: ${names} · ask ${(d.backup ?? d.owner).displayName}`, scanUrl };
});

// ---------- packet check ----------

define('lookupGtin', async (p, ctx) => {
  const gtin = String(p.gtin ?? '').replace(/\D/g, '');
  const prod = (await repo.productByGtin(gtin)) ?? (gtin.length === 12 ? await repo.productByGtin('0' + gtin) : null);
  if (!prod) return null;
  const label = await repo.currentLabel(prod.id);
  const all = (await repo.openHolds()).filter((h) => h.product_id === prod.id && h.kind === 'allergen');
  const open = await filterVisible(ctx.accountId, all, (h) => h.issue_key);
  const latest = all[0] ? repo.safeJson<any>(all[0].evidence_json, {}) : null;
  const recipe = await repo.recipeIngredients(prod.recipe_id);
  const recipeText = latest?.recipeAfter ?? 'INGREDIENTS: ' + recipe.map((i) => i.label_text).join(', ') + '.';
  return {
    product: prod.name,
    gtin: prod.gtin,
    line: prod.line,
    labelVersion: label?.version ?? 0,
    printedIngredients: label?.ingredients_text ?? '',
    printedContains: label?.contains_line ?? '',
    recipeText,
    declared: parseContainsLine(label?.contains_line ?? ''),
    openChanges: open.map((h) => ({ allergen: h.allergen, requestKey: repo.safeJson<any>(h.evidence_json, {}).requestKey ?? '', issueKey: h.issue_key })),
  };
});
define('savePacketCheck', async (p, ctx) => {
  if (p.issueKey) {
    p.issueKey = issueKeyOrThrow(p.issueKey);
    await requireBrowse(ctx.accountId, p.issueKey);
  } else await requireCoordinator(ctx.accountId, 'save a packet check');
  const prod = p.gtin ? await repo.productByGtin(String(p.gtin)) : null;
  const label = prod ? await repo.currentLabel(prod.id) : null;
  const id = await repo.insertPacketCheck({ gtin: String(p.gtin ?? ''), issue_key: p.issueKey ?? null, label_version_id: label?.id ?? null, ocr_text: String(p.ocrText ?? ''), result_json: JSON.stringify(p.result ?? {}), photo_key: p.photoKey ?? null, account: ctx.accountId });
  if (p.issueKey) {
    const missing = (p.result?.missing ?? p.result?.notDeclared ?? []).join?.(', ');
    await jira('POST', `/rest/api/3/issue/${encodeURIComponent(p.issueKey)}/comment`, { body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: `Packet check by ${(await person(ctx.accountId)).displayName}: ${missing ? `not declared on the packet: ${missing}` : 'see May Contain packet check'}${p.photoKey ? ' (photo saved for 30 days)' : ''}.` }] }] } }).catch(() => undefined);
  }
  return { id };
});

// The bridge's objectStore.upload calls this directly and expects a raw map of presigned URL -> {key, checksum},
// so it does not use the {ok, data} wrapper. Photos expire after 30 days (docs/data-handling.md).
const PHOTO_TTL_SECONDS = 30 * 24 * 3600;
const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
resolver.define('photoUploadUrls', async (req: any) => {
  if (!(await canCoordinate(req.context?.accountId))) return {};
  const items: { length: number; checksum: string; checksumType: 'SHA256' }[] = (req.payload?.allObjectMetadata ?? []).slice(0, 1);
  const out: Record<string, { key: string; checksum: string }> = {};
  for (const m of items) {
    if (!m || typeof m.checksum !== 'string' || !(m.length > 0) || m.length > PHOTO_MAX_BYTES) continue;
    const key = `packet/${new Date().toISOString().slice(0, 10)}/${newId('ph')}.jpg`;
    const r = await objectStore.createUploadUrl({ key, length: m.length, checksum: m.checksum, checksumType: m.checksumType ?? 'SHA256', ttlSeconds: PHOTO_TTL_SECONDS, overwrite: false });
    if (r?.url) out[r.url] = { key, checksum: m.checksum };
  }
  return out;
});

// ---------- results ----------

define('getResults', async () => ({ ...RESULTS, rulesVersion: RULES_VERSION, legacySha1: LEGACY_RULES_SHA1 }));
defineForCoordinators('rerunOnSite', async () => {
  const s = await getSettings();
  const labels = await repo.allCurrentLabels();
  const usable = labels.filter((l) => l.contains_line && l.ingredients_text).map((l) => ({ ingredients: splitLabel(l.ingredients_text).ingredients || l.ingredients_text, containsLine: l.contains_line }));
  const score = scoreLabels(usable, { declareRefinedOils: s.declareRefinedOils });
  return { ...score, labels: usable.length, skipped: labels.length - usable.length };
});

// ---------- settings ----------

define('getSettings', async () => {
  const s = await getSettings();
  const ids = [...new Set([s.defaultBackup, ...Object.values(s.backupOwners)].filter(Boolean))];
  const names: Record<string, string> = {};
  for (const id of ids) names[id] = (await person(id)).displayName;
  const lines = [...new Set((await repo.allProducts()).map((p) => p.line).filter(Boolean))].sort();
  return { ...s, names, lines };
});
// Settings: find a person by name, so nobody has to paste an account id.
define('findPeople', async (p, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Only a Jira admin can look people up here.');
  const q = String(p?.query ?? '').trim();
  if (q.length < 2) return [];
  const found = await jira<any[]>('GET', `/rest/api/3/user/search?query=${encodeURIComponent(q.slice(0, 80))}&maxResults=8`);
  return (found ?? []).filter((u) => u.accountType === 'atlassian' && u.active !== false).map((u) => ({ accountId: String(u.accountId), displayName: String(u.displayName ?? u.accountId) }));
});
define('saveSettings', async (p: Settings, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Only a Jira admin can change May Contain settings.');
  const saved = await saveSettings(p);
  await repo.insertAudit('settings', ctx.accountId, saved);
  return saved;
});
define('listSynonyms', async () => {
  const rows = await repo.synonyms();
  return Promise.all(rows.map(async (r) => ({ id: r.id, allergen: r.allergen, term: r.term, addedBy: (await person(r.added_by)).displayName, addedAt: r.added_at })));
});
define('addSynonym', async (p, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Only a Jira admin can change the synonym table.');
  const term = String(p.term ?? '').trim();
  if (!term || term.length > 100) throw new UserError('bad_term', 'Enter a term of 1 to 100 characters.');
  const id = await repo.addSynonym(String(p.allergen), term, ctx.accountId);
  await repo.insertAudit('synonym_add', ctx.accountId, { id, allergen: p.allergen, term });
  return { id };
});
define('removeSynonym', async (p, ctx) => {
  if (!(await isJiraAdmin(ctx.accountId))) throw new UserError('not_admin', 'Only a Jira admin can change the synonym table.');
  await repo.removeSynonym(String(p.id));
  await repo.insertAudit('synonym_remove', ctx.accountId, { id: p.id });
  return { ok: true };
});
define('runSelfTests', async (_p, ctx) => selfTests(ctx.accountId));
define('checkText', async (p) => analyze(String(p.text ?? ''), await ruleOptions()));

// ---------- label check and PAL register ----------

defineForCoordinators('getLabelCheck', async (_p, ctx) => getLabelCheck(ctx.accountId));
define('openLabelFix', async (p, ctx) => openLabelFix(ctx.accountId, String(p.productId ?? '')));
define('completeLabelFix', async (p, ctx) => completeLabelFix(ctx.accountId, issueKeyOrThrow(p.issueKey)));
defineForCoordinators('getPalRegister', async () => getPalRegister());
define('savePalEntry', async (p, ctx) => savePalEntry(ctx.accountId, p));

// ---------- allergen matrix and customer questionnaire ----------

defineForCoordinators('getMatrix', async (p) => allergenMatrix(await loadSiteData(), { line: p.line ? String(p.line) : undefined, supplier: p.supplier ? String(p.supplier) : undefined }));
defineForCoordinators('getQuestionnaire', async (p) => {
  const q = questionnaire(await loadSiteData(), String(p.productId ?? ''));
  if (!q) throw new UserError('not_found', 'That product is not in May Contain.');
  return q;
});
defineForCoordinators('checkProof', async (p) => checkProof(p));
define('getAudit', async (p, ctx) => getAudit(ctx.accountId, p.from, p.to));
defineForCoordinators('getStatements', async (_p, ctx) => getStatements(ctx.accountId));
define('saveStatementDates', async (p, ctx) => saveStatementDates(ctx.accountId, p));
defineForCoordinators('getRecallWatch', async (_p, ctx) => getRecallWatch(ctx.accountId));
defineForCoordinators('checkRecallNotice', async (p) => checkRecallNotice(p.text));
define('requestFromRecall', async (p, ctx) => requestFromRecall(ctx.accountId, p));
define('requestReconfirmation', async (p, ctx) => requestReconfirmation(ctx.accountId, String(p.ingredientId ?? '')));
define('checkReconfirmationReply', async (p, ctx) => checkReconfirmationReply(ctx.accountId, String(p.ingredientId ?? ''), p.text));
define('markReconfirmed', async (p, ctx) => markReconfirmed(ctx.accountId, String(p.ingredientId ?? ''), p.months));
defineForCoordinators('whatIf', async (p) => whatIfPreview(p));
defineForCoordinators('getLinePlan', async () => getLinePlan());
define('saveLinePlan', async (p, ctx) => saveLinePlan(ctx.accountId, p));
define('getDrills', async (_p, ctx) => getDrills(ctx.accountId));
define('startDrill', async (p, ctx) => startDrill(ctx.accountId, p, ctx.cloudId));
define('answerDrill', async (p, ctx) => answerDrill(ctx.accountId, p));
define('missDrill', async (p, ctx) => missDrill(ctx.accountId, p.id));
define('getGoodsIn', async (_p, ctx) => getGoodsIn(ctx.accountId));
define('checkDeliveredBag', async (p, ctx) => checkDeliveredBag(ctx.accountId, p));
define('openFromBag', async (p, ctx) => openFromBag(ctx.accountId, p.checkId));
define('previewImport', async (p, ctx) => previewImport(ctx.accountId, p.kind, p.csv));
define('runImport', async (p, ctx) => runImport(ctx.accountId, p.kind, p.csv));
define('getInventory', async (_p, ctx) => getInventory(ctx.accountId));
define('removeItem', async (p, ctx) => removeItem(ctx.accountId, p.kind, p.id));

export const handler = resolver.getDefinitions();
