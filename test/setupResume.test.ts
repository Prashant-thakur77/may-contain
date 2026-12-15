// Jira sometimes does the work and still answers with a gateway error. The setup then has to carry on from
// what exists, and remember it as its own, so that "Remove demo" leaves nothing behind.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Named = { id: string; name: string; description?: string };
const st = vi.hoisted(() => ({ n: 100, db: {} as Record<string, any[]>, posts: [] as string[], failAfter: new Set<string>(), failBefore: new Set<string>(), tries: [] as string[], saved: 0 }));
const reply = (status: number, body: unknown) => ({ ok: status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body) });

vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => void st.saved++, delete: async () => undefined } }));
vi.mock('@forge/api', () => {
  const requestJira = async (path: string, init: any) => {
    const p = path.split('?')[0]!;
    const body = init.body ? JSON.parse(init.body) : undefined;
    st.tries.push(`${init.method} ${p}`);
    if (st.failBefore.delete(`${init.method} ${p}`)) return reply(502, { message: 'Bad Gateway' });
    if (init.method === 'GET') {
      if (p.endsWith('/issuetype')) return reply(200, st.db.issuetype);
      if (p.includes('/statuses/search')) return reply(200, { values: st.db.status });
      if (p.endsWith('/workflow/search')) return reply(200, { values: st.db.workflow!.map((w) => ({ id: { name: w.name, entityId: w.id } })) });
      if (p.endsWith('/issuetypescheme')) return reply(200, { values: st.db.issuetypescheme });
      if (p.endsWith('/workflowscheme')) return reply(200, { values: st.db.workflowscheme, isLast: true });
      const hit = st.db.project!.find((x) => p.endsWith(`/project/${x.key}`));
      return hit ? reply(200, { ...hit, issueTypes: st.db.issuetype }) : reply(404, {});
    }
    st.posts.push(p);
    const kind = p.endsWith('/workflows/create') ? 'workflow' : p.split('/').pop()!;
    const add = (k: string, x: any) => (st.db[k]!.push({ id: String(++st.n), ...x }), st.db[k]!.at(-1));
    if (kind !== 'workflow' && st.db[kind]!.some((x) => x.name === body.name)) return reply(400, { errors: { name: 'already exists' } });
    let out: any;
    if (kind === 'workflow') {
      const statuses = body.statuses.map((s: any) => (s.id ? s : add('status', { name: s.name, description: s.description, statusCategory: s.statusCategory, scope: { type: 'GLOBAL' } })));
      out = { workflows: body.workflows.map((w: any) => add('workflow', { name: w.name })), statuses };
    } else out = { ...add(kind, body), ...(kind === 'issuetypescheme' ? { issueTypeSchemeId: String(st.n) } : {}) };
    return st.failAfter.delete(p) ? reply(502, { message: 'Bad Gateway' }) : reply(201, out);
  };
  return { default: { asApp: () => ({ requestJira }) }, route: () => '', assumeTrustedRoute: (p: string) => p, getAppContext: () => ({ appAri: 'a/app', environmentAri: 'e/env' }) };
});

const { ensureLabelPrintProject } = await import('../src/demo/jiraSetup');
const { resumed, jira } = await import('../src/jira/client');
const { emptyManifest } = await import('../src/demo/manifest');

const ids = (k: string) => st.db[k]!.map((x: Named) => x.id).sort();
const build = async (m = emptyManifest()) => {
  await resumed(() => ensureLabelPrintProject(m, 'me'), [1, 1, 1, 1, 1, 1, 1]);
  return m;
};
/** Everything that exists is on the manifest, once. */
const allOurs = (m: ReturnType<typeof emptyManifest>) => {
  expect(m.lp).toMatchObject({ projectId: ids('project')[0], created: true });
  expect([...m.workflowIds].sort()).toEqual(ids('workflow'));
  expect([...m.statusesCreated].sort()).toEqual(ids('status'));
  expect([...m.issueTypesCreated].sort()).toEqual(ids('issuetype'));
  expect([m.issueTypeSchemeId]).toEqual(ids('issuetypescheme'));
  expect([m.workflowSchemeId]).toEqual(ids('workflowscheme'));
};

beforeEach(() => {
  Object.assign(st, { n: 100, posts: [], tries: [], db: { project: [], issuetype: [], status: [], workflow: [], issuetypescheme: [], workflowscheme: [] } });
  st.failAfter.clear();
  st.failBefore.clear();
});

describe('setting up the Label print project while Jira is unsteady', () => {
  it('creates everything once when all is well', async () => {
    allOurs(await build());
    expect(st.db.workflow).toHaveLength(2);
  });

  it.each(['issuetype', 'workflows/create', 'issuetypescheme', 'workflowscheme', 'project'])('carries on when %s was made but answered 502', async (what) => {
    st.failAfter.add(`/rest/api/3/${what}`);
    const m = await build();
    expect(st.failAfter.size).toBe(0);
    allOurs(m);
    expect(st.db.workflow).toHaveLength(2);
    expect(st.db.issuetype).toHaveLength(2);
  });

  it('carries on when every one of them does, and a second click finds nothing left to do', async () => {
    for (const w of ['issuetype', 'workflows/create', 'issuetypescheme', 'workflowscheme', 'project']) st.failAfter.add(`/rest/api/3/${w}`);
    const m = await build();
    allOurs(m);
    st.posts = [];
    await build(m);
    expect(st.posts).toEqual([]);
  });

  it('a failed build can be started again later', async () => {
    const m = emptyManifest();
    st.failBefore.add('POST /rest/api/3/project');
    await expect(resumed(() => ensureLabelPrintProject(m, 'me'), [])).rejects.toThrow('502');
    allOurs(await build(m));
  });

  it('leaves the schemes of an earlier install alone and numbers its own', async () => {
    st.db.issuetypescheme!.push({ id: '7', name: 'May Contain label print' });
    const m = await build();
    expect(m.suffix).toBe(' 2');
    expect(m.issueTypeSchemeId).not.toBe('7');
    expect(st.db.workflow!.map((w) => w.name)).toEqual(['May Contain label print 2', 'May Contain label update 2']);
  });

  it('does not repeat a refused call', async () => {
    st.db.issuetypescheme!.push({ id: '7', name: 'x' });
    await expect(resumed(() => jira('POST', '/rest/api/3/issuetypescheme', { name: 'x' }), [1, 1])).rejects.toThrow('400');
    expect(st.tries).toHaveLength(1);
  });
});

describe('a single Jira call', () => {
  it('is sent again after a gateway error only when repeating it is harmless', async () => {
    vi.useFakeTimers();
    st.failBefore.add('GET /rest/api/3/issuetype').add('POST /rest/api/3/issuetype');
    const read = jira('GET', '/rest/api/3/issuetype');
    await vi.runAllTimersAsync();
    expect(await read).toEqual([]);
    await expect(jira('POST', '/rest/api/3/issuetype', { name: 'x' })).rejects.toThrow('502');
    expect(st.tries).toEqual(['GET /rest/api/3/issuetype', 'GET /rest/api/3/issuetype', 'POST /rest/api/3/issuetype']);
    vi.useRealTimers();
  });
});
