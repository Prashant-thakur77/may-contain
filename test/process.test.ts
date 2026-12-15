// The change pipeline's edge cases: a product with no current label is reported, not passed; and a hold
// with no owner is still opened, falls back to the admin who set up May Contain, and says so.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { INGREDIENTS, PRODUCTS, SAMPLE_NOTES, SUPPLIERS } from '../src/shared/catalog';

const st = vi.hoisted(() => ({
  change: null as any,
  updates: [] as any[],
  events: [] as { stage: string; payload: any }[],
  holds: [] as any[],
  pending: [] as any[],
  atPrinter: {} as Record<string, any[]>,
  labels: {} as Record<string, any>,
  jobs: {} as Record<string, any[]>,
  comments: [] as { key: string; text: string }[],
  assigned: [] as string[],
  notified: [] as string[][],
  manifest: null as any,
  settings: { market: 'US', declareRefinedOils: false, escalationMinutes: 240, backupOwners: {} as Record<string, string>, defaultBackup: '', trustedSupplierDomains: [] as string[] },
}));

vi.mock('@forge/llm', () => ({ chat: async () => { throw new Error('no model in tests'); } }));
vi.mock('@forge/events', () => ({ Queue: class { push = async () => undefined; } }));
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => undefined } }));
vi.mock('@forge/api', () => ({ default: { asUser: () => ({ requestTeamworkGraph: async () => ({ json: async () => ({ data: null }) }) }) }, route: () => '', assumeTrustedRoute: () => '' }));
vi.mock('../src/realtime', () => ({ publish: async () => undefined, HOLDS_CHANNEL: 'mc-holds' }));
vi.mock('../src/db/repo', async () => {
  const real = await vi.importActual<any>('../src/db/repo');
  return {
    safeJson: real.safeJson,
    change: async () => st.change,
    updateChange: async (_id: string, f: any) => {
      st.updates.push(f);
      Object.assign(st.change, f);
    },
    addEvent: async (_id: string, _key: string, stage: string, payload: any) => void st.events.push({ stage, payload }),
    allIngredients: async () =>
      INGREDIENTS.map((i) => {
        const s = SUPPLIERS.find((x) => x.id === i.supplierId)!;
        return { id: i.id, name: i.name, item_code: i.itemCode, label_text: i.label, supplier_name: s.name, supplier_code: s.code };
      }),
    productsUsing: async (ingId: string) => PRODUCTS.filter((p) => p.recipe.includes(ingId)).map((p) => ({ id: p.id, name: p.name, gtin: p.gtin, line: p.line, recipe_id: p.id })),
    currentLabel: async (productId: string) => st.labels[productId] ?? null,
    recipeIngredients: async (productId: string) =>
      PRODUCTS.find((p) => p.id === productId)!.recipe.map((id) => {
        const i = INGREDIENTS.find((x) => x.id === id)!;
        return { id: i.id, label_text: i.label };
      }),
    savePending: async (q: any) => void st.pending.push(q),
    dropStalePending: async () => undefined,
    jobsAtPrinter: async (productId: string) => st.atPrinter[productId] ?? [],
    openPrintJobs: async (productId: string) => st.jobs[productId] ?? [],
    insertHold: async (h: any) => (st.holds.push(h), true),
    setPrintJob: async () => undefined,
  };
});
vi.mock('../src/settings', () => ({
  getSettings: async () => st.settings,
  ruleOptions: async () => ({ market: st.settings.market, declareRefinedOils: false, customSynonyms: [] }),
}));
vi.mock('../src/demo/manifest', () => ({ loadManifest: async () => st.manifest }));
vi.mock('../src/jira/holds', () => ({
  syncHoldProperty: async () => ({ open: 1 }),
  transitionTo: async () => true,
  comment: async (key: string, ...lines: string[]) => void st.comments.push({ key, text: lines.join(' ') }),
  notify: async (_k: string, ids: string[]) => void st.notified.push(ids.filter(Boolean)),
  assign: async (_k: string, id: string) => void (id && st.assigned.push(id)),
  person: async (id: string) => ({ accountId: id, displayName: id ? `Person ${id}` : 'Nobody yet' }),
  adfToText: () => '',
}));
// Owner picking reads Jira: no changelog, and every account asked about is an active person.
vi.mock('../src/jira/client', () => ({
  jira: async (_m: string, path: string) => (path.includes('/changelog') ? { values: [] } : path.startsWith('/rest/api/3/user') ? { accountType: 'atlassian', active: true } : {}),
  jiraStatus: async () => ({ status: 200 }),
  enc: encodeURIComponent,
}));

const { processChange, noLabelMessage } = await import('../src/pipeline/process');
const { noOwner } = await import('../src/views');

const note = SAMPLE_NOTES.find((n) => n.id === 'peanut')!.text;
const label = (productId: string, owner: string | null = null) => {
  const p = PRODUCTS.find((x) => x.id === productId)!;
  return { id: `lbl-${productId}`, product_id: productId, version: p.labelVersion, ingredients_text: '', contains_line: p.contains, pal_line: '', owner_account: owner, issue_key: null, status: 'current' };
};

beforeEach(() => {
  st.change = { id: 'chg-1', request_key: 'SUP-1', note_text: note, claim_json: null, result_json: null, created_by: null };
  st.updates = [];
  st.events = [];
  st.holds = [];
  st.pending = [];
  st.atPrinter = {};
  st.labels = {};
  st.jobs = {};
  st.comments = [];
  st.assigned = [];
  st.notified = [];
  st.manifest = null;
  st.settings = { ...st.settings, backupOwners: {}, defaultBackup: '' };
});

