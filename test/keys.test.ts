import { describe, it, expect, vi, beforeEach } from 'vitest';

const projects: Record<string, string> = {};
const trashed = new Set<string>();
vi.mock('@forge/api', () => ({ getAppContext: () => ({ appAri: 'a/app', environmentAri: 'e/env' }) }));
vi.mock('../src/jira/client', async () => {
  class JiraError extends Error {
    constructor(public status: number, public path: string, public body: string) { super(`${status}`); }
  }
  return {
    JiraError,
    enc: encodeURIComponent,
    jira: vi.fn(),
    jiraStatus: vi.fn(async (_m: string, path: string) => {
      if (path.includes('projectvalidate')) {
        const k = path.split('key=')[1];
        return { status: 200, body: { errors: trashed.has(k) || k in projects ? { projectKey: 'in use' } : {} } };
      }
      const key = path.split('/').pop()!;
      return key in projects ? { status: 200, body: { description: projects[key] } } : { status: 404, body: null };
    }),
  };
});

import { chooseKeys, supKey, lpKey } from '../src/demo/jiraSetup';
import { emptyManifest } from '../src/demo/manifest';

describe('demo project keys', () => {
  beforeEach(() => { for (const k of Object.keys(projects)) delete projects[k]; trashed.clear(); });

  it('treats a key held by a project in the trash as taken', async () => {
    trashed.add('SUP');
    const m = emptyManifest();
    await chooseKeys(m);
    expect([supKey(m), lpKey(m)]).toEqual(['HBSUP', 'HBLP']);
  });

  it('uses SUP and LP on an empty site', async () => {
    const m = emptyManifest();
    await chooseKeys(m);
    expect([supKey(m), lpKey(m)]).toEqual(['SUP', 'LP']);
  });

  it('moves to the next pair when a project it did not make has the key', async () => {
    projects.LP = 'Our real label project';
    const m = emptyManifest();
    await chooseKeys(m);
    expect([supKey(m), lpKey(m)]).toEqual(['HBSUP', 'HBLP']);
  });

  it('keeps a pair whose projects the app made for the demo', async () => {
    projects.SUP = 'Supplier change notices for Hartwell Bakehouse (May Contain demo).';
    const m = emptyManifest();
    await chooseKeys(m);
    expect(supKey(m)).toBe('SUP');
  });

  it('says what to do when every pair is taken', async () => {
    for (const k of ['SUP', 'HBLP', 'MCSUP', 'MCLP2']) projects[k] = 'someone else';
    await expect(chooseKeys(emptyManifest())).rejects.toThrow(/Rename or remove two of them/);
  });
});
