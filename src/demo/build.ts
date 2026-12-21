// "Build the Hartwell Bakehouse demo" and "Remove demo". Runs in the mc-demo consumer and reports each
// step to KVS (polled) and Realtime. Every created id is recorded in the demo manifest first.
import { analyze } from '@may-contain/rules';
import { SUPPLIERS, INGREDIENTS, PRODUCTS, printedIngredients, type DemoProduct } from '../shared/catalog';
import { REGISTER_SEEDS, seededContains, seededIngredient, seededPal, seededPrinted, statementSeeds } from '../shared/demoSeeds';
import type { DemoState, DemoStepState } from '../shared/types';
import * as repo from '../db/repo';
import { removeDemoRefusal } from '../shared/importCsv';
import { migrate } from '../db/sql';
import { jira, jiraStatus, enc, resumed, isTransient } from '../jira/client';
import { adf, syncHoldProperty, transitionTo } from '../jira/holds';
import { addFieldsToProjectScreens, removeFieldsFromScreens } from '../jira/fields';
import * as assets from '../assets/client';
import { emptyManifest, starting, loadManifest, saveManifest, clearManifest, saveDemoState, loadDemoState, clearFilmState, type DemoManifest } from './manifest';
import { ensureServiceProject, ensureRequestType, ensureLabelPrintProject, validatorAttached, chooseKeys, supKey, lpKey, OWN_MARK } from './jiraSetup';
import { getSettings, saveSettings } from '../settings';
import { publish, DEMO_CHANNEL } from '../realtime';
import { siteUrl } from '../pipeline/process';

export const STEPS: { id: string; label: string }[] = [
  { id: 'service', label: 'Service project "Supplier changes"' },
  { id: 'requesttype', label: 'Request type "Supplier change"' },
  { id: 'schema', label: 'Master data schema' },
  { id: 'suppliers', label: '8 suppliers' },
  { id: 'ingredients', label: '30 ingredients' },
  { id: 'recipes', label: '12 recipes and 12 products' },
  { id: 'labels', label: '12 label versions' },
  { id: 'project', label: 'Print-job project "Label print" with its workflow' },
  { id: 'validator', label: '"Send to print" guard' },
  { id: 'jobs', label: '7 print jobs scheduled this week' },
  { id: 'owners', label: 'You as label owner and backup owner' },
  { id: 'sync', label: 'Fast copy for impact checks' },
];

// "Set up with my own data": the Jira side only. No suppliers, recipes, labels or print jobs are written.
export const OWN_STEPS: { id: string; label: string }[] = [
  { id: 'service', label: 'Service project "Supplier changes"' },
  { id: 'requesttype', label: 'Request type "Supplier change"' },
  { id: 'project', label: 'Print-job project "Label print" with its workflow' },
  { id: 'validator', label: '"Send to print" guard' },
  { id: 'owners', label: 'You as the default backup owner' },
];

class Progress {
  state: DemoState;
  constructor(status: DemoState['status'], steps = STEPS) {
    this.state = { status, steps: steps.map((s) => ({ ...s, state: 'todo' as DemoStepState })), links: [] };
  }
  async set(id: string, state: DemoStepState, detail?: string) {
    const step = this.state.steps.find((s) => s.id === id);
    if (step) {
      step.state = state;
      if (detail !== undefined) step.detail = detail;
    }
    await saveDemoState(this.state);
    await publish(DEMO_CHANNEL, 'demo', [id]);
  }
}

const rulesJson = (text: string) => {
  const a = analyze(text);
  return { allergens: JSON.stringify(a.allergens), unknowns: JSON.stringify(a.unknowns.map((u) => u.term)) };
};

/** Links to the two projects, shown when the build or setup is ready. */
async function projectLinks(m: DemoManifest) {
  const site = await siteUrl();
  return [
    { label: 'Label print board', url: `${site}/jira/core/projects/${lpKey(m)}/board` },
    { label: 'Supplier changes queue', url: `${site}/jira/servicedesk/projects/${supKey(m)}/queues` },
    ...(m.assets ? [{ label: 'Assets schema', url: `${site}/jira/assets/object-schema/${m.assets.schemaId}` }] : []),
  ];
}

