// A question outlives the print jobs of the day: a job added, linked or re-opened after the supplier change is
// asked the same question, until a newer label declares it or a person decides for the product.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({
  jobs: {} as Record<string, any>,
  label: null as any,
  products: [] as any[],
  pending: [] as any[],
  holds: [] as any[],
  audits: [] as any[],
  comments: [] as { key: string; text: string }[],
  notified: [] as string[],
  moved: [] as string[],
  synced: [] as string[],
  props: [] as { path: string; body: any }[],
  issue: null as any,
  droppedFixes: [] as string[],
}));

vi.mock('@forge/llm', () => ({ chat: async () => { throw new Error('no model in tests'); } }));
vi.mock('@forge/events', () => ({ Queue: class { push = async () => undefined; } }));
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => undefined } }));
vi.mock('@forge/api', () => ({ default: {}, getAppContext: () => ({}), route: () => '', assumeTrustedRoute: () => '' }));
vi.mock('../src/realtime', () => ({ publish: async () => undefined, HOLDS_CHANNEL: 'mc-holds' }));
vi.mock('../src/graph/teamwork', () => ({ pickOwner: async () => ({ accountId: 'owner-1', reason: 'Owner of the label', how: 'label_owner' }) }));
vi.mock('../src/registers/labelCheck', () => ({ requireCoordinator: async () => undefined }));
vi.mock('../src/jira/access', () => ({ requireBrowse: async () => undefined, issueKeyOrThrow: (k: string) => k }));
vi.mock('../src/db/repo', async () => {
  const real = await vi.importActual<any>('../src/db/repo');
  const openHold = (h: any) => ['open', 'awaiting_label', 'escalated'].includes(h.state);
  return {
    safeJson: real.safeJson,
    printJob: async (k: string) => st.jobs[k] ?? null,
    upsertPrintJob: async (j: any) => void (st.jobs[j.issue_key] = j),
    setPrintJob: async (k: string, f: any) => void Object.assign(st.jobs[k], f),
    deletePrintJob: async (k: string) => void delete st.jobs[k],
    deleteLabelFix: async (k: string) => void st.droppedFixes.push(k),
    product: async (id: string) => st.products.find((p) => p.id === id) ?? null,
    allProducts: async () => st.products,
    currentLabel: async () => st.label,
    unsettledPending: async (id: string) => st.pending.filter((q) => q.product_id === id && !q.settled),
    insertHold: async (h: any) => {
      if (st.holds.some((x) => x.change_id === h.change_id && x.issue_key === h.issue_key && x.allergen === h.allergen)) return false;
      st.holds.push(h);
      return true;
    },
    holdFor: async (c: string, k: string, a: string) => st.holds.find((x) => x.change_id === c && x.issue_key === k && x.allergen === a) ?? null,
    setHoldEvidence: async (id: string, e: string) => void (st.holds.find((h) => h.id === id).evidence_json = e),
    holdsForIssue: async (k: string) => st.holds.filter((h) => h.issue_key === k),
    holdsByLabelUpdate: async (k: string) => st.holds.filter((h) => h.label_update_key === k && openHold(h)),
    updateHold: async (id: string, f: any) => void Object.assign(st.holds.find((h) => h.id === id), { state: f.state }),
    insertAudit: async (kind: string, account: string, payload: any) => void st.audits.push({ kind, account, payload }),
  };
});
vi.mock('../src/db/sql', () => ({ newId: (p: string) => `${p}-${st.holds.length + 1}`, migrate: async () => [], toSqlDate: () => '', fromSqlDate: (s: string) => s }));
vi.mock('../src/settings', () => ({ getSettings: async () => ({ market: 'US', backupOwners: {}, defaultBackup: '' }), ruleOptions: async () => ({ market: 'US', declareRefinedOils: false, customSynonyms: [] }) }));
vi.mock('../src/demo/manifest', () => ({ loadManifest: async () => ({ lp: { projectId: '10', printJobTypeId: '77', labelUpdateTypeId: '78' }, issues: [] }), saveManifest: async () => undefined }));
vi.mock('../src/jira/holds', () => ({
  syncHoldProperty: async (k: string) => (st.synced.push(k), { open: st.holds.filter((h) => h.issue_key === k && ['open', 'awaiting_label', 'escalated'].includes(h.state)).length }),
  transitionTo: async (k: string, s: string) => (st.moved.push(`${k}>${s}`), true),
  comment: async (key: string, ...lines: string[]) => void st.comments.push({ key, text: lines.join(' ') }),
  notify: async (k: string) => void st.notified.push(k),
  assign: async () => undefined,
  person: async (id: string) => ({ accountId: id, displayName: `Person ${id}` }),
  adfToText: (d: any) => d ?? '',
}));
vi.mock('../src/jira/client', () => ({
  enc: encodeURIComponent,
  jiraStatus: async () => ({ status: 200 }),
  jira: async (method: string, path: string, body: any) => {
    if (method === 'PUT') return void st.props.push({ path, body });
    return st.issue;
  },
}));

