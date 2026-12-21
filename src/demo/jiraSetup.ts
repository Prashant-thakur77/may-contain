// Creates the Jira side of the demo: the Supplier changes service project, the Supplier change
// request type, and the company-managed Label print project with its own workflow, statuses,
// issue types and the May Contain validator on "Send to print".
import { getAppContext } from '@forge/api';
import { jira, jiraOrUser, jiraStatus, JiraError, enc } from '../jira/client';
import { starting, saveManifest, type DemoManifest } from './manifest';

// Project key pairs, tried in order. A site may already hold projects called SUP or LP; the demo
// never reuses a project it did not make (marked by DEMO_MARK in its description), it moves to the next pair.
// The trigger filter in manifest.yml lists the same keys.
export const KEY_PAIRS = [['SUP', 'LP'], ['HBSUP', 'HBLP'], ['MCSUP', 'MCLP'], ['MCSUP2', 'MCLP2']] as const;
export const DEMO_MARK = '(May Contain demo)';
// Projects set up for a site's own data carry this mark instead, so a later setup can find them again.
export const OWN_MARK = '(set up by May Contain)';
const own = (m: Pick<DemoManifest, 'mode'>) => m.mode === 'own';
export const supKey = (m?: Pick<DemoManifest, 'keys'> | null) => m?.keys?.sup ?? KEY_PAIRS[0][0];
export const lpKey = (m?: Pick<DemoManifest, 'keys'> | null) => m?.keys?.lp ?? KEY_PAIRS[0][1];

/** A key is usable when no project has it, or the project there is one this app made for the demo. */
async function keyUsable(key: string): Promise<boolean> {
  const r = await jiraStatus('GET', `/rest/api/3/project/${key}`);
  if (r.status === 404) {
    // A project in Jira's trash is not found but still holds its key; Jira's own key check knows.
    const v = await jiraStatus('GET', `/rest/api/3/projectvalidate/key?key=${encodeURIComponent(key)}`);
    return v.status === 200 && !v.body?.errors?.projectKey;
  }
  // Anything else (a project Jira is still deleting answers 403) means: leave this key alone.
  if (r.status !== 200) return false;
  const d = String(r.body?.description ?? '');
  return d.includes(DEMO_MARK) || d.includes(OWN_MARK);
}

/** Pick the demo's project keys once, before anything is created. */
export async function chooseKeys(m: DemoManifest): Promise<void> {
  if (m.keys) return;
  for (const [sup, lp] of KEY_PAIRS) {
    if ((await keyUsable(sup)) && (await keyUsable(lp))) {
      m.keys = { sup, lp };
      return;
    }
  }
  throw new Error(`Projects already use the keys ${KEY_PAIRS.flat().join(', ')}. Rename or remove two of them, then build again.`);
}
export const PRINT_STATUSES = ['Draft', 'Ready', 'On hold', 'Sent to print', 'Printed'] as const;

export function appIds(): { appId: string; envId: string } {
  const ctx = getAppContext();
  const appId = String(ctx.appAri).split('/').pop()!;
  const envId = String(ctx.environmentAri).split('/').pop()!;
  return { appId, envId };
}

export function validatorExtensionKey(): string {
  const { appId, envId } = appIds();
  return `ari:cloud:ecosystem::extension/${appId}/${envId}/static/mc-print-gate`;
}

function uuid(): string {
  return globalThis.crypto.randomUUID();
}

// ---------- Supplier changes (JSM) ----------