/** The Jira projects and the guard, shared by the demo build and the own-data setup. */
async function jiraSide(p: Progress, m: DemoManifest, ownerAccountId: string, save: () => Promise<void>, at: (id: string) => void) {
  at('service');
  await p.set('service', 'doing');
  await chooseKeys(m);
  await save();
  await resumed(() => ensureServiceProject(m, ownerAccountId));
  await save();
  await p.set('service', 'done', m.sup?.created ? `Created ${supKey(m)}` : `Reusing ${supKey(m)}`);
  at('requesttype');
  await p.set('requesttype', 'doing');
  try {
    await resumed(() => ensureRequestType(m));
    await save();
    await p.set(
      'requesttype',
      'done',
      m.sup?.requestTypeFallback
        ? `Using "${m.sup.requestTypeFallback}" (a new type needs a service desk admin).`
        : 'Add it to a portal group to show it to suppliers (Project settings → Request types).',
    );
  } catch (e) {
    console.warn('request type step skipped', String(e).slice(0, 300));
    await p.set('requesttype', 'skipped', 'Not created (needs a service desk admin); emailed notes still reach May Contain.');
  }
}

async function printSide(p: Progress, m: DemoManifest, ownerAccountId: string, save: () => Promise<void>, at: (id: string) => void) {
  at('project');
  await p.set('project', 'doing');
  await resumed(() => ensureLabelPrintProject(m, ownerAccountId));
  await save();
  if (m.lp?.projectId && !m.screenFields?.length) {
    m.screenFields = await addFieldsToProjectScreens(m.lp.projectId).catch((e) => {
      console.warn('app fields not added to screens', String(e).slice(0, 200));
      return [];
    });
    await save();
  }
  await p.set('project', 'done', m.lp?.created ? `Created ${lpKey(m)}` : `Reusing ${lpKey(m)}`);
  at('validator');
  await p.set('validator', 'doing');
  const enforced = m.workflows ? await validatorAttached(m.workflows.print) : false;
  await p.set('validator', enforced ? 'done' : 'skipped', enforced ? 'Send to print is blocked while a question is open' : 'Holds are advisory on this project');
}

/** "Set up with my own data": the two projects and the guard, no sample data. */
export async function setupOwn(ownerAccountId: string): Promise<void> {
  const p = new Progress('building', OWN_STEPS);
  await saveDemoState(p.state);
  const m: DemoManifest = (await loadManifest()) ?? emptyManifest();
  m.mode = 'own';
  m.ownerAccountId = ownerAccountId;
  const save = () => saveManifest(m);
  let current = 'service';
  const at = (id: string) => (current = id);
  try {
    await migrate();
    await save();
    await jiraSide(p, m, ownerAccountId, save, at);
    await printSide(p, m, ownerAccountId, save, at);
    at('owners');
    await p.set('owners', 'doing');
    const s = await getSettings();
    if (!s.defaultBackup) await saveSettings({ ...s, defaultBackup: ownerAccountId });
    await p.set('owners', 'done', s.defaultBackup && s.defaultBackup !== ownerAccountId ? 'A default backup was already set; kept it' : 'Change it in Settings');
    p.state.status = 'ready';
    p.state.links = await projectLinks(m);
    await saveDemoState(p.state);
    await publish(DEMO_CHANNEL, 'demo', ['ready']);
  } catch (e: any) {
    console.error('own setup failed', e);
    await save();
    p.state.status = 'error';
    p.state.error = friendly(e);
    await p.set(current, 'error', friendly(e));
  }
}

