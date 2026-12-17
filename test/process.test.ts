// The change pipeline's edge cases: a product with no current label is reported, not passed; and a hold
// with no owner is still opened, falls back to the admin who set up May Contain, and says so.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { INGREDIENTS, PRODUCTS, SAMPLE_NOTES, SUPPLIERS } from '../src/shared/catalog';
import { demoSiteData } from '../src/shared/demoSiteData';
import { bagClaim, GOODS_IN_READER } from '../src/shared/goodsIn';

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
  breakHold: '',
  onFile: {} as Record<string, string>,
  issueText: '',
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
        return { id: i.id, name: i.name, item_code: i.itemCode, label_text: st.onFile[i.id] ?? i.label, supplier_name: s.name, supplier_code: s.code };
      }),
    productsUsing: async (ingId: string) => PRODUCTS.filter((p) => p.recipe.includes(ingId)).map((p) => ({ id: p.id, name: p.name, gtin: p.gtin, line: p.line, recipe_id: p.id })),
    currentLabel: async (productId: string) => st.labels[productId] ?? null,
    recipeIngredients: async (productId: string) =>
      PRODUCTS.find((p) => p.id === productId)!.recipe.map((id) => {
        const i = INGREDIENTS.find((x) => x.id === id)!;
        return { id: i.id, label_text: st.onFile[i.id] ?? i.label };
      }),
    savePending: async (q: any) => void st.pending.push(q),
    dropStalePending: async () => undefined,
    jobsAtPrinter: async (productId: string) => st.atPrinter[productId] ?? [],
    openPrintJobs: async (productId: string) => st.jobs[productId] ?? [],
    insertHold: async (h: any) => {
      if (st.breakHold === h.issue_key) throw new Error('SQL timed out');
      if (st.holds.some((x) => x.issue_key === h.issue_key && x.allergen === h.allergen)) return false;
      return st.holds.push(h), true;
    },
    holdFor: async (_c: string, k: string, a: string) => st.holds.find((x) => x.issue_key === k && x.allergen === a) ?? null,
    setHoldEvidence: async (id: string, e: string) => void (st.holds.find((x) => x.id === id).evidence_json = e),
    updateHold: async (id: string, f: any) => void Object.assign(st.holds.find((x) => x.id === id), { state: f.state }),
    setPrintJob: async () => undefined,
    holdsForIssue: async (k: string) => st.holds.filter((x) => x.issue_key === k),
  };
});
vi.mock('../src/settings', () => ({
  getSettings: async () => st.settings,
  ruleOptions: async () => ({ market: st.settings.market, declareRefinedOils: false, customSynonyms: [] }),
}));
vi.mock('../src/demo/manifest', () => ({ loadManifest: async () => st.manifest }));
vi.mock('../src/jira/holds', () => ({
  syncHoldProperty: async (k: string) => ({ open: st.holds.filter((h) => h.issue_key === k && h.state === 'open').length }),
  transitionTo: async () => true,
  comment: async (key: string, ...lines: string[]) => void st.comments.push({ key, text: lines.join(' ') }),
  notify: async (_k: string, ids: string[]) => void st.notified.push(ids.filter(Boolean)),
  assign: async (_k: string, id: string) => void (id && st.assigned.push(id)),
  person: async (id: string) => ({ accountId: id, displayName: id ? `Person ${id}` : 'Nobody yet' }),
  adfToText: (d: any) => d ?? '',
}));
// Owner picking reads Jira: no changelog, and every account asked about is an active person.
vi.mock('../src/jira/client', () => ({
  jira: async (_m: string, path: string) => (path.includes('/changelog') ? { values: [] } : path.startsWith('/rest/api/3/user') ? { accountType: 'atlassian', active: true } : path.includes('fields=summary,description') ? { fields: { summary: 'Change', description: st.issueText } } : {}),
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
  st.change = { id: 'chg-1', request_key: 'SUP-1', note_text: note, claim_json: null, result_json: JSON.stringify({ confirmed: { by: 'Ann', at: '' } }), created_by: null }; // the pattern reader's fields, confirmed by a person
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
  st.breakHold = '';
  st.onFile = {};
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
    expect(st.change.status).toBe('needs_input'); // one product was not checked, so it is not finished
    expect(JSON.parse(st.change.result_json).gaps.map((g: any) => g.code)).toEqual(['no_label']);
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

describe('a check that is not complete is never a pass', () => {
  beforeEach(() => {
    st.labels['prd-harvest'] = label('prd-harvest', 'owner-1');
    st.labels['prd-honeyoat'] = label('prd-honeyoat', 'owner-1');
  });
  const gaps = () => (JSON.parse(st.change.result_json).gaps ?? []).map((g: any) => g.code);

  it('waits for a person when only the pattern reader read the note, and still holds what it found', async () => {
    st.change.result_json = null;
    st.jobs['prd-harvest'] = [{ issue_key: 'LP-1', issue_id: '1', status: 'Ready' }];
    await processChange('chg-1');
    expect(st.holds).toHaveLength(1);
    expect(st.change.status).toBe('needs_input');
    expect(gaps()).toEqual(['simple_reader']);
    expect(st.comments.find((c) => c.key === 'SUP-1')?.text).toMatch(/not fully checked this request/);
  });

  it('waits when an attachment could not be read, and says which', async () => {
    st.change.unread_json = JSON.stringify(['spec.png: an image, which May Contain does not read']);
    await processChange('chg-1');
    expect(st.change.status).toBe('needs_input');
    expect(gaps()).toEqual(['unread']);
    expect(st.comments.find((c) => c.key === 'SUP-1')?.text).toContain('spec.png');
  });

  it('waits when the request has no text, or no change was found in it', async () => {
    st.change.note_text = '';
    await processChange('chg-1');
    expect([st.change.status, ...gaps()]).toEqual(['needs_input', 'no_text']);
    st.change.result_json = JSON.stringify({ confirmed: { by: 'Ann', at: '' } });
    st.change.note_text = 'Dear customer, happy holidays from all of us at the mill.';
    await processChange('chg-1');
    expect([st.change.status, ...gaps()]).toEqual(['needs_input', 'nothing_new']);
    expect(st.comments.some((c) => /No label print job was held/.test(c.text))).toBe(false);
  });

  it('says it once: a second run with the same gaps adds no comment', async () => {
    st.change.note_text = '';
    await processChange('chg-1');
    await processChange('chg-1');
    expect(st.comments.filter((c) => c.key === 'SUP-1')).toHaveLength(1);
  });

  it('a retry reads the request again', async () => {
    st.change.note_text = '';
    st.issueText = note;
    await processChange('chg-1', { reread: true });
    expect(st.change.note_text).toContain(note.slice(0, 40));
    st.issueText = '';
  });

  it('one job whose hold fails does not cost the others, and the change ends as an error naming it', async () => {
    st.jobs['prd-harvest'] = [{ issue_key: 'LP-1', issue_id: '1', status: 'Ready' }, { issue_key: 'LP-3', issue_id: '3', status: 'Ready' }];
    st.breakHold = 'LP-1';
    await expect(processChange('chg-1')).rejects.toThrow(/Could not hold LP-1/);
    expect(st.holds.map((h) => h.issue_key)).toEqual(['LP-3']);
    expect(st.change.status).toBe('error');
    expect(st.comments.find((c) => c.key === 'SUP-1')?.text).toMatch(/LP-1.*by hand/);
  });

  it('an answered question stays answered when the same note is checked again', async () => {
    st.jobs['prd-harvest'] = [{ issue_key: 'LP-1', issue_id: '1', status: 'Ready' }];
    await processChange('chg-1');
    st.holds[0].state = 'answered';
    const said = st.comments.filter((c) => c.key === 'LP-1').length;
    await processChange('chg-1');
    expect(st.holds[0].state).toBe('answered');
    expect(st.comments.filter((c) => c.key === 'LP-1' && /put this print job on hold/.test(c.text))).toHaveLength(said);
    expect(st.change.status).toBe('passed');
  });
});

describe('a note about a change that is in the recipe on file already', () => {
  const peanuts = { 'ing-soynuts': 'ROASTED PEANUTS (PEANUTS, PEANUT OIL)' };
  beforeEach(() => {
    st.onFile = peanuts;
    st.labels = { 'prd-harvest': label('prd-harvest'), 'prd-honeyoat': label('prd-honeyoat') };
    st.jobs = { 'prd-harvest': [{ issue_key: 'LP-1', issue_id: '1', status: 'Ready' }], 'prd-honeyoat': [{ issue_key: 'LP-2', issue_id: '2', status: 'Ready' }] };
  });

  it('still holds the product whose printed label does not declare it', async () => {
    st.labels['prd-harvest'].contains_line = 'CONTAINS: WHEAT, MILK, SOY, PEANUT.';
    await processChange('chg-1');
    expect(st.holds.map((h) => [h.issue_key, h.allergen])).toEqual([['LP-2', 'peanut']]);
    expect(JSON.parse(st.holds[0].evidence_json).hits[0].matchedText).toMatch(/PEANUT/i);
    expect(st.change.status).toBe('held');
  });

  it('says so, instead of "no allergen change", when every label declares it', async () => {
    for (const l of Object.values(st.labels) as any[]) l.contains_line = 'CONTAINS: WHEAT, MILK, SOY, PEANUT.';
    st.holds = [{ id: 'h9', issue_key: 'LP-2', allergen: 'milk', state: 'open' }];
    await processChange('chg-1');
    expect(st.change.status).toBe('passed');
    expect(JSON.parse(st.change.result_json).passReason).toMatch(/^Nothing new: the recipe on file already has Peanut from this ingredient/);
    expect(st.comments.find((c) => c.key === 'LP-1')?.text).toContain('Nothing is held.');
    // Never "nothing is held" on a job that another note holds
    expect(st.comments.find((c) => c.key === 'LP-2')?.text).toContain('the one already open stays');
  });
});

describe('a change opened by the goods-in check', () => {
  const bag = 'INGREDIENTS: SALT, ONION POWDER, SOY SAUCE POWDER (SOYBEANS, WHEAT, SALT), GARLIC POWDER, YEAST EXTRACT. CONTAINS: SOY, WHEAT.';
  const open = () => {
    const data = demoSiteData('2026-12-17');
    const c = bagClaim(data.ingredients.find((i) => i.id === 'ing-seasoning44')!, bag, '', { market: 'US' });
    st.labels = { 'prd-seasalt': label('prd-seasalt', 'owner-1') };
    st.jobs = { 'prd-seasalt': [{ issue_key: 'LP-4', issue_id: '4', status: 'Ready' }] };
    st.change = { id: 'chg-1', request_key: 'SUP-1', note_text: c.note, claim_json: JSON.stringify(c.claim), result_json: JSON.stringify({ extraction: { model: GOODS_IN_READER, ms: 0, fallback: false } }), created_by: null };
    return c;
  };

  it('holds the label without asking the model', async () => {
    open();
    await processChange('chg-1');
    expect(st.holds.map((h) => [h.issue_key, h.allergen])).toEqual([['LP-4', 'soy']]);
    expect(st.change.status).toBe('held');
    expect(st.events.find((e) => e.stage === 'extract')?.payload.summary).toContain('no model was used');
    expect(JSON.parse(st.holds[0].evidence_json).quote).toContain('SOY SAUCE POWDER');
  });

  it('keeps its fields on a retry of the same request, and reads it again once the request was edited', async () => {
    const c = open();
    st.issueText = c.note;
    await processChange('chg-1', { reread: true });
    expect(JSON.parse(st.change.result_json).extraction.model).toBe(GOODS_IN_READER);
    st.issueText = `${c.note}\n\nCorrection: the bag also lists whey.`;
    await processChange('chg-1', { reread: true });
    expect(JSON.parse(st.change.result_json).extraction.model).not.toBe(GOODS_IN_READER);
  });
});