const { catchUpPrintJob, labelSettles } = await import('../src/pipeline/hold');
const { adoptPrintJob, linkPrintJob, onIssueDeleted } = await import('../src/printJobs');

const COOKIES = { id: 'prd-imp-1', name: 'Harvest Crunch Cookies', gtin: '2004011000011', line: 'Cookies', recipe_id: 'r1' };
const BARS = { id: 'prd-imp-2', name: 'Honey Oat Bars', gtin: '2004011000028', line: 'Bars', recipe_id: 'r2' };
const peanut = (over: any = {}) => ({ change_id: 'chg-1', request_key: 'SUP-1', product_id: COOKIES.id, allergen: 'peanut', kind: 'allergen', market: 'US', evidence_json: JSON.stringify({ quote: 'roasted peanuts replace soy nuts', labelVersionId: 'lbl-v3' }), ...over });
const job = (key: string, over: any = {}) => ({ issue_key: key, issue_id: '900', product_id: COOKIES.id, label_version_id: 'lbl-v3', status: 'Draft', ...over });
const issue = (summary: string, over: any = {}) => ({ id: '900', fields: { summary, description: '', status: { name: 'Draft' }, issuetype: { id: '77' }, project: { id: '10' }, ...over } });

beforeEach(() => {
  Object.assign(st, { jobs: {}, products: [COOKIES, BARS], pending: [peanut()], holds: [], audits: [], comments: [], notified: [], moved: [], synced: [], props: [], issue: null, droppedFixes: [] });
  st.label = { id: 'lbl-v3', version: 3, product_id: COOKIES.id, ingredients_text: 'INGREDIENTS: WHEAT FLOUR.', contains_line: 'CONTAINS: WHEAT, SOY.', owner_account: 'owner-1', issue_key: null };
});

describe('a print job that comes after the supplier change', () => {
  it('is held with the same question, and says the change came first', async () => {
    st.jobs['LP-9'] = job('LP-9');
    expect(await catchUpPrintJob('LP-9')).toBe(1);
    expect(st.holds[0]).toMatchObject({ change_id: 'chg-1', issue_key: 'LP-9', allergen: 'peanut', owner_account: 'owner-1', state: 'open' });
    expect(st.moved).toEqual(['LP-9>On hold']);
    expect(st.comments[0]!.text).toContain('The supplier change came before this print job.');
    expect(st.comments[0]!.text).toContain('SUP-1: "roasted peanuts replace soy nuts"');
    expect(st.notified).toEqual(['LP-9']);
  });

  it('is asked once: running it again opens nothing and adds no comment', async () => {
    st.jobs['LP-9'] = job('LP-9');
    await catchUpPrintJob('LP-9');
    st.holds[0].state = 'answered';
    expect(await catchUpPrintJob('LP-9')).toBe(0);
    expect(st.holds).toHaveLength(1);
    expect(st.comments).toHaveLength(1);
  });

  it('is not held once a newer label declares the allergen, or a person decided for the product', async () => {
    st.jobs['LP-9'] = job('LP-9');
    st.label = { ...st.label, id: 'lbl-v4', version: 4, contains_line: 'CONTAINS: WHEAT, PEANUT.' };
    expect(await catchUpPrintJob('LP-9')).toBe(0);
    st.label = { ...st.label, id: 'lbl-v3', contains_line: 'CONTAINS: WHEAT, SOY.' };
    st.pending = [{ ...peanut(), settled: true }];
    expect(await catchUpPrintJob('LP-9')).toBe(0);
    expect(st.holds).toHaveLength(0);
    expect(st.synced).toEqual(['LP-9', 'LP-9']);
  });

  it('is still held when the newer label does not declare it', async () => {
    st.jobs['LP-9'] = job('LP-9');
    st.label = { ...st.label, id: 'lbl-v4', version: 4, contains_line: 'CONTAINS: WHEAT, MILK.' };
    expect(await catchUpPrintJob('LP-9')).toBe(1);
  });

  it('leaves a job that is already printed alone', async () => {
    st.jobs['LP-9'] = job('LP-9', { status: 'Printed' });
    expect(await catchUpPrintJob('LP-9')).toBe(0);
    expect(st.holds).toHaveLength(0);
  });
});