export async function buildDemo(ownerAccountId: string): Promise<void> {
  const p = new Progress('building');
  await saveDemoState(p.state);
  const m: DemoManifest = (await loadManifest()) ?? emptyManifest();
  m.mode = 'demo';
  m.ownerAccountId = ownerAccountId;
  const save = () => saveManifest(m);
  let current = 'service';
  try {
    await migrate();
    // 1 + 2 Jira Service Management
    await jiraSide(p, m, ownerAccountId, save, (id) => (current = id));

    // 3 Master data: Assets when available, else SQL only
    current = 'schema';
    await p.set('schema', 'doing');
    let noAssets = 'Assets not available on this site';
    const assetIds = await resumed(() => buildAssets(m)).catch((e) => {
      console.warn('Assets unavailable, using app storage', String(e));
      if (isTransient(e)) noAssets = 'Assets did not answer';
      return null;
    });
    m.masterData = assetIds ? 'assets' : 'sql';
    await save();
    await p.set('schema', 'done', assetIds ? 'Jira Assets schema "May Contain"' : `App storage (${noAssets})`);

    current = 'suppliers';
    await p.set('suppliers', 'doing');
    for (const s of SUPPLIERS) await repo.upsertSupplier({ id: s.id, name: s.name, code: s.code, qa_email: s.qaEmail, assets_id: assetIds?.[s.id] });
    await p.set('suppliers', 'done');
    current = 'ingredients';
    await p.set('ingredients', 'doing');
    for (const raw of INGREDIENTS) {
      const i = seededIngredient(raw);
      const r = rulesJson(i.label);
      await repo.upsertIngredient({ id: i.id, supplier_id: i.supplierId, name: i.name, item_code: i.itemCode, label_text: i.label, statement: i.statement, allergens_json: r.allergens, unknowns_json: r.unknowns, assets_id: assetIds?.[i.id] });
    }
    // Statement dates for the supplier statement register: one overdue, one due soon, one undated
    const today = new Date().toISOString().slice(0, 10);
    for (const st of statementSeeds(today)) await repo.upsertStatementDates({ ingredient_id: st.ingredientId, statement_date: st.statementDate, review_by: st.reviewBy, updated_by: ownerAccountId });
    await p.set('ingredients', 'done', 'With statement dates: one overdue for review');
    current = 'recipes';
    await p.set('recipes', 'doing');
    for (const pr of PRODUCTS) {
      const recipeId = `rcp-${pr.id.slice(4)}`;
      await repo.upsertRecipe({ id: recipeId, name: `${pr.name} recipe`, version: pr.labelVersion, assets_id: assetIds?.[recipeId] });
      await repo.replaceRecipeLines(recipeId, pr.recipe.map((ing, ord) => ({ ingredient_id: ing, pct: Math.round((100 / pr.recipe.length) * 1000) / 1000, ord })));
      await repo.upsertProduct({ id: pr.id, name: pr.name, gtin: pr.gtin, line: pr.line, recipe_id: recipeId, markets: 'US', assets_id: assetIds?.[pr.id] });
    }
    await p.set('recipes', 'done');
    current = 'labels';
    await p.set('labels', 'doing');
    for (const pr of PRODUCTS) {
      const lid = `lbl-${pr.id.slice(4)}-v${pr.labelVersion}`;
      await repo.upsertLabel({ id: lid, product_id: pr.id, version: pr.labelVersion, ingredients_text: seededPrinted(pr), contains_line: seededContains(pr), pal_line: seededPal(pr), owner_account: pr.ownerIsUser ? ownerAccountId : null, status: 'current', issue_key: null, assets_id: assetIds?.[lid] });
    }
    // The register of precautionary-line reasons and claims (one reason recorded, one claim to check)
    for (const r of REGISTER_SEEDS) await repo.upsertLabelRegister({ product_id: r.productId, pal_reason: r.reason, pal_source: r.source, claims: r.claims, updated_by: ownerAccountId });
    await p.set('labels', 'done', 'A few are out of step with the recipe, for the label check to find');

    // 4 Label print project, workflow and validator
    await printSide(p, m, ownerAccountId, save, (id) => (current = id));

    // 5 Print jobs
    current = 'jobs';
    await p.set('jobs', 'doing');
    const existing = new Set((await repo.allPrintJobs()).map((j) => j.product_id));
    for (const pr of PRODUCTS.filter((x) => x.printJob)) {
      if (existing.has(pr.id)) continue;
      await createPrintJob(m, pr, printedIngredients(pr));
    }
    await p.set('jobs', 'done');

    // 6 Ownership: the person who clicked owns Harvest Crunch and backs up every line
    current = 'owners';
    await p.set('owners', 'doing');
    const s = await getSettings();
    const lines = [...new Set(PRODUCTS.map((x) => x.line))];
    await saveSettings({ ...s, backupOwners: { ...Object.fromEntries(lines.map((l) => [l, ownerAccountId])), ...s.backupOwners }, defaultBackup: s.defaultBackup || ownerAccountId });
    await p.set('owners', 'done');

    current = 'sync';
    await p.set('sync', 'doing');
    m.sqlSeeded = true;
    await save();
    await p.set('sync', 'done', `${(await repo.allProducts()).length} products ready for impact checks`);

    p.state.status = 'ready';
    p.state.links = await projectLinks(m);
    await saveDemoState(p.state);
    await publish(DEMO_CHANNEL, 'demo', ['ready']);
  } catch (e: any) {
    console.error('demo build failed', e);
    await save();
    p.state.status = 'error';
    p.state.error = friendly(e);
    await p.set(current, 'error', friendly(e));
  }
}

