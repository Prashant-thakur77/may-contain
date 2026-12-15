// Remove demo deletes the demo projects, and every print job in them. On a demo site that also holds
// imported data it is refused, so nothing imported is lost; "Keep the projects, remove the demo data" is the way.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { importedPrintJobs, removeDemoRefusal } from '../src/shared/importCsv';

const st = vi.hoisted(() => ({ imported: { rows: 0, printJobs: [] as string[] }, calls: [] as string[], states: [] as any[] }));

vi.mock('../src/db/repo', () => ({
  importedData: async () => st.imported,
  clearDemoRows: async (scope: string) => void st.calls.push(`clear:${scope}`),
}));
vi.mock('../src/db/sql', () => ({ migrate: async () => [] }));
vi.mock('../src/jira/client', () => ({
  jira: async () => ({}),
  jiraStatus: async (method: string, path: string) => (st.calls.push(`${method} ${path}`), { status: 404 }),
  enc: encodeURIComponent,
}));
vi.mock('../src/jira/holds', () => ({ adf: () => ({}), syncHoldProperty: async () => undefined, transitionTo: async () => true }));
vi.mock('../src/jira/fields', () => ({ addFieldsToProjectScreens: async () => undefined, removeFieldsFromScreens: async () => ({ status: 200 }) }));
vi.mock('../src/assets/client', () => ({}));
vi.mock('../src/demo/manifest', () => ({
  emptyManifest: () => ({}),
  loadManifest: async () => ({ mode: 'demo', issues: ['LP-1', 'LP-2'], requests: [], lp: { created: true, projectId: '10', key: 'LP' }, sup: { created: true, projectId: '11', key: 'SUP' }, workflowIds: [], statusesCreated: [], issueTypesCreated: [] }),
  saveManifest: async () => undefined,
  clearManifest: async () => void st.calls.push('clearManifest'),
  saveDemoState: async (s: any) => void st.states.push(s),
  loadDemoState: async () => ({ status: 'ready', steps: [], links: [] }),
  clearFilmState: async () => undefined,
}));
vi.mock('../src/demo/jiraSetup', () => ({ supKey: () => 'SUP', lpKey: () => 'LP', OWN_MARK: '', validatorAttached: async () => true, chooseKeys: async () => ({}) }));
vi.mock('../src/settings', () => ({ getSettings: async () => ({ backupOwners: {}, defaultBackup: '' }), saveSettings: async () => undefined }));
vi.mock('../src/realtime', () => ({ publish: async () => undefined, DEMO_CHANNEL: 'mc-demo' }));
vi.mock('../src/pipeline/process', () => ({ siteUrl: async () => 'https://site.example' }));

const { removeDemo } = await import('../src/demo/build');

beforeEach(() => {
  st.imported = { rows: 0, printJobs: [] };
  st.calls = [];
  st.states = [];
});

describe('which print jobs the demo did not create', () => {
  it('counts imported products or labels, and issues the demo never recorded', () => {
    const jobs = [
      { issue_key: 'LP-1', product_id: 'prd-harvest', label_version_id: 'lbl-harvest-v3' },
      { issue_key: 'LP-7', product_id: 'prd-imp-123', label_version_id: 'lbl-imp-123-v1' },
      { issue_key: 'LP-8', product_id: 'prd-harvest', label_version_id: 'lbl-harvest-v3' },
      { issue_key: 'LP-2', product_id: 'prd-honeyoat', label_version_id: 'lbl-imp-9-v2' },
    ];
    expect(importedPrintJobs(jobs, ['LP-1', 'LP-2'])).toEqual(['LP-7', 'LP-8', 'LP-2']);
  });

  it('the refusal names what was found and points to Keep the projects', () => {
    expect(removeDemoRefusal({ rows: 0, printJobs: 0 })).toBeNull();
    const msg = removeDemoRefusal({ rows: 5, printJobs: 1 })!;
    expect(msg).toMatch(/5 imported rows and 1 print job the demo did not create/);
    expect(msg).toMatch(/Keep the projects, remove the demo data/);
  });
});

describe('removeDemo', () => {
  it('refuses, and deletes nothing, when imported rows exist', async () => {
    st.imported = { rows: 3, printJobs: [] };
    const out = await removeDemo();
    expect(out.error).toMatch(/Keep the projects, remove the demo data/);
    expect(out.status).toBe('ready');
    expect(st.calls).toEqual([]);
  });

  it('refuses when a print job the demo did not create is in the projects', async () => {
    st.imported = { rows: 0, printJobs: ['LP-9'] };
    const out = await removeDemo();
    expect(out.error).toMatch(/1 print job the demo did not create/);
    expect(st.calls.some((c) => c.startsWith('DELETE'))).toBe(false);
  });

  it('with nothing imported, removes the demo as before', async () => {
    const out = await removeDemo();
    expect(st.calls).toContain('DELETE /rest/api/3/project/LP?enableUndo=false');
    expect(st.calls).toContain('clear:all');
    expect(st.calls).toContain('clearManifest');
    expect(out.status).toBe('none');
  });
});