export async function ensureServiceProject(m: DemoManifest, leadAccountId: string): Promise<void> {
  if (!m.sup) {
    const SUP_KEY = supKey(m);
    const existing = await jiraStatus('GET', `/rest/servicedeskapi/servicedesk/projectKey:${SUP_KEY}`);
    // chooseKeys has already checked that a project with this key, if any, is one this app made.
    if (existing.status === 200) {
      m.sup = { projectId: String(existing.body.projectId), serviceDeskId: String(existing.body.id), created: !!m.started?.includes(SUP_KEY) };
    } else {
      await starting(m, SUP_KEY);
      const created = await jira('POST', '/rest/api/3/project', {
        key: SUP_KEY,
        name: 'Supplier changes',
        description: own(m) ? `Supplier change notices, checked by May Contain ${OWN_MARK}.` : `Supplier change notices for Hartwell Bakehouse ${DEMO_MARK}.`,
        projectTypeKey: 'service_desk',
        projectTemplateKey: 'com.atlassian.servicedesk:simplified-external-service-desk',
        leadAccountId,
        assigneeType: 'UNASSIGNED',
      });
      const sd = await jira('GET', `/rest/servicedeskapi/servicedesk/projectKey:${SUP_KEY}`);
      m.sup = { projectId: String(created.id), serviceDeskId: String(sd.id), created: true };
    }
  }
}

/** The request type notes are filed under, found or made now if an earlier build skipped it. */
export async function readyRequestType(m: DemoManifest | null): Promise<boolean> {
  if (!m?.sup) return false;
  if (m.sup.requestTypeId) return true;
  try {
    await ensureRequestType(m);
  } catch (e) {
    console.warn('no request type for supplier notes', String(e).slice(0, 300));
    return false;
  }
  await saveManifest(m);
  return Boolean(m.sup.requestTypeId);
}

export async function ensureRequestType(m: DemoManifest): Promise<void> {
  if (!m.sup || m.sup.requestTypeId) return;
  const sd = m.sup.serviceDeskId;
  const list = await jiraOrUser('GET', `/rest/servicedeskapi/servicedesk/${sd}/requesttype?limit=100`);
  const found = (list.values ?? []).find((r: any) => r.name === 'Supplier change');
  if (found) {
    m.sup.requestTypeId = String(found.id);
    m.sup.issueTypeId = String(found.issueTypeId);
    if (m.started?.includes('request type')) m.sup.requestTypeCreated = true;
    return;
  }
  const support = (list.values ?? []).find((r: any) => r.name === 'Emailed request') ?? list.values?.[0];
  await starting(m, 'request type');
  let rt: any;
  try {
    rt = await jiraOrUser(
      'POST',
      `/rest/servicedeskapi/servicedesk/${sd}/requesttype`,
      {
        name: 'Supplier change',
        description: 'Tell us about a change to an ingredient you supply.', // the same for demo and own data: it stays when the demo data goes
        helpText: 'Paste the supplier notice: item code, what changes, and from when.',
        issueTypeId: String(support?.issueTypeId ?? '10011'),
      },
      { headers: { 'X-ExperimentalApi': 'opt-in' } },
    );
  } catch (e) {
    // A new site may refuse a new request type; every service project already has one to file notes under.
    if (!support) throw e;
    console.warn('request type not created, using', support.name, String(e).slice(0, 300));
    m.sup.requestTypeId = String(support.id);
    m.sup.issueTypeId = String(support.issueTypeId);
    m.sup.requestTypeFallback = String(support.name);
    return;
  }
  m.sup.requestTypeId = String(rt.id);
  m.sup.issueTypeId = String(rt.issueTypeId);
  m.sup.requestTypeCreated = true;
}

// ---------- Label print (company-managed) ----------

const STATUS_NOTE = 'May Contain demo';

async function findStatus(name: string): Promise<{ id: string; category: string; ours: boolean } | null> {
  const res = await jira('GET', `/rest/api/3/statuses/search?searchString=${enc(name)}&maxResults=50`);
  const hit = (res.values ?? []).find((s: any) => s.name.toLowerCase() === name.toLowerCase() && s.scope?.type === 'GLOBAL');
  return hit ? { id: String(hit.id), category: hit.statusCategory, ours: hit.description === STATUS_NOTE } : null;
}