/** Creates a print job for a product's current label, records it in the manifest first, then moves it to Ready. */
export async function createPrintJob(m: DemoManifest, pr: DemoProduct, printed: string): Promise<string> {
  const lid = `lbl-${pr.id.slice(4)}-v${pr.labelVersion}`;
  const summary = `Print run: ${pr.name} (label v${pr.labelVersion})`;
  let asked = false;
  const created = await resumed(async () => {
    if (asked) {
      // Jira did not confirm the first try: use the job if it was made after all
      const r = await jira('GET', `/rest/api/3/search/jql?jql=${enc(`project = ${m.lp!.projectId} ORDER BY created DESC`)}&fields=summary&maxResults=50`);
      const made = (r.issues ?? []).find((i: any) => i.fields?.summary === summary && !m.issues.includes(i.key));
      if (made) return made;
    }
    asked = true;
    return jira('POST', '/rest/api/3/issue', {
      fields: {
        project: { id: m.lp!.projectId },
        issuetype: { id: m.lp!.printJobTypeId },
        summary,
        description: adf(`Product: ${pr.name}, GTIN ${pr.gtin}, line ${pr.line}.`, `Label v${pr.labelVersion}: ${printed} ${pr.contains}`),
      },
    });
  });
  m.issues.push(created.key);
  await saveManifest(m);
  await repo.upsertPrintJob({ issue_key: created.key, issue_id: String(created.id), label_version_id: lid, product_id: pr.id, status: 'Draft' });
  if (await resumed(() => transitionTo(created.key, 'Ready'))) await repo.setPrintJob(created.key, { status: 'Ready' });
  await syncHoldProperty(created.key);
  return created.key;
}

export const rulesJsonFor = (text: string) => rulesJson(text);

function friendly(e: any): string {
  const msg = String(e?.message ?? e);
  if (/service.?desk|projectTypeKey|project type/i.test(msg) && /40\d/.test(msg)) return 'Jira could not create the Supplier changes service project. May Contain needs Jira Service Management on this site (its Free plan is enough): add it in Atlassian Administration → Apps, then try again.';
  if (/40[13]/.test(msg)) return `Jira refused a setup call (${msg.slice(0, 160)}). Ask a Jira admin to click this.`;
  return msg.slice(0, 300);
}

