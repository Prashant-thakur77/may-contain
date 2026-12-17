// Hold drill: the question is a made-up change, the marking is exact, only the person asked can answer,
// and nothing in it can hold or release a print job.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoSiteData } from '../src/shared/demoSiteData';
import { drillScenario, markDrill, median, suggestDrill } from '../src/shared/drill';

const st = vi.hoisted(() => ({ rows: [] as any[], audit: [] as [string, any][], calls: [] as { method: string; url: string; body: any }[], comments: [] as string[], moved: [] as string[], asked: 'owner', alive: {} as Record<string, boolean>, printed: [] as any[] }));
const DATA = demoSiteData('2026-12-15');

vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => undefined } }));
vi.mock('@forge/api', () => ({ default: {}, route: () => '', assumeTrustedRoute: () => '' }));
vi.mock('../src/answers', () => ({ UserError: class extends Error { constructor(public code: string, m: string) { super(m); } } }));
vi.mock('../src/demo/manifest', () => ({ loadManifest: async () => ({ lp: { projectId: '1', labelUpdateTypeId: '2' }, issues: [], ownerAccountId: 'admin' }), saveManifest: async () => undefined }));
vi.mock('../src/graph/teamwork', () => ({ isHuman: async (id: string) => st.alive[id] !== false }));
vi.mock('../src/jira/access', () => ({ canBrowseProject: async () => true }));
vi.mock('../src/jira/client', () => ({ jira: async (method: string, url: string, body: any) => (st.calls.push({ method, url, body }), { key: 'LP-77' }) }));
vi.mock('../src/jira/holds', () => ({
  adf: (...p: string[]) => p.join('\n'),
  comment: async (_k: string, t: string) => void st.comments.push(t),
  notify: async () => undefined,
  person: async (id: string) => ({ accountId: id, displayName: `Name of ${id}` }),
  transitionTo: async (k: string, s: string) => void st.moved.push(`${k} ${s}`),
}));
vi.mock('../src/pipeline/hold', () => ({ whoIsAsked: async () => ({ accountId: st.asked, reason: 'Owns the label', how: 'label_owner' }) }));
vi.mock('../src/pipeline/process', () => ({ cloudId: async () => 'c', siteUrl: async () => 'https://site' }));
vi.mock('../src/settings', () => ({ getSettings: async () => ({ market: 'US', escalationMinutes: 240, backupOwners: { Cookies: 'backup' }, defaultBackup: '' }) }));
vi.mock('../src/registers/data', () => ({ loadSiteData: async () => DATA }));
vi.mock('../src/registers/labelCheck', () => ({ requireCoordinator: async () => undefined }));
vi.mock('../src/db/repo', async () => ({
  safeJson: (await vi.importActual<any>('../src/db/repo')).safeJson,
  drills: async () => st.rows,
  drillById: async (id: string) => st.rows.find((r) => r.id === id) ?? null,
  insertDrill: async (d: any) => void st.rows.unshift({ ...d, id: `drl-${st.rows.length}`, state: 'open', result_json: null, started_at: '2026-12-17 08:00:00', answered_at: null }),
  closeDrill: async (id: string, state: string, result: string | null) => {
    const r = st.rows.find((x) => x.id === id && x.state === 'open');
    if (!r) return false;
    Object.assign(r, { state, result_json: result, answered_at: '2026-12-17 08:12:00' });
    return true;
  },
  insertAudit: async (kind: string, _a: string, d: any) => void st.audit.push([kind, d]),
  product: async (id: string) => DATA.products.find((p) => p.id === id),
  currentLabel: async () => ({ version: 'v1', owner_account: 'owner' }),
  openPrintJobs: async () => st.printed,
  allCurrentLabels: async () => DATA.labels.map((l, i) => ({ product_id: l.productId, owner_account: i === 0 ? 'left' : 'owner' })),
}));

const { answerDrill, getDrills, missDrill, startDrill } = await import('../src/registers/drill');

beforeEach(() => {
  Object.assign(st, { rows: [], audit: [], calls: [], comments: [], moved: [], asked: 'owner', alive: { left: false }, printed: [] });
});

const pick = suggestDrill(DATA)!;
const scene = drillScenario(DATA, pick.ingredientId, pick.allergen)!;