describe('labelSettles', () => {
  const opts = { market: 'US' as const, declareRefinedOils: false, customSynonyms: [] };
  const label = (contains_line: string, ingredients_text = '') => ({ id: 'lbl-v4', contains_line, ingredients_text });
  it('a new tree nut has to be named, not only the group', () => {
    const q = { allergen: 'tree_nut', kind: 'allergen' as const, evidence: { labelVersionId: 'lbl-v3', newSpecies: ['cashew'] } };
    expect(labelSettles(q, label('CONTAINS: TREE NUTS (PECANS).'), opts)).toBe(false);
    expect(labelSettles(q, label('CONTAINS: TREE NUTS (PECANS, CASHEWS).'), opts)).toBe(true);
  });
  it('in the EU the ingredient list is what declares', () => {
    const q = { allergen: 'milk', kind: 'allergen' as const, evidence: { labelVersionId: 'lbl-v3' } };
    expect(labelSettles(q, label('', 'INGREDIENTS: SUGAR, MILK POWDER.'), { ...opts, market: 'EU' })).toBe(true);
    expect(labelSettles(q, label('', 'INGREDIENTS: SUGAR.'), { ...opts, market: 'EU' })).toBe(false);
  });
  it('an unknown part is never settled by a label alone', () => {
    expect(labelSettles({ allergen: '?spice blend', kind: 'unknown', evidence: { labelVersionId: 'lbl-v3' } }, label('CONTAINS: MILK.'), opts)).toBe(false);
  });
});

describe('a print job made by hand in Jira', () => {
  it('is linked to the product its text names, and held when a change is waiting', async () => {
    st.issue = issue('Reprint Harvest Crunch Cookies, 2,000 labels');
    expect(await adoptPrintJob('LP-20')).toBe('linked');
    expect(st.jobs['LP-20']).toMatchObject({ product_id: COOKIES.id, label_version_id: 'lbl-v3' });
    expect(st.holds).toHaveLength(1);
  });

  it('cannot go to print until someone chooses, when the text names no product', async () => {
    st.issue = issue('Labels for Friday');
    expect(await adoptPrintJob('LP-21')).toBe('asked');
    expect(st.jobs['LP-21']).toBeUndefined();
    expect(st.props[0]!.path).toContain('LP-21/properties/maycontain.hold');
    expect(st.props[0]!.body).toMatchObject({ open: 1, unlinked: true });
    expect(st.props[0]!.body.message).toContain('choose which product this job prints');
    // The person chooses: the job is linked, checked and the block is rewritten
    expect(await linkPrintJob('qa-1', 'LP-21', COOKIES.id)).toEqual({ held: 1 });
    expect(st.audits).toEqual([{ kind: 'job_linked', account: 'qa-1', payload: { issueKey: 'LP-21', product: COOKIES.name, productId: COOKIES.id } }]);
    await expect(linkPrintJob('qa-1', 'LP-21', BARS.id)).rejects.toThrow(/already linked/);
  });

  it('other work items in the project are ignored', async () => {
    st.issue = issue('Label update: Harvest Crunch Cookies', { issuetype: { id: '78' } });
    expect(await adoptPrintJob('LP-22')).toBe('ignored');
    expect(st.props).toHaveLength(0);
    await expect(linkPrintJob('qa-1', 'LP-22', COOKIES.id)).rejects.toThrow(/not a Print job/);
  });
});

describe('work items deleted in Jira', () => {
  it('a deleted print job closes its questions, and the next job is asked again', async () => {
    st.jobs['LP-9'] = job('LP-9');
    await catchUpPrintJob('LP-9');
    await onIssueDeleted('LP-9', 'someone');
    expect(st.holds[0].state).toBe('closed');
    expect(st.jobs['LP-9']).toBeUndefined();
    expect(st.audits[0]).toMatchObject({ kind: 'job_deleted', account: 'someone', payload: { issueKey: 'LP-9', questions: 1 } });
    st.jobs['LP-10'] = job('LP-10');
    expect(await catchUpPrintJob('LP-10')).toBe(1);
  });

  it('a deleted Label update opens the question again', async () => {
    st.holds = [{ id: 'h1', change_id: 'chg-1', issue_key: 'LP-9', allergen: 'peanut', state: 'awaiting_label', label_update_key: 'LP-50' }];
    await onIssueDeleted('LP-50', null);
    expect(st.holds[0].state).toBe('open');
    expect(st.synced).toEqual(['LP-9']);
    expect(st.comments[0]!.text).toContain('LP-50 was deleted before it was done');
    expect(st.droppedFixes).toEqual(['LP-50']);
  });
});