/** Assets: schema, 5 object types and 74 objects. Returns local id → Assets object id. */
async function buildAssets(m: DemoManifest): Promise<Record<string, string> | null> {
  const wid = await assets.workspaceId();
  if (!wid) return null;
  if (!m.assets) {
    let key = 'MAYC';
    let found = await assets.findSchema(wid, key);
    for (let n = 2; found && !m.started?.includes(`schema ${key}`); n++) found = await assets.findSchema(wid, (key = `MAYC${n}`));
    await starting(m, `schema ${key}`);
    const schemaId = found ?? await assets.createSchema(wid, key === 'MAYC' ? 'May Contain' : `May Contain ${key.slice(4)}`, key);
    m.assets = { workspaceId: wid, schemaId, created: true, typeIds: {}, objectIds: [] };
    await saveManifest(m);
  }
  const a = m.assets;
  const types: [string, string][] = [
    ['Supplier', 'Ingredient suppliers'],
    ['Ingredient', 'Supplier items with their full ingredient statement'],
    ['Recipe', 'Recipes with ordered ingredient lines'],
    ['Product', 'Finished products and their barcodes'],
    ['Label version', 'Printed label text, Contains line and owner'],
  ];
  const haveTypes = await assets.typeIds(wid, a.schemaId);
  for (const [name, desc] of types) if (!a.typeIds[name]) a.typeIds[name] = haveTypes[name] ?? await assets.createType(wid, a.schemaId, name, desc);
  await saveManifest(m);
  const attrsFor = async (type: string, list: { name: string; text?: 'text' | 'int' | 'url' | 'textarea'; refTypeId?: string }[]) => {
    const have = await assets.attributeIds(wid, a.typeIds[type]);
    for (const at of list) if (!have[at.name]) have[at.name] = await assets.createAttribute(wid, a.typeIds[type], at);
    return have;
  };
  const supA = await attrsFor('Supplier', [{ name: 'Code' }, { name: 'QA contact email' }, { name: 'Country' }]);
  const ingA = await attrsFor('Ingredient', [{ name: 'Supplier item code' }, { name: 'Supplier', refTypeId: a.typeIds.Supplier }, { name: 'Ingredient statement', text: 'textarea' }, { name: 'Allergens' }, { name: 'Unknown parts' }]);
  const recA = await attrsFor('Recipe', [{ name: 'Version', text: 'int' }, { name: 'Lines', text: 'textarea' }]);
  const prdA = await attrsFor('Product', [{ name: 'GTIN' }, { name: 'Product line' }, { name: 'Recipe', refTypeId: a.typeIds.Recipe }, { name: 'Markets' }]);
  const lblA = await attrsFor('Label version', [{ name: 'Product', refTypeId: a.typeIds.Product }, { name: 'Version', text: 'int' }, { name: 'Printed ingredient list', text: 'textarea' }, { name: 'Printed Contains line' }, { name: 'Status' }]);

  const ids: Record<string, string> = {};
  const existing = await assets.aql(wid, `objectSchemaId = ${a.schemaId}`, 200).catch(() => []);
  const byLabel = new Map(existing.map((o: any) => [`${o.objectType?.name}:${o.label}`, String(o.id)]));
  const make = async (type: string, local: string, values: Record<string, string | undefined>, attrs: Record<string, string>) => {
    const found = byLabel.get(`${type}:${values.Name}`);
    if (found) return (ids[local] = found);
    const o = await assets.createObject(wid, a.typeIds[type], values, attrs);
    a.objectIds.push(o.id);
    return (ids[local] = o.id);
  };
  for (const s of SUPPLIERS) await make('Supplier', s.id, { Name: s.name, Code: s.code, 'QA contact email': s.qaEmail, Country: s.country }, supA);
  for (const i of INGREDIENTS.map(seededIngredient)) {
    const r = analyze(i.label);
    await make('Ingredient', i.id, { Name: `${i.name} (${i.itemCode})`, 'Supplier item code': i.itemCode, Supplier: ids[i.supplierId], 'Ingredient statement': i.statement, Allergens: r.allergens.join(', '), 'Unknown parts': r.unknowns.map((u) => u.term).join(', ') }, ingA);
  }
  for (const pr of PRODUCTS) {
    const rid = `rcp-${pr.id.slice(4)}`;
    await make('Recipe', rid, { Name: `${pr.name} recipe`, Version: String(pr.labelVersion), Lines: JSON.stringify(pr.recipe.map((ing, ord) => ({ ingredient: ids[ing], order: ord + 1 }))) }, recA);
    await make('Product', pr.id, { Name: pr.name, GTIN: pr.gtin, 'Product line': pr.line, Recipe: ids[rid], Markets: 'US' }, prdA);
    const lid = `lbl-${pr.id.slice(4)}-v${pr.labelVersion}`;
    await make('Label version', lid, { Name: `${pr.name} v${pr.labelVersion}`, Product: ids[pr.id], Version: String(pr.labelVersion), 'Printed ingredient list': seededPrinted(pr), 'Printed Contains line': seededContains(pr), Status: 'current' }, lblA);
  }
  await saveManifest(m);
  return ids;
}

// ---------- removal ----------