describe('drill questions', () => {
  it('names every label that uses the ingredient and lacks the allergen, and no other', () => {
    const using = DATA.products.filter((p) => p.recipe.includes(pick.ingredientId)).map((p) => p.id);
    expect(scene.affected.length).toBeGreaterThan(0);
    expect(scene.affected.every((a) => using.includes(a.id))).toBe(true);
    expect(scene.affected.map((a) => a.id)).toContain(scene.productId);
  });

  it('has no question where the labels already contain the allergen, or the allergen is unknown', () => {
    const flour = DATA.ingredients.find((i) => /wheat flour/i.test(i.name))!;
    expect(drillScenario(DATA, flour.id, 'wheat')).toBeNull();
    expect(drillScenario(DATA, flour.id, 'moonlight')).toBeNull();
    expect(drillScenario(DATA, 'nope', 'milk')).toBeNull();
  });

  it('marks what was found, missed and ticked in error', () => {
    const products = DATA.products.map((p) => ({ id: p.id, label: p.name }));
    const want = products.slice(0, 2);
    expect(markDrill(want, 'change_label', want.map((x) => x.id), products)).toMatchObject({ full: true, missed: [], extra: [] });
    expect(markDrill(want, 'reject', [want[0]!.id, products[3]!.id], products)).toMatchObject({ full: false, found: [want[0]!.label], missed: [want[1]!.label], extra: [products[3]!.label] });
    expect(markDrill(want, 'not_affected', want.map((x) => x.id), products)).toMatchObject({ full: false, stopped: false });
  });

  it('takes the middle time, not the average', () => {
    expect(median([])).toBeNull();
    expect(median([5, 400, 7])).toBe(7);
    expect(median([4, 8])).toBe(6);
  });
});

describe('running a drill', () => {
  it('asks the person a real hold would ask, in a work item marked as practice, and touches no print job', async () => {
    const r = await startDrill('boss', pick, 'c');
    expect(r).toMatchObject({ issueKey: 'LP-77', owner: 'Name of owner' });
    expect(st.calls).toHaveLength(1);
    expect(st.calls[0]).toMatchObject({ method: 'POST', url: '/rest/api/3/issue', body: { fields: { assignee: { accountId: 'owner' } } } });
    expect(st.calls[0]!.body.fields.summary).toMatch(/^DRILL, nothing is held/);
    expect(st.calls[0]!.body.fields.description).toContain('This is practice');
    await expect(startDrill('boss', pick, 'c')).rejects.toMatchObject({ code: 'already_open' });
  });

  it('keeps the expected labels out of the open drill, so the page does not give the answer away', async () => {
    await startDrill('boss', pick, 'c');
    const v = await getDrills('owner');
    expect(v.open[0]).toMatchObject({ yours: true, state: 'open' });
    expect(v.open[0]!.result).toBeUndefined();
    expect(JSON.stringify(v.open)).not.toContain('expected');
    expect((await getDrills('boss')).open[0]!.yours).toBe(false);
  });

  it('takes one answer, from the person asked only', async () => {
    await startDrill('boss', pick, 'c');
    const id = st.rows[0].id;
    const products = scene.affected.map((a) => a.id);
    await expect(answerDrill('boss', { id, choice: 'reject', products })).rejects.toMatchObject({ code: 'not_owner' });
    await expect(answerDrill('owner', { id, choice: 'shrug', products })).rejects.toMatchObject({ code: 'no_choice' });
    expect(await answerDrill('owner', { id, choice: 'change_label', products })).toMatchObject({ full: true });
    await expect(answerDrill('owner', { id, choice: 'change_label', products })).rejects.toMatchObject({ code: 'closed' });
    expect(st.moved).toEqual(['LP-77 Done']);
    expect(st.audit.map(([k]) => k)).toEqual(['drill_started', 'drill_answered']);
    const v = await getDrills('boss');
    expect(v.stats).toEqual({ answered: 1, missed: 0, medianMinutes: 12, full: 1 });
  });

  it('counts a drill closed without an answer as missed, once', async () => {
    await startDrill('boss', pick, 'c');
    await missDrill('boss', st.rows[0].id);
    await expect(missDrill('boss', st.rows[0].id)).rejects.toMatchObject({ code: 'closed' });
    expect((await getDrills('boss')).stats).toMatchObject({ answered: 0, missed: 1, medianMinutes: null });
  });

  it('says plainly when nobody would be asked', async () => {
    st.asked = '';
    await expect(startDrill('boss', pick, 'c')).rejects.toMatchObject({ code: 'no_owner' });
    expect(st.calls).toHaveLength(0);
  });

  it('lists a label whose owner has left first, with who would be asked instead', async () => {
    const { ready } = await getDrills('boss');
    expect(ready).toHaveLength(DATA.labels.length);
    expect(ready[0]).toMatchObject({ ownerGone: true });
    expect(['line_backup', 'setup_admin']).toContain(ready[0]!.how);
    expect(ready.slice(1).every((r) => r.how === 'label_owner' && !r.ownerGone)).toBe(true);
  });
});
