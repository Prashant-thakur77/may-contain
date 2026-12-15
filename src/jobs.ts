// Scheduled work. No user context; may run twice, so every step is idempotent.
import { analyze } from '@may-contain/rules';
import * as repo from './db/repo';
import { migrate } from './db/sql';
import { fromSqlDate } from './db/sql';
import { getSettings } from './settings';
import { syncHoldProperty, notify, comment, person, assign } from './jira/holds';
import { graphTeammates } from './graph/teamwork';
import { publish, HOLDS_CHANNEL } from './realtime';
import { loadManifest } from './demo/manifest';
import * as assets from './assets/client';
import { jira } from './jira/client';
import { changeQueue } from './pipeline/process';
import { storedStatus, unprinted } from './shared/jobStatus';
import { isFilmProduct } from './shared/catalog';

/** Every 5 minutes: unanswered questions past the escalation time go to the backup as well. */
export async function escalateHolds(now = Date.now()): Promise<string[]> {
  const s = await getSettings();
  const escalated: string[] = [];
  for (const h of await repo.openHolds()) {
    if (h.state !== 'open' || h.escalated_at) continue;
    if (now - Date.parse(fromSqlDate(h.opened_at)) < s.escalationMinutes * 60000) continue;
    const p = await repo.product(h.product_id);
    let backup = (p && s.backupOwners[p.line]) || s.defaultBackup;
    if (!backup || backup === h.owner_account) {
      // Teamwork Graph: a teammate of the owner
      const mates = h.owner_account ? [...(await graphTeammates(h.owner_account, h.owner_account))].filter((x) => x !== h.owner_account) : [];
      backup = mates[0] ?? backup;
    }
    if (!backup) continue;
    await repo.updateHold(h.id, { backup_account: backup, escalated: true, state: 'escalated' });
    await syncHoldProperty(h.issue_key);
    const [o, b] = [await person(h.owner_account), await person(backup)];
    await comment(h.issue_key, `May Contain escalated this question to ${b.displayName}: ${o.displayName} has not answered in ${s.escalationMinutes} minutes.`);
    if (!isFilmProduct(h.product_id)) await notify(h.issue_key, [backup, h.owner_account], `Escalated allergen question on ${h.issue_key}`, `${o.displayName} has not answered the allergen question on ${h.issue_key} (${p?.name}). ${b.displayName} can now answer it in the May Contain panel.`);
    if (backup !== h.owner_account) await assign(h.issue_key, backup);
    escalated.push(h.id);
  }
  if (escalated.length) await publish(HOLDS_CHANNEL, 'hold-escalated', escalated);
  return escalated;
}

/**
 * A change whose worker died stays "running" with nobody told. After this many minutes (the worker's own limit is
 * 15) it is marked as an error, on the request and to the site's backup owner.
 */
export const STUCK_MINUTES = 25;
export async function flagStuckChanges(now = Date.now()): Promise<string[]> {
  const stuck = await repo.stuckChanges(STUCK_MINUTES, now);
  if (!stuck.length) return [];
  const s = await getSettings();
  const m = await loadManifest().catch(() => null);
  for (const c of stuck) {
    const why = `The check of ${c.request_key} stopped before it finished. Nothing from it can be relied on yet: open the Supplier change panel and retry.`;
    await repo.updateChange(c.id, { status: 'error' });
    await repo.addEvent(c.id, c.request_key, 'error', { summary: why });
    await comment(c.request_key, `May Contain: ${why}`).catch(() => undefined);
    await notify(c.request_key, [s.defaultBackup || m?.ownerAccountId || ''], `Supplier change ${c.request_key} was not checked`, why).catch(() => undefined);
  }
  await publish(HOLDS_CHANNEL, 'change', stuck.map((c) => c.id));
  return stuck.map((c) => c.id);
}

/**
 * The validator reads one issue property, and anyone who may edit the work item could change it. Compare it with the
 * hold table on every job that can still go to print, put it back when it differs, and pick up any job whose
 * "created" event never arrived.
 */
export async function checkGate(): Promise<{ restored: string[]; adopted: string[] }> {
  const out = { restored: [] as string[], adopted: [] as string[] };
  const m = await loadManifest();
  if (!m?.lp) return out;
  const count = new Map<string, number>();
  for (const h of await repo.openHolds()) count.set(h.issue_key, (count.get(h.issue_key) ?? 0) + 1);
  const loaded = (await repo.allProducts()).length > 0;
  let nextPageToken: string | undefined;
  for (let page = 0; page < 10; page++) {
    const r = await jira<any>('POST', '/rest/api/3/search/jql', { jql: `project = ${Number(m.lp.projectId)} AND issuetype = ${Number(m.lp.printJobTypeId)} AND statusCategory != Done ORDER BY created DESC`, fields: ['status'], properties: ['maycontain.hold'], maxResults: 100, ...(nextPageToken ? { nextPageToken } : {}) });
    for (const i of r?.issues ?? []) {
      const key = String(i.key);
      if (!unprinted(storedStatus(i.fields?.status))) continue;
      const prop = i.properties?.['maycontain.hold'];
      if (!prop || (prop.unlinked && !prop.open && loaded)) {
        await changeQueue().push({ body: { printJobKey: key } });
        out.adopted.push(key);
      } else if (!(await repo.printJob(key))) {
        if (!prop.unlinked || !prop.open) await changeQueue().push({ body: { printJobKey: key } });
      } else if (Number(prop.open) !== (count.get(key) ?? 0)) {
        const { open } = await syncHoldProperty(key);
        if (Number(prop.open) === open) continue; // it was being written while we looked
        await repo.insertAudit('gate_restored', 'trigger', { issueKey: key, was: prop.open ?? null, now: open });
        out.restored.push(key);
      }
    }
    nextPageToken = r?.nextPageToken;
    if (!nextPageToken) break;
  }
  return out;
}

/** Hourly: apply migrations (minor releases), then refresh the SQL copy from Assets when the demo uses it. */
export async function syncFromAssets(): Promise<{ checked: number; updated: number }> {
  await migrate();
  const m = await loadManifest();
  if (!m?.assets) return { checked: 0, updated: 0 };
  const objs = await assets.aql(m.assets.workspaceId, `objectSchemaId = ${m.assets.schemaId} AND objectType = Ingredient`, 200);
  let updated = 0;
  const all = await repo.allIngredients();
  for (const o of objs) {
    const attr = (name: string) => o.attributes?.find((a: any) => a.objectTypeAttribute?.name === name)?.objectAttributeValues?.[0]?.value;
    const code = attr('Supplier item code');
    const statement = attr('Ingredient statement');
    const ing = all.find((i) => i.item_code === code);
    if (ing && statement && statement !== ing.statement) {
      const a = analyze(statement);
      await repo.upsertIngredient({ ...ing, statement, allergens_json: JSON.stringify(a.allergens), unknowns_json: JSON.stringify(a.unknowns.map((u) => u.term)) } as any);
      updated++;
    }
  }
  return { checked: objs.length, updated };
}