export async function removeDemo(): Promise<DemoState> {
  const m = await loadManifest();
  // Checked again here (the resolver checks first): an import may have run since the button was clicked.
  const found = await repo.importedData(m?.issues ?? []);
  const refusal = removeDemoRefusal({ rows: found.rows, printJobs: found.printJobs.length });
  if (refusal) {
    const refused: DemoState = { status: m ? 'ready' : 'none', steps: [], links: m ? await projectLinks(m).catch(() => []) : [], leftovers: [], error: refusal };
    await saveDemoState(refused);
    await publish(DEMO_CHANNEL, 'demo', ['refused']);
    return refused;
  }
  const state: DemoState = { status: 'removing', steps: [], links: [], leftovers: [] };
  await saveDemoState(state);
  if (!m) {
    await repo.clearDemoRows('all').catch(() => undefined);
    const done: DemoState = { status: 'none', steps: [], links: [] };
    await saveDemoState(done);
    return done;
  }
  const left: string[] = [];
  const attempt = async (label: string, fn: () => Promise<{ status: number; body?: any } | void>) => {
    try {
      const r = await fn();
      const gone = r && (r.status === 404 || /does not exist|could not be found|was not found/i.test(JSON.stringify(r.body ?? '')));
      if (r && r.status >= 300 && !gone) left.push(`${label} (${r.status}: ${JSON.stringify(r.body).slice(0, 120)})`);
    } catch (e: any) {
      left.push(`${label} (${String(e?.message ?? e).slice(0, 120)})`);
    }
  };
  // Jira: our fields off shared screens, projects (they hold the issues), then schemes, workflows, statuses and issue types
  if (m.screenFields?.length) await attempt('App fields on screens', () => removeFieldsFromScreens(m.screenFields!));
  // Jira generates per-project schemes for a new project and keeps them after the project is deleted: note them first.
  const generated = m.generated ?? [];
  for (const [created, key, id] of [[m.lp?.created, lpKey(m), m.lp?.projectId], [m.sup?.created, supKey(m), m.sup?.projectId]] as const) {
    if (!created || !id) continue;
    for (const g of await generatedSchemes(String(id), key).catch(() => [])) if (!generated.find((x) => x.kind === g.kind && x.id === g.id)) generated.push(g);
  }
  m.generated = generated;
  await saveManifest(m);
  // Deleting a large project runs in the background: further calls answer 403 until it is gone, so wait for it.
  const dropProject = async (key: string) => {
    const r = await jiraStatus('DELETE', `/rest/api/3/project/${key}?enableUndo=false`);
    if (r.status < 300 || r.status === 404) return r;
    return (await projectGone(key)) ? { status: 204 } : r;
  };
  if (m.lp?.created) await attempt(`Project ${lpKey(m)}`, () => dropProject(lpKey(m)));
  else for (const k of m.issues) await attempt(`Issue ${k}`, () => jiraStatus('DELETE', `/rest/api/3/issue/${enc(k)}?deleteSubtasks=true`));
  if (m.sup?.created) await attempt(`Project ${supKey(m)}`, () => dropProject(supKey(m)));
  else {
    for (const k of m.requests) await attempt(`Request ${k}`, () => jiraStatus('DELETE', `/rest/api/3/issue/${enc(k)}`));
    if (m.sup?.requestTypeCreated && m.sup.requestTypeId) await attempt('Request type Supplier change', () => jiraStatus('DELETE', `/rest/servicedeskapi/servicedesk/${m.sup!.serviceDeskId}/requesttype/${m.sup!.requestTypeId}`, undefined, 'app', { 'X-ExperimentalApi': 'opt-in' }));
  }
  if (m.workflowSchemeId) await attempt('Workflow scheme', () => retry(() => jiraStatus('DELETE', `/rest/api/3/workflowscheme/${m.workflowSchemeId}`)));
  if (m.issueTypeSchemeId) await attempt('Issue type scheme', () => retry(() => jiraStatus('DELETE', `/rest/api/3/issuetypescheme/${m.issueTypeSchemeId}`)));
  for (const id of m.workflowIds) await attempt(`Workflow ${id}`, () => retry(() => jiraStatus('DELETE', `/rest/api/3/workflow/${id}`)));
  for (const id of m.statusesCreated) await attempt(`Status ${id}`, () => retry(() => jiraStatus('DELETE', `/rest/api/3/statuses?id=${id}`)));
  for (const id of m.issueTypesCreated) await attempt(`Issue type ${id}`, () => retry(() => jiraStatus('DELETE', `/rest/api/3/issuetype/${id}`)));
  for (const g of generated) await attempt(`${g.name}`, () => retry(() => jiraStatus('DELETE', `/rest/api/3/${g.kind}/${g.id}`)));
  // Deleting the schema removes its object types and objects with it
  if (m.assets?.created) await attempt('Assets schema', () => jiraStatus('DELETE', `/jsm/assets/workspace/${m.assets!.workspaceId}/v1/objectschema/${m.assets!.schemaId}`));
  // App data: master data and holds. The audit trail (answers, change events) is kept by design.
  await attempt('App data', async () => repo.clearDemoRows('all'));
  const s = await getSettings();
  if (m.ownerAccountId) {
    const backups = Object.fromEntries(Object.entries(s.backupOwners).filter(([, v]) => v !== m.ownerAccountId));
    await saveSettings({ ...s, backupOwners: backups, defaultBackup: s.defaultBackup === m.ownerAccountId ? '' : s.defaultBackup });
  }
  await clearFilmState().catch(() => undefined);
  if (left.length) {
    // Keep the record, so "Remove demo" can be clicked again to finish.
    await saveManifest(m);
    const partial: DemoState = { status: 'error', steps: [], links: [], leftovers: left, error: 'Some demo items could not be removed yet. Click Remove demo again in a few minutes.' };
    await saveDemoState(partial);
    await publish(DEMO_CHANNEL, 'demo', ['removed']);
    return partial;
  }
  await clearManifest();
  const done: DemoState = { status: 'none', steps: [], links: [], leftovers: left };
  await saveDemoState(done);
  await publish(DEMO_CHANNEL, 'demo', ['removed']);
  return done;
}