async function ensureIssueType(name: string, description: string, m: DemoManifest): Promise<string> {
  const all = await jira<any[]>('GET', '/rest/api/3/issuetype');
  const hit = all.find((t) => t.name === name && !t.scope);
  if (hit) {
    const id = String(hit.id);
    if (m.started?.includes(`type ${name}`) && !m.issueTypesCreated.includes(id)) m.issueTypesCreated.push(id);
    return id;
  }
  await starting(m, `type ${name}`);
  const created = await jira('POST', '/rest/api/3/issuetype', { name, description, type: 'standard' });
  m.issueTypesCreated.push(String(created.id));
  return String(created.id);
}

async function workflowId(name: string): Promise<string | null> {
  const res = await jira('GET', `/rest/api/3/workflow/search?workflowName=${enc(name)}`);
  const hit = (res.values ?? []).find((w: any) => w.id?.name === name);
  return hit ? String(hit.id.entityId ?? '') : null;
}

async function typeSchemeId(name: string): Promise<string | null> {
  const res = await jira('GET', `/rest/api/3/issuetypescheme?queryString=${enc(name)}&maxResults=100`);
  return String((res.values ?? []).find((x: any) => x.name === name)?.id ?? '') || null;
}

async function workflowSchemeId(name: string): Promise<string | null> {
  for (let startAt = 0; ; ) {
    const res = await jira('GET', `/rest/api/3/workflowscheme?startAt=${startAt}&maxResults=50`);
    const hit = (res.values ?? []).find((x: any) => x.name === name);
    if (hit) return String(hit.id);
    startAt += (res.values ?? []).length;
    if (res.isLast !== false || !res.values?.length) return null;
  }
}

const PRINT = (m: DemoManifest) => `May Contain label print${m.suffix}`;
const UPDATE = (m: DemoManifest) => `May Contain label update${m.suffix}`;

/** Names left behind by an earlier install are not ours to change: number this build's copies instead. */
async function freeSuffix(m: DemoManifest): Promise<void> {
  if (m.workflows || m.started?.includes('names')) return;
  for (let n = 2; ; n++) {
    const taken = (await Promise.all([workflowId(PRINT(m)), workflowId(UPDATE(m)), typeSchemeId(PRINT(m)), workflowSchemeId(PRINT(m))])).some((x) => x !== null);
    if (!taken) break;
    m.suffix = ` ${n}`;
  }
  await starting(m, 'names');
}

interface StatusSpec {
  ref: string;
  name: string;
  category: 'TODO' | 'IN_PROGRESS' | 'DONE';
}

async function resolveStatuses(specs: StatusSpec[], m: DemoManifest) {
  const statuses: any[] = [];
  for (const s of specs) {
    const existing = await findStatus(s.name);
    if (existing) statuses.push({ id: existing.id, name: s.name, statusCategory: existing.category, statusReference: s.ref, ours: existing.ours });
    else statuses.push({ name: s.name, statusCategory: s.category, statusReference: s.ref, description: STATUS_NOTE });
  }
  return statuses;
}

/** Build the print-job workflow body. Exported for unit tests. */
export function printWorkflowBody(name: string, refs: Record<string, string>, validatorKey: string) {
  const t = (id: string, tname: string, to: string, from: string[], validators: any[] = []) => ({
    id,
    name: tname,
    type: from.length ? 'DIRECTED' : 'INITIAL',
    toStatusReference: refs[to],
    links: from.map((f) => ({ fromStatusReference: refs[f], fromPort: 0, toPort: 1 })),
    validators,
    actions: [],
    triggers: [],
    properties: {},
  });
  const gate = {
    ruleKey: 'forge:expression-validator',
    parameters: { key: validatorKey, config: '{}', id: uuid(), disabled: 'false', tag: '' },
  };
  return {
    name,
    description: 'Label print jobs. "Send to print" is blocked while May Contain has an open allergen question.',
    startPointLayout: { x: -100, y: 0 },
    statuses: Object.values(refs).map((ref, i) => ({ statusReference: ref, layout: { x: i * 160, y: 0 }, properties: {} })),
    transitions: [
      t('1', 'Create', 'Draft', []),
      t('11', 'Mark ready', 'Ready', ['Draft']),
      t('21', 'Hold', 'On hold', ['Draft', 'Ready']),
      t('31', 'Release', 'Ready', ['On hold']),
      t('41', 'Send to print', 'Sent to print', ['Ready', 'On hold'], [gate]),
      t('51', 'Printed', 'Printed', ['Sent to print']),
      t('61', 'Back to draft', 'Draft', ['Ready']),
    ],
  };
}

