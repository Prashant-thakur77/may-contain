// What keeps the print gate true: the property the validator reads is compared with the hold table, jobs nobody
// checked are picked up, a worker that died is reported, and memory is never shared between sites.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ site: 'site-a', holds: [] as any[], jobs: [] as string[], products: 1, issues: [] as any[], pushed: [] as any[], synced: [] as string[], audits: [] as any[], stuck: [] as any[], updates: [] as any[], comments: [] as any[], notified: [] as any[] }));
vi.mock('@forge/api', () => ({ default: {}, getAppContext: () => (st.site ? { installationAri: st.site } : {}) }));
vi.mock('../src/db/repo', () => ({
  openHolds: async () => st.holds,
  allProducts: async () => Array.from({ length: st.products }),
  printJob: async (k: string) => (st.jobs.includes(k) ? { issue_key: k } : null),
  insertAudit: async (kind: string, _a: string, payload: any) => void st.audits.push({ kind, payload }),
  stuckChanges: async () => st.stuck,
  updateChange: async (id: string, f: any) => void st.updates.push({ id, ...f }),
  addEvent: async () => undefined,
}));
vi.mock('../src/db/sql', () => ({ migrate: async () => [], fromSqlDate: (s: string) => s }));
vi.mock('../src/settings', () => ({ getSettings: async () => ({ defaultBackup: 'backup-1' }) }));
vi.mock('../src/demo/manifest', () => ({ loadManifest: async () => ({ lp: { projectId: '10', printJobTypeId: '77' } }) }));
vi.mock('../src/realtime', () => ({ publish: async () => undefined, HOLDS_CHANNEL: 'x' }));
vi.mock('../src/graph/teamwork', () => ({ graphTeammates: async () => [] }));
vi.mock('../src/assets/client', () => ({}));
vi.mock('../src/pipeline/process', () => ({ changeQueue: () => ({ push: async (m: any) => void st.pushed.push(m.body.printJobKey) }), cloudId: async () => '' }));
vi.mock('../src/jira/client', () => ({ jira: async () => ({ issues: st.issues }), enc: encodeURIComponent }));
vi.mock('../src/jira/holds', () => ({
  syncHoldProperty: async (k: string) => (st.synced.push(k), { open: st.holds.filter((h) => h.issue_key === k).length }),
  comment: async (k: string, t: string) => void st.comments.push([k, t]),
  notify: async (_k: string, ids: string[]) => void st.notified.push(ids),
  person: async () => ({}),
  assign: async () => undefined,
}));
vi.mock('../src/answers', () => ({ completeLabelUpdate: async () => undefined }));
vi.mock('../src/printJobs', () => ({ onIssueDeleted: async () => undefined }));
vi.mock('../src/registers/labelCheck', () => ({ completeLabelFix: async () => undefined }));
vi.mock('../src/demo/jiraSetup', () => ({ supKey: () => 'SUP', lpKey: () => 'LP' }));

const { checkGate, flagStuckChanges } = await import('../src/jobs');
const { finished } = await import('../src/triggers');
const { perSite } = await import('../src/env');
const issue = (key: string, prop?: any, status = 'Ready', cat = 'new') => ({ key, fields: { status: { name: status, statusCategory: { key: cat } } }, properties: prop ? { 'maycontain.hold': prop } : {} });

beforeEach(() => Object.assign(st, { site: 'site-a', holds: [], jobs: ['LP-1', 'LP-2'], products: 1, issues: [], pushed: [], synced: [], audits: [], stuck: [], updates: [], comments: [], notified: [] }));

describe('the gate check', () => {
  it('puts back a property somebody changed, and records it', async () => {
    st.holds = [{ issue_key: 'LP-1' }];
    st.issues = [issue('LP-1', { open: 0 }), issue('LP-2', { open: 0 })];
    expect((await checkGate()).restored).toEqual(['LP-1']);
    expect(st.synced).toEqual(['LP-1']);
    expect(st.audits).toEqual([{ kind: 'gate_restored', payload: { issueKey: 'LP-1', was: 0, now: 1 } }]);
  });
  it('picks up a job that was never checked, and leaves a job waiting for its product alone', async () => {
    st.issues = [issue('LP-8'), issue('LP-9', { open: 1, unlinked: true }), issue('LP-3', undefined, 'Sent to print')];
    expect((await checkGate()).adopted).toEqual(['LP-8']);
    expect(st.pushed).toEqual(['LP-8']);
    expect(st.synced).toEqual([]);
  });
  it('asks about jobs made before any product was loaded once there is one', async () => {
    st.issues = [issue('LP-8', { open: 0, unlinked: true })];
    st.products = 0;
    expect((await checkGate()).adopted).toEqual([]);
    st.products = 3;
    expect((await checkGate()).adopted).toEqual(['LP-8']);
  });
  it('the validator blocks a job with no property, lets 0 through and shows the question otherwise', () => {
    const yml = readFileSync('manifest.yml', 'utf8');
    const expr = yml.match(/expression: "(issue\.properties.*)"/)![1]!;
    const run = (prop: any) => new Function('issue', `return ${expr}`)({ properties: prop === undefined ? {} : { 'maycontain.hold': prop } });
    expect(run(undefined)).toMatch(/has not checked this print job yet/);
    expect(run({ open: 0 })).toBe(true);
    expect(run({ open: 2, message: 'Ask Ann' })).toBe('Ask Ann');
  });
});

describe('a worker that died', () => {
  it('its change becomes an error, on the request and to the backup owner', async () => {
    st.stuck = [{ id: 'chg-1', request_key: 'SUP-1' }];
    expect(await flagStuckChanges()).toEqual(['chg-1']);
    expect(st.updates).toEqual([{ id: 'chg-1', status: 'error' }]);
    expect(st.comments[0][1]).toMatch(/stopped before it finished/);
    expect(st.notified).toEqual([['backup-1']]);
  });
});

describe('a Label update that ends', () => {
  const s = (name: string, key: string) => ({ name, statusCategory: { key } });
  it('counts as made only for Done, or another Done-category status that is not giving up', () => {
    expect(finished(s('Done', 'done'), 'Done')).toBe(true);
    expect(finished(s('Artwork approved', 'done'), 'Artwork approved')).toBe(true);
    expect(finished(s('Abandoned', 'done'), 'Abandoned')).toBe(false);
    expect(finished(s("Won't do", 'done'), "Won't do")).toBe(false);
    expect(finished(s('In progress', 'indeterminate'), 'In progress')).toBe(false);
  });
});

describe('memory between sites', () => {
  it('a value kept for one site is not there for the next, and without a site nothing is kept', () => {
    const c = perSite<string>();
    c.set('Acme');
    st.site = 'site-b';
    expect(c.get()).toBeUndefined();
    st.site = 'site-a';
    expect(c.get()).toBe('Acme');
    st.site = '';
    c.set('nobody');
    expect(c.get()).toBeUndefined();
  });
  it('no source file keeps changeable state in a plain module variable', async () => {
    const { execSync } = await import('node:child_process');
    const found = execSync("grep -rnE '^(export )?let ' src --include=*.ts || true").toString().trim();
    expect(found).toBe('');
  });
});
