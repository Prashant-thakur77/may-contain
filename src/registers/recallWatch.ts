// Recall watch, on the Supplier statements page. The FDA undeclared-allergen recalls reported in the
// 90 days before this release ship inside the app (src/generated/recalls.json, written by
// scripts/recall-snapshot.mjs), so the app makes no outside calls and keeps its no-egress status.
// A pasted recall notice from any sender is checked against the same suppliers and ingredients.
import snapshot from '../generated/recalls.json';
import { loadSiteData } from './data';
import { requestReconfirmation } from './statements';
import { canCoordinate, requireCoordinator } from './labelCheck';
import * as repo from '../db/repo';
import { UserError } from '../answers';
import { checkPasted, matchRecalls, recallAllergens, recallNote, recentAllergenRecalls, SOURCE, type FdaRecall, type PastedRecallView, type RecallWatchView } from '../shared/recallWatch';

const RECALLS = snapshot.recalls as FdaRecall[];

export async function getRecallWatch(accountId: string | undefined): Promise<RecallWatchView> {
  const data = await loadSiteData();
  return {
    source: SOURCE,
    fetchedAt: snapshot.fetchedAt,
    windowDays: snapshot.windowDays,
    recallsChecked: RECALLS.length,
    allergenRecalls: RECALLS.filter((r) => recallAllergens(r, data.market).length > 0).length,
    matches: matchRecalls(RECALLS, data),
    recent: recentAllergenRecalls(RECALLS, data.market),
    canRequest: await canCoordinate(accountId),
  };
}

const MAX_PASTE = 4000;

export async function checkRecallNotice(text: unknown): Promise<PastedRecallView> {
  const t = String(text ?? '').trim();
  if (t.length < 15) throw new UserError('empty', 'Paste the recall notice: the product and why it was recalled.');
  if (t.length > MAX_PASTE) throw new UserError('too_long', `Paste up to ${MAX_PASTE.toLocaleString('en-US')} characters: the product and the reason are enough.`);
  return checkPasted(t, await loadSiteData());
}

/** Open a reconfirmation request for the ingredient, saying which recall prompted it. */
export async function requestFromRecall(accountId: string, p: { ingredientId?: unknown; recallNumber?: unknown; text?: unknown }) {
  await requireCoordinator(accountId, 'ask a supplier to reconfirm');
  const ingredientId = String(p.ingredientId ?? '');
  const recallNumber = String(p.recallNumber ?? '');
  const data = await loadSiteData();
  const matches = recallNumber === 'pasted' ? checkPasted(String(p.text ?? ''), data).matches : matchRecalls(RECALLS, data);
  const m = matches.find((x) => x.ingredient.id === ingredientId && x.recall.recallNumber === recallNumber);
  if (!m) throw new UserError('not_found', 'That recall does not match this ingredient.');
  const out = await requestReconfirmation(accountId, ingredientId, recallNote(m));
  await repo.insertAudit('recall_watch_request', accountId, { requestKey: out.requestKey, ingredientId, recallNumber, why: m.why });
  return out;
}