function labelUpdateWorkflowBody(name: string, refs: Record<string, string>) {
  const t = (id: string, tname: string, to: string, from: string[]) => ({
    id,
    name: tname,
    type: from.length ? 'DIRECTED' : 'INITIAL',
    toStatusReference: refs[to],
    links: from.map((f) => ({ fromStatusReference: refs[f], fromPort: 0, toPort: 1 })),
    validators: [],
    actions: [],
    triggers: [],
    properties: {},
  });
  return {
    name,
    description: 'Label update work created by May Contain answers.',
    startPointLayout: { x: -100, y: 0 },
    statuses: Object.values(refs).map((ref, i) => ({ statusReference: ref, layout: { x: i * 160, y: 0 }, properties: {} })),
    transitions: [t('1', 'Create', 'To Do', []), t('11', 'Start', 'In Progress', ['To Do']), t('21', 'Done', 'Done', ['To Do', 'In Progress']), t('31', 'Reopen', 'To Do', ['Done'])],
  };
}

export async function ensureWorkflows(m: DemoManifest): Promise<void> {
  if (m.workflows?.print && m.workflows?.update) return;
  const printName = PRINT(m);
  const updateName = UPDATE(m);
  const refs: Record<string, string> = {};
  const specs: StatusSpec[] = [
    { ref: uuid(), name: 'Draft', category: 'TODO' },
    { ref: uuid(), name: 'Ready', category: 'IN_PROGRESS' },
    { ref: uuid(), name: 'On hold', category: 'IN_PROGRESS' },
    { ref: uuid(), name: 'Sent to print', category: 'IN_PROGRESS' },
    { ref: uuid(), name: 'Printed', category: 'DONE' },
  ];
  specs.forEach((s) => (refs[s.name] = s.ref));
  const uSpecs: StatusSpec[] = [
    { ref: uuid(), name: 'To Do', category: 'TODO' },
    { ref: uuid(), name: 'In Progress', category: 'IN_PROGRESS' },
    { ref: uuid(), name: 'Done', category: 'DONE' },
  ];
  const urefs: Record<string, string> = {};
  uSpecs.forEach((s) => (urefs[s.name] = s.ref));

  const statuses = await resolveStatuses([...specs, ...uSpecs], m);
  const workflows: any[] = [];
  const [printId, updateId] = [await workflowId(printName), await workflowId(updateName)];
  if (printId === null) workflows.push(printWorkflowBody(printName, refs, validatorExtensionKey()));
  if (updateId === null) workflows.push(labelUpdateWorkflowBody(updateName, urefs));
  if (m.started?.includes('workflows')) {
    // Made by a try that Jira never confirmed
    for (const id of [printId, updateId]) if (id && !m.workflowIds.includes(id)) m.workflowIds.push(id);
    for (const s of statuses) if (s.ours && !m.statusesCreated.includes(String(s.id))) m.statusesCreated.push(String(s.id));
  }
  for (const s of statuses) delete s.ours;
  if (workflows.length) {
    await starting(m, 'workflows');
    const res = await jira('POST', '/rest/api/3/workflows/create', { scope: { type: 'GLOBAL' }, statuses, workflows });
    for (const w of res.workflows ?? []) m.workflowIds.push(String(w.id));
    for (const s of res.statuses ?? []) if (!statuses.find((x) => x.id === String(s.id))) m.statusesCreated.push(String(s.id));
  }
  m.workflows = { print: printName, update: updateName };
}