/**
 * "Keep the projects, remove the demo data": deletes the demo's print jobs, requests, Assets schema and rows,
 * keeps the two projects, the request type, the workflow and the guard, and switches the site to its own data.
 */
export async function keepProjects(): Promise<DemoState> {
  const m = await loadManifest();
  if (!m || m.mode === 'own') return loadDemoState();
  await saveDemoState({ status: 'removing', steps: [], links: [] });
  const left: string[] = [];
  const attempt = async (label: string, fn: () => Promise<{ status: number; body?: any }>) => {
    try {
      const r = await fn();
      if (r.status >= 300 && r.status !== 404) left.push(`${label} (${r.status})`);
    } catch (e: any) {
      left.push(`${label} (${String(e?.message ?? e).slice(0, 120)})`);
    }
  };
  for (const k of m.issues) await attempt(`Issue ${k}`, () => jiraStatus('DELETE', `/rest/api/3/issue/${enc(k)}?deleteSubtasks=true`));
  for (const k of m.requests) await attempt(`Request ${k}`, () => jiraStatus('DELETE', `/rest/api/3/issue/${enc(k)}`));
  if (m.assets?.created) await attempt('Assets schema', () => jiraStatus('DELETE', `/jsm/assets/workspace/${m.assets!.workspaceId}/v1/objectschema/${m.assets!.schemaId}`));
  try {
    await repo.clearDemoRows('keepProjects', m.requests);
  } catch (e: any) {
    left.push(`App data (${String(e?.message ?? e).slice(0, 120)})`);
  }
  // The project descriptions no longer name the demo bakery
  for (const [key, text] of [[supKey(m), `Supplier change notices, checked by May Contain ${OWN_MARK}.`], [lpKey(m), `Label print jobs, held by May Contain while an allergen question is open ${OWN_MARK}.`]] as const) {
    await attempt(`Project ${key} description`, () => jiraStatus('PUT', `/rest/api/3/project/${key}`, { description: text }));
  }
  // Backup owners for the demo's product lines go with them; the default backup stays.
  const lines = new Set((await repo.allProducts().catch(() => [])).map((x) => x.line));
  const st = await getSettings();
  await saveSettings({ ...st, backupOwners: Object.fromEntries(Object.entries(st.backupOwners).filter(([line]) => lines.has(line))) });
  await clearFilmState().catch(() => undefined);
  m.mode = 'own';
  m.issues = [];
  m.requests = [];
  m.assets = undefined;
  m.masterData = 'sql';
  m.sqlSeeded = false;
  await saveManifest(m);
  const done: DemoState = { status: 'ready', steps: [], links: await projectLinks(m), leftovers: left, ...(left.length ? { error: 'Some demo items could not be removed. Delete them in Jira, or try again.' } : {}) };
  await saveDemoState(done);
  await publish(DEMO_CHANNEL, 'demo', ['kept']);
  return done;
}