describe('a product with no current label', () => {
  it('is reported in the change events and on the request, and the change is not a pass', async () => {
    // Honey Oat Bars has a label; Harvest Crunch Cookies has none on file.
    st.labels['prd-honeyoat'] = label('prd-honeyoat', 'owner-1');
    await processChange('chg-1');
    const msg = noLabelMessage('Harvest Crunch Cookies');
    expect(msg).toBe('Harvest Crunch Cookies has no current label on file: import or set its label to check it.');
    expect(st.events.find((e) => e.stage === 'no_label')?.payload.summary).toBe(msg);
    const result = JSON.parse(st.change.result_json);
    expect(result.unlabelled).toEqual([{ product: 'Harvest Crunch Cookies', printJobs: [], message: msg }]);
    expect(st.change.status).toBe('needs_input');
    expect(result.passReason).toBeUndefined();
    expect(st.comments.some((c) => c.key === 'SUP-1' && c.text.includes(msg))).toBe(true);
    expect(st.comments.some((c) => /Nothing is held|No label print job was held/.test(c.text))).toBe(false);
  });

  it('still holds the products it could check, and lists the one it could not', async () => {
    st.labels['prd-honeyoat'] = label('prd-honeyoat', 'owner-1');
    st.jobs['prd-honeyoat'] = [{ issue_key: 'LP-2', issue_id: '2', status: 'Ready' }];
    st.jobs['prd-harvest'] = [{ issue_key: 'LP-1', issue_id: '1', status: 'Ready' }];
    await processChange('chg-1');
    expect(st.holds.map((h) => h.issue_key)).toEqual(['LP-2']);
    expect(st.change.status).toBe('held');
    expect(JSON.parse(st.change.result_json).unlabelled).toEqual([{ product: 'Harvest Crunch Cookies', printJobs: ['LP-1'], message: noLabelMessage('Harvest Crunch Cookies') }]);
  });
});

describe('a hold with no owner', () => {
  beforeEach(() => {
    st.labels['prd-harvest'] = label('prd-harvest');
    st.labels['prd-honeyoat'] = label('prd-honeyoat');
    st.jobs['prd-harvest'] = [{ issue_key: 'LP-1', issue_id: '1', status: 'Ready' }];
  });

  it('goes to the site default backup when one is set', async () => {
    st.settings.defaultBackup = 'backup-1';
    await processChange('chg-1');
    expect(st.holds[0]).toMatchObject({ owner_account: 'backup-1' });
    expect(JSON.parse(st.holds[0].evidence_json).ownerHow).toBe('default_backup');
    expect(noOwner(st.holds[0], JSON.parse(st.holds[0].evidence_json))).toBe(false);
  });

  it('with no backup, goes to the Jira admin who set up May Contain, flagged as no owner found', async () => {
    st.manifest = { ownerAccountId: 'admin-1', issues: [] };
    await processChange('chg-1');
    expect(st.holds).toHaveLength(1);
    expect(st.holds[0].owner_account).toBe('admin-1');
    expect(st.holds[0].owner_reason).toMatch(/^No owner found: set a backup in Settings/);
    expect(st.assigned).toEqual(['admin-1']);
    expect(st.notified).toEqual([['admin-1']]);
    expect(noOwner(st.holds[0], JSON.parse(st.holds[0].evidence_json))).toBe(true);
  });

  it('with nobody at all, the hold is still opened and the job held, and the comment says what to do', async () => {
    await processChange('chg-1');
    expect(st.holds).toHaveLength(1);
    expect(st.holds[0]).toMatchObject({ issue_key: 'LP-1', owner_account: '', state: 'open' });
    expect(st.change.status).toBe('held');
    expect(st.assigned).toEqual([]);
    const c = st.comments.find((x) => x.key === 'LP-1')!.text;
    expect(c).toMatch(/No owner found: set a backup in Settings\. Until then any Jira admin can answer it/);
    expect(c).not.toMatch(/Asking Nobody/);
    expect(noOwner(st.holds[0], JSON.parse(st.holds[0].evidence_json))).toBe(true);
  });
});

describe('a change with nothing to hold yet', () => {
  beforeEach(() => {
    st.labels['prd-harvest'] = label('prd-harvest', 'owner-1');
    st.labels['prd-honeyoat'] = label('prd-honeyoat', 'owner-1');
  });

  it('keeps the question on each product, so a later print job is asked', async () => {
    await processChange('chg-1');
    expect(st.holds).toHaveLength(0);
    expect(new Set(st.pending.map((q) => `${q.product_id}:${q.allergen}`))).toEqual(new Set(['prd-harvest:peanut', 'prd-honeyoat:peanut']));
    expect(JSON.parse(st.pending[0].evidence_json)).toMatchObject({ requestKey: 'SUP-1', labelVersionId: expect.stringMatching(/^lbl-/) });
    expect(JSON.parse(st.change.result_json).passReason).toMatch(/a print job added before that is held$/);
  });

  it('a job already at the printer cannot be held: the job and its label owner are told to stop it', async () => {
    st.atPrinter['prd-harvest'] = [{ issue_key: 'LP-1', issue_id: '1', status: 'Sent to print' }];
    await processChange('chg-1');
    expect(st.holds).toHaveLength(0);
    expect(st.comments.find((c) => c.key === 'LP-1')?.text).toMatch(/Already sent to print: May Contain cannot hold this job.*Stop the print run/);
    expect(st.notified).toEqual([['owner-1']]);
    expect(JSON.parse(st.change.result_json).unscheduled.find((u: any) => u.product === 'Harvest Crunch Cookies').atPrinter).toEqual(['LP-1']);
  });
});
