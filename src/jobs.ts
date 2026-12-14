// Scheduled work. No user context; may run twice, so every step is idempotent.
import * as repo from './db/repo';
import { migrate } from './db/sql';
import { fromSqlDate } from './db/sql';
import { getSettings } from './settings';
import { syncHoldProperty, notify, comment, person, assign } from './jira/holds';
import { graphTeammates } from './graph/teamwork';
import { publish, HOLDS_CHANNEL } from './realtime';
import { loadManifest } from './demo/manifest';
import * as assets from './assets/client';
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
      await repo.upsertIngredient({ ...ing, statement, allergens_json: '[]', unknowns_json: '[]' } as any);
      updated++;
    }
  }
  return { checked: objs.length, updated };
}