export async function ensureLabelPrintProject(m: DemoManifest, leadAccountId: string): Promise<void> {
  if (m.lp?.projectId) return;
  const LP_KEY = lpKey(m);
  const existing = await jiraStatus('GET', `/rest/api/3/project/${LP_KEY}`);
  if (existing.status === 200) {
    const types = await jira('GET', `/rest/api/3/project/${LP_KEY}?expand=issueTypes`);
    const pj = (types.issueTypes ?? []).find((t: any) => t.name === 'Print job');
    const lu = (types.issueTypes ?? []).find((t: any) => t.name === 'Label update');
    m.lp = { projectId: String(existing.body.id), created: !!m.started?.includes(LP_KEY), printJobTypeId: pj?.id ?? '', labelUpdateTypeId: lu?.id ?? pj?.id ?? '' };
    return;
  }
  const printJobTypeId = await ensureIssueType('Print job', 'A label print run for one product (May Contain).', m);
  const labelUpdateTypeId = await ensureIssueType('Label update', 'Change a printed label after a supplier change (May Contain).', m);
  await freeSuffix(m);
  await ensureWorkflows(m);

  // freeSuffix found these names free, so a scheme that has one now was made by this build
  m.issueTypeSchemeId ??= (await typeSchemeId(PRINT(m))) ?? undefined;
  if (!m.issueTypeSchemeId) {
    const its = await jira('POST', '/rest/api/3/issuetypescheme', {
      name: PRINT(m),
      description: 'Print jobs and label updates.',
      defaultIssueTypeId: printJobTypeId,
      issueTypeIds: [printJobTypeId, labelUpdateTypeId],
    });
    m.issueTypeSchemeId = String(its.issueTypeSchemeId);
  }

  m.workflowSchemeId ??= (await workflowSchemeId(PRINT(m))) ?? undefined;
  if (!m.workflowSchemeId) {
    const wfs = await jira('POST', '/rest/api/3/workflowscheme', {
      name: PRINT(m),
      description: 'Print jobs use the gated workflow; label updates use a simple one.',
      defaultWorkflow: m.workflows!.update,
      issueTypeMappings: { [printJobTypeId]: m.workflows!.print },
    });
    m.workflowSchemeId = String(wfs.id);
  }

  await starting(m, LP_KEY);
  const created = await jira('POST', '/rest/api/3/project', {
    key: LP_KEY,
    name: 'Label print',
    description: own(m) ? `Label print jobs, held by May Contain while an allergen question is open ${OWN_MARK}.` : `Hartwell Bakehouse label print jobs ${DEMO_MARK}.`,
    projectTypeKey: 'business',
    leadAccountId,
    assigneeType: 'UNASSIGNED',
    issueTypeScheme: Number(m.issueTypeSchemeId),
    workflowScheme: Number(m.workflowSchemeId),
  });
  m.lp = { projectId: String(created.id), created: true, printJobTypeId, labelUpdateTypeId };
}

/** Check that the validator is attached to "Send to print" in the live workflow. */
export async function validatorAttached(workflowName: string): Promise<boolean> {
  try {
    const res = await jira('POST', '/rest/api/3/workflows', { workflowNames: [workflowName] });
    const wf = (res.workflows ?? [])[0];
    const t = (wf?.transitions ?? []).find((x: any) => x.name === 'Send to print');
    // Another app's expression, another installation's copy of ours, or ours switched off, blocks nothing
    const gate = validatorExtensionKey();
    return !!t?.validators?.some((v: any) => v.ruleKey === 'forge:expression-validator' && v.parameters?.key === gate && String(v.parameters?.disabled ?? 'false') !== 'true');
  } catch (e) {
    if (e instanceof JiraError) return false;
    throw e;
  }
}
