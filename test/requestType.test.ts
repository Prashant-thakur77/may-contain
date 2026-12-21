// A new site can refuse a new request type. Notes are then filed under the one every service project has,
// and a site whose build skipped the step is repaired the first time a note is sent.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ refuse: false, calls: [] as string[] }));

vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async () => undefined,
    set: async () => undefined,
    delete: async () => undefined,
  },
}));
vi.mock('@forge/api', () => ({
  getAppContext: () => ({ appAri: 'a/app', environmentAri: 'e/env' }),
}));
vi.mock('../src/jira/client', () => ({
  enc: encodeURIComponent,
  jiraStatus: async () => ({ status: 200 }),
  JiraError: class extends Error {},
  jiraOrUser: (...a: [string, string]) => call(...a),
  jira: (...a: [string, string]) => call(...a),
}));
const call = vi.hoisted(
  () =>
    async (method: string, path: string): Promise<any> => {
      st.calls.push(`${method} ${path.split('?')[0]}`);
      if (method === 'GET')
        return {
          values: [
            { id: '7', name: 'Emailed request', issueTypeId: '10011' },
            { id: '8', name: 'Get IT help', issueTypeId: '10011' },
          ],
        };
      if (st.refuse) throw new Error('Jira 403 on requesttype');
      return { id: '42', issueTypeId: '10011' };
    },
);

const { ensureRequestType, readyRequestType } =
  await import('../src/demo/jiraSetup');
const { emptyManifest } = await import('../src/demo/manifest');

const withDesk = () => ({
  ...emptyManifest(),
  sup: { projectId: '1', serviceDeskId: '2', created: true },
});

beforeEach(() => Object.assign(st, { refuse: false, calls: [] }));

describe('request type for supplier notes', () => {
  it('creates "Supplier change" and owns it when Jira allows', async () => {
    const m = withDesk();
    await ensureRequestType(m);
    expect(m.sup).toMatchObject({
      requestTypeId: '42',
      requestTypeCreated: true,
    });
    expect(m.sup.requestTypeFallback).toBeUndefined();
  });

  it('files under "Emailed request" when Jira refuses, and never claims it', async () => {
    st.refuse = true;
    const m = withDesk();
    await ensureRequestType(m);
    expect(m.sup).toMatchObject({
      requestTypeId: '7',
      requestTypeFallback: 'Emailed request',
    });
    expect(m.sup.requestTypeCreated).toBeFalsy(); // so 'Remove demo' never deletes it
  });

  it('repairs a build that skipped the step, the first time a note is sent', async () => {
    st.refuse = true;
    const m = withDesk();
    expect(await readyRequestType(m)).toBe(true);
    expect(m.sup.requestTypeId).toBe('7');
    st.calls = [];
    expect(await readyRequestType(m)).toBe(true);
    expect(st.calls).toEqual([]); // already known: no second lookup
  });

  it('has nothing to repair without a service project', async () => {
    expect(await readyRequestType(emptyManifest())).toBe(false);
    expect(await readyRequestType(null)).toBe(false);
  });
});