/** Polls until the project is gone (404), for up to six minutes. */
async function projectGone(key: string, ms = 6 * 60_000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await jiraStatus('GET', `/rest/api/3/project/${key}`)).status === 404) return true;
    await new Promise((r) => setTimeout(r, 10_000));
  }
  return false;
}

type GeneratedKind = 'workflowscheme' | 'issuetypescheme' | 'issuetypescreenscheme' | 'workflow' | 'screenscheme' | 'screens';

/** The schemes Jira generated for a project the app created: named "<KEY>: …" and used by that project only. */
async function generatedSchemes(projectId: string, key: string) {
  const out: { kind: GeneratedKind; id: string; name: string }[] = [];
  const esc = key.replace(/[^A-Z0-9]/g, '');
  const looks = (name?: string) => !!name && (name.startsWith(`${key}:`) || new RegExp(`generated for (?:Project|Space) ${esc}$`).test(name));
  const wf = await jiraStatus('GET', `/rest/api/3/workflowscheme/project?projectId=${projectId}`);
  for (const v of wf.body?.values ?? []) if (looks(v.workflowScheme?.name) && !v.workflowScheme?.defaultScheme) out.push({ kind: 'workflowscheme', id: String(v.workflowScheme.id), name: v.workflowScheme.name });
  // Its generated workflows go after the scheme
  const flows = await jiraStatus('GET', `/rest/api/3/workflows/search?queryString=${encodeURIComponent(`${key}:`)}&maxResults=50`);
  for (const v of flows.body?.values ?? []) if (looks(v.name)) out.push({ kind: 'workflow', id: String(v.id), name: v.name });
  const it = await jiraStatus('GET', `/rest/api/3/issuetypescheme/project?projectId=${projectId}`);
  for (const v of it.body?.values ?? []) if (looks(v.issueTypeScheme?.name) && !v.issueTypeScheme?.isDefault) out.push({ kind: 'issuetypescheme', id: String(v.issueTypeScheme.id), name: v.issueTypeScheme.name });
  const sc = await jiraStatus('GET', `/rest/api/3/issuetypescreenscheme/project?projectId=${projectId}`);
  const itss: string[] = [];
  for (const v of sc.body?.values ?? []) if (looks(v.issueTypeScreenScheme?.name)) { out.push({ kind: 'issuetypescreenscheme', id: String(v.issueTypeScreenScheme.id), name: v.issueTypeScreenScheme.name }); itss.push(String(v.issueTypeScreenScheme.id)); }
  // Its screen schemes and their screens: Jira generates these too, and deleting the project keeps them.
  // They can only go after the issue type screen scheme that uses them, and screens after their screen schemes.
  const schemeIds = new Set<string>();
  for (const id of itss) {
    const mp = await jiraStatus('GET', `/rest/api/3/issuetypescreenscheme/mapping?issueTypeScreenSchemeId=${id}&maxResults=100`);
    for (const v of mp.body?.values ?? []) if (v.screenSchemeId) schemeIds.add(String(v.screenSchemeId));
  }
  const screenIds = new Set<string>();
  if (schemeIds.size) {
    const q = [...schemeIds].map((id) => `id=${id}`).join('&');
    const ss = await jiraStatus('GET', `/rest/api/3/screenscheme?${q}&maxResults=100`);
    for (const v of ss.body?.values ?? []) {
      if (!looks(v.name)) continue;
      out.push({ kind: 'screenscheme', id: String(v.id), name: v.name });
      for (const sid of Object.values(v.screens ?? {})) screenIds.add(String(sid));
    }
  }
  if (screenIds.size) {
    const q = [...screenIds].map((id) => `id=${id}`).join('&');
    const sr = await jiraStatus('GET', `/rest/api/3/screens?${q}&maxResults=100`);
    for (const v of sr.body?.values ?? []) if (looks(v.name)) out.push({ kind: 'screens', id: String(v.id), name: v.name });
  }
  return out;
}

async function retry(fn: () => Promise<{ status: number; body?: any }>, times = 5): Promise<{ status: number; body?: any }> {
  let last = await fn();
  for (let i = 1; i < times && last.status >= 400 && last.status !== 404 && !/does not exist/i.test(JSON.stringify(last.body ?? '')); i++) {
    await new Promise((r) => setTimeout(r, 3000 * i));
    last = await fn();
  }
  return last;
}

export { loadDemoState };
