// "Add the film data": a busier demo for screenshots and the video (the plan's seed:film). 28 more
// products, 12 more print jobs, and five supplier notes sent through the normal pipeline, which hold nine
// jobs. The holds are then dated from 2 minutes to 3 days ago so the hold page looks lived in. Film
// products never send May Contain notifications (see isFilmProduct). Remove demo deletes all of it.
import { FILM_INGREDIENTS, FILM_PRODUCTS, FILM_NOTES, FILM_HOLD_AGES_MIN, filmPrinted } from '../shared/filmCatalog';
import type { FilmState } from '../shared/types';
import * as repo from '../db/repo';
import { exec, toSqlDate } from '../db/sql';
import { jira } from '../jira/client';
import { syncHoldProperty } from '../jira/holds';
import { sendSupplierChange } from '../answers';
import { publish, HOLDS_CHANNEL } from '../realtime';
import { loadManifest, saveFilmState } from './manifest';
import { createPrintJob, rulesJsonFor } from './build';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The person who clicked first, then (only if asked) up to three other people on the site. */
async function filmOwners(accountId: string, includeOthers: boolean): Promise<string[]> {
  if (!includeOthers) return [accountId];
  const users: any[] = await jira('GET', '/rest/api/3/users/search?maxResults=100').catch(() => []);
  const others = users.filter((u) => u.accountType === 'atlassian' && u.active && u.accountId !== accountId).map((u) => String(u.accountId));
  return [accountId, ...others.slice(0, 3)];
}

export async function buildFilm(accountId: string, includeOthers = false, waitMs = 8 * 60_000): Promise<FilmState> {
  const state: FilmState = { status: 'building', detail: 'Adding products' };
  const save = async (patch: Partial<FilmState>) => {
    Object.assign(state, patch);
    await saveFilmState(state);
  };
  try {
    await save({});
    const m = await loadManifest();
    if (!m?.lp || !m.sqlSeeded) throw new Error('Build the demo first.');
    const owners = await filmOwners(accountId, includeOthers);

    for (const i of FILM_INGREDIENTS) {
      const r = rulesJsonFor(i.label);
      await repo.upsertIngredient({ id: i.id, supplier_id: i.supplierId, name: i.name, item_code: i.itemCode, label_text: i.label, statement: i.statement, allergens_json: r.allergens, unknowns_json: r.unknowns });
    }
    let jobIndex = 0;
    for (const pr of FILM_PRODUCTS) {
      const recipeId = `rcp-${pr.id.slice(4)}`;
      await repo.upsertRecipe({ id: recipeId, name: `${pr.name} recipe`, version: pr.labelVersion });
      await repo.replaceRecipeLines(recipeId, pr.recipe.map((ing, ord) => ({ ingredient_id: ing, pct: Math.round((100 / pr.recipe.length) * 1000) / 1000, ord })));
      await repo.upsertProduct({ id: pr.id, name: pr.name, gtin: pr.gtin, line: pr.line, recipe_id: recipeId, markets: 'US' });
      const owner = pr.printJob ? owners[jobIndex++ % owners.length] : null;
      await repo.upsertLabel({ id: `lbl-${pr.id.slice(4)}-v${pr.labelVersion}`, product_id: pr.id, version: pr.labelVersion, ingredients_text: filmPrinted(pr.recipe), contains_line: pr.contains, pal_line: '', owner_account: owner, status: 'current', issue_key: null });
    }
    await save({ detail: 'Creating print jobs', products: (await repo.allProducts()).length, owners: owners.length });

    const existing = new Set((await repo.allPrintJobs()).map((j) => j.product_id));
    for (const pr of FILM_PRODUCTS.filter((x) => x.printJob && !existing.has(x.id))) await createPrintJob(m, pr, filmPrinted(pr.recipe));

    await save({ detail: 'Sending five supplier notes' });
    for (const n of FILM_NOTES) await sendSupplierChange(accountId, { text: n.text });

    // The notes go through the normal queue; wait for their holds, then date them.
    const expected = FILM_HOLD_AGES_MIN.length;
    const filmHolds = async () => (await repo.openHolds()).filter((h) => h.product_id.startsWith('prd-f-'));
    const until = Date.now() + waitMs;
    let holds = await filmHolds();
    while (holds.length < expected && Date.now() < until) {
      await save({ detail: `Waiting for holds (${holds.length} of ${expected})`, holds: holds.length });
      await sleep(10_000);
      holds = await filmHolds();
    }
    holds.sort((a, b) => a.product_id.localeCompare(b.product_id));
    const now = Date.now();
    for (const [i, h] of holds.entries()) {
      const mins = FILM_HOLD_AGES_MIN[i % FILM_HOLD_AGES_MIN.length];
      await exec('UPDATE hold SET opened_at = ? WHERE id = ?', [toSqlDate(new Date(now - mins * 60_000)), h.id]);
    }
    for (const key of new Set(holds.map((h) => h.issue_key))) await syncHoldProperty(key);
    await publish(HOLDS_CHANNEL, 'hold-opened', holds.map((h) => h.id));
    await save({ status: 'ready', holds: holds.length, detail: holds.length < expected ? `${holds.length} of ${expected} holds arrived in time; the rest will appear when their notes finish.` : `${holds.length} holds across ${owners.length} ${owners.length === 1 ? 'owner' : 'owners'}` });
  } catch (e: any) {
    await save({ status: 'error', error: String(e?.message ?? e).slice(0, 300), detail: 'Stopped' });
  }
  return state;
}
