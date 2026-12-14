// Admin self-test: each platform dependency, with a plain verdict.
import api from '@forge/api';
import { list } from '@forge/llm';
import { query } from '../db/sql';
import { workspaceId } from '../assets/client';
import { loadManifest } from '../demo/manifest';
import { validatorAttached } from '../demo/jiraSetup';
import type { SelfTest } from '../shared/types';

type Check = SelfTest['checks'][number];

async function run(id: string, label: string, fn: () => Promise<Omit<Check, 'id' | 'label'>>): Promise<Check> {
  try {
    return { id, label, ...(await fn()) };
  } catch (e: any) {
    return { id, label, state: 'fail', detail: String(e?.message ?? e).slice(0, 200) };
  }
}

export async function selfTests(accountId: string): Promise<SelfTest> {
  const m = await loadManifest();
  const checks = await Promise.all([
    run('sql', 'Forge SQL', async () => {
      const rows = await query<{ n: number }>('SELECT COUNT(*) AS n FROM product');
      return { state: 'ok', detail: `Tables ready, ${rows[0]?.n ?? 0} products` };
    }),
    run('assets', 'Jira Assets', async () => {
      const wid = await workspaceId();
      if (!wid) return { state: 'warn', detail: 'No Assets on this site: master data lives in app storage (all features still work)' };
      return { state: 'ok', detail: m?.assets ? `Schema ${m.assets.schemaId} in workspace ${wid.slice(0, 8)}…` : 'Workspace found; the demo will create a schema' };
    }),
    run('graph', 'Teamwork Graph', async () => {
      const res = await api.asUser().requestTeamworkGraph('query maycontain_selftest { echo(myString: "ok") }', {}, 'maycontain_selftest');
      const body = await res.json();
      if (body?.data?.echo === 'ok') return { state: 'ok', detail: 'Reachable; owner picking uses comment authors and activity' };
      return { state: 'warn', detail: 'Scopes missing or switched off: owner picking falls back to issue history' };
    }),
    run('validator', 'Send to print guard', async () => {
      if (!m?.workflows) return { state: 'warn', detail: 'Build the demo to attach it' };
      return (await validatorAttached(m.workflows.print)) ? { state: 'ok', detail: 'Enforced on "Send to print"' } : { state: 'warn', detail: 'Holds are advisory on this project: the validator is not attached' };
    }),
    run('llm', 'Forge LLM (note reading)', async () => {
      const models = await list();
      const ids = ((models as any)?.models ?? (models as any)?.data ?? []).map((x: any) => x.model ?? x.id ?? x.name);
      return { state: 'ok', detail: ids.length ? `Models: ${ids.slice(0, 3).join(', ')}` : 'Available' };
    }),
  ]);
  void accountId;
  return { checks };
}
