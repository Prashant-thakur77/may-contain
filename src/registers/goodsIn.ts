// Goods-in check on the server: compare a delivered bag with the statement on file, keep a record of each
// check, and open the supplier change the supplier did not send. Holds come from the normal pipeline.
import * as repo from '../db/repo';
import { fromSqlDate, migrate } from '../db/sql';
import { loadSiteData } from './data';
import { requireCoordinator } from './labelCheck';
import { openRequest, UserError } from '../answers';
import { intake, idemKeyFor, siteUrl } from '../pipeline/process';
import { comment, person } from '../jira/holds';
import { canBrowseProject } from '../jira/access';
import { analyzeOptions } from '../shared/registers';
import { bagClaim, checkBag, codesIn, GOODS_IN_READER, type BagCheck } from '../shared/goodsIn';
import type { GoodsInView } from '../shared/registerTypes';

const RECENT = 12;
const clip = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export async function getGoodsIn(accountId: string): Promise<GoodsInView> {
  await requireCoordinator(accountId, 'see goods-in checks');
  const data = await loadSiteData();
  const rows = await repo.recentGoodsIn();
  const site = await siteUrl();
  const byId = new Map(data.ingredients.map((i) => [i.id, i]));
  const recent: GoodsInView['recent'] = [];
  for (const r of rows.filter((x) => byId.has(x.ingredient_id)).slice(0, RECENT)) {
    const key = r.request_key;
    const visible = key && (await canBrowseProject(accountId, key.split('-')[0] ?? ''));
    recent.push({
      id: r.id,
      at: fromSqlDate(r.created_at),
      ingredient: byId.get(r.ingredient_id)!.name,
      itemCode: r.item_code,
      lot: r.lot ?? '',
      verdict: r.verdict,
      by: (await person(r.account).catch(() => ({ displayName: '' }))).displayName,
      ...(visible ? { request: { key, url: `${site}/browse/${key}`, status: (await repo.changeByRequest(key))?.status } } : {}),
    });
  }
  return {
    ingredients: data.ingredients
      .map((i) => {
        const last = rows.find((r) => r.ingredient_id === i.id && r.verdict !== 'unread');
        return { id: i.id, name: i.name, itemCode: i.itemCode, supplier: i.supplierName, onFile: i.labelText, products: data.products.filter((p) => p.recipe.includes(i.id)).length, ...(last ? { last: { at: fromSqlDate(last.created_at), verdict: last.verdict, lot: last.lot ?? '' } } : {}) };
      })
      .sort((a, b) => a.supplier.localeCompare(b.supplier) || a.itemCode.localeCompare(b.itemCode)),
    recent,
  };
}

/** Compare one bag and record the check. Without an ingredient, the item code printed on the bag picks it. */
export async function checkDeliveredBag(accountId: string, p: { ingredientId?: unknown; text?: unknown; printedName?: unknown; lot?: unknown }): Promise<{ id: string; check: BagCheck } | { pick: string[] }> {
  await requireCoordinator(accountId, 'check a delivered bag');
  const text = String(p.text ?? '').trim();
  if (text.length < 3) throw new UserError('empty', 'Photograph the label on the bag, or type its ingredient list, first.');
  if (text.length > 10000) throw new UserError('too_long', 'That text is over 10,000 characters; keep the ingredient label only.');
  const data = await loadSiteData();
  let id = String(p.ingredientId ?? '');
  if (!id) {
    const hits = codesIn(text, data.ingredients);
    if (hits.length !== 1) return { pick: hits.map((h) => h.id) };
    id = hits[0]!.id;
  }
  const printedName = clip(p.printedName, 200);
  const lot = clip(p.lot, 60);
  const check = checkBag(data, id, text, printedName);
  if (!check) throw new UserError('not_found', 'That ingredient is not in May Contain.');
  const row = await repo.insertGoodsIn({ ingredient_id: id, item_code: check.ingredient.itemCode, lot: lot || null, verdict: check.verdict, label_text: text, printed_name: printedName || null, result_json: JSON.stringify(check), account: accountId });
  await repo.insertAudit('goods_in', accountId, { checkId: row, ingredient: `${check.ingredient.itemCode} ${check.ingredient.name}`, lot, verdict: check.verdict, headline: check.headline });
  return { id: row, check };
}

/** Open the supplier change from a recorded check. The same bag text goes to the request it already has. */
export async function openFromBag(accountId: string, checkId: unknown): Promise<{ requestKey: string; url: string; changeId: string; duplicate: boolean }> {
  await requireCoordinator(accountId, 'open a supplier change');
  await migrate();
  const row = await repo.goodsInById(String(checkId ?? ''));
  if (!row) throw new UserError('not_found', 'That goods-in check is not on file. Check the bag again.');
  const data = await loadSiteData();
  const ing = data.ingredients.find((i) => i.id === row.ingredient_id);
  const now = ing && checkBag(data, ing.id, row.label_text, row.printed_name ?? '');
  if (!ing || !now) throw new UserError('not_found', 'That ingredient is no longer in May Contain.');
  if (!now.canOpen) throw new UserError('nothing_new', 'The statement on file now covers this bag, so there is nothing to open.');
  const url = async (key: string) => `${await siteUrl()}/browse/${key}`;
  const lotLine = row.lot ? `Lot ${row.lot} of ${ing.itemCode} ${ing.name} carries this label. Keep it out of production until the questions are answered.` : '';
  const { note, subject, claim } = bagClaim(ing, row.label_text, row.printed_name ?? '', analyzeOptions(data));
  const known = await repo.changeByIdem(await idemKeyFor(note));
  if (known?.request_key) {
    if (row.request_key !== known.request_key) {
      await repo.setGoodsInRequest(row.id, known.request_key);
      if (lotLine) await comment(known.request_key, `Seen on another delivery. ${lotLine}`).catch(() => undefined);
    }
    return { requestKey: known.request_key, url: await url(known.request_key), changeId: known.id, duplicate: true };
  }
  const key = await openRequest(subject, note);
  const { changeId, duplicate } = await intake(key, note, accountId, { claim, reader: GOODS_IN_READER });
  await repo.setGoodsInRequest(row.id, key);
  if (lotLine) await comment(key, lotLine).catch(() => undefined);
  await repo.insertAudit('goods_in', accountId, { checkId: row.id, ingredient: `${ing.itemCode} ${ing.name}`, lot: row.lot ?? '', verdict: now.verdict, headline: now.headline, requestKey: key });
  return { requestKey: key, url: await url(key), changeId, duplicate };
}
