// Supplier statement register: statement and review-by dates per ingredient, what is due or overdue, and a
// "Request reconfirmation" that opens a request in the Supplier changes project. The supplier's reply goes
// through the same pipeline as any supplier note. This reminds and records; it does not verify suppliers.
import * as repo from '../db/repo';
import { loadSiteData } from './data';
import { reconfirmationText, statementRegister, addDays, whatIf } from '../shared/registers';
import type { StatementView, WhatIfView } from '../shared/registerTypes';
import { jira, jiraOrUser } from '../jira/client';
import { adf, adfToText } from '../jira/holds';
import { canBrowseProject } from '../jira/access';
import { loadManifest, saveManifest } from '../demo/manifest';
import { readyRequestType } from '../demo/jiraSetup';
import { intake, siteUrl } from '../pipeline/process';
import { UserError } from '../answers';
import { canCoordinate, requireCoordinator } from './labelCheck';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const today = () => new Date().toISOString().slice(0, 10);

function dateOrNull(v: unknown): string | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (!DAY.test(s) || Number.isNaN(Date.parse(s))) throw new UserError('bad_date', 'Use dates in the form YYYY-MM-DD.');
  return s;
}

export async function getStatements(accountId: string | undefined): Promise<StatementView> {
  const v = statementRegister(await loadSiteData(), today());
  const site = await siteUrl();
  const browse = new Map<string, boolean>();
  for (const r of v.rows) {
    if (!r.request) continue;
    const p = r.request.key.split('-')[0] ?? '';
    if (!browse.has(p)) browse.set(p, await canBrowseProject(accountId, p));
    if (!browse.get(p)) {
      r.request = undefined;
      continue;
    }
    const ch = await repo.changeByRequest(r.request.key).catch(() => null);
    r.request = { ...r.request, url: `${site}/browse/${r.request.key}`, changeStatus: ch?.status };
  }
  return { ...v, canRequest: await canCoordinate(accountId) };
}

export async function saveStatementDates(accountId: string, p: { ingredientId?: unknown; statementDate?: unknown; reviewBy?: unknown }) {
  await requireCoordinator(accountId, 'change statement dates');
  const ing = await repo.ingredient(String(p.ingredientId ?? ''));
  if (!ing) throw new UserError('not_found', 'That ingredient is not in May Contain.');
  const statementDate = dateOrNull(p.statementDate);
  const reviewBy = dateOrNull(p.reviewBy);
  if (statementDate && reviewBy && reviewBy < statementDate) throw new UserError('bad_range', 'The review-by date is before the statement date.');
  await repo.upsertStatementDates({ ingredient_id: ing.id, statement_date: statementDate, review_by: reviewBy, updated_by: accountId });
  await repo.insertAudit('statement_dates', accountId, { ingredientId: ing.id, ingredient: `${ing.item_code} ${ing.name}`, statementDate, reviewBy });
  return getStatements(accountId);
}

/** Open a request in the Supplier changes project asking the supplier to confirm or send the current statement. */
export async function requestReconfirmation(accountId: string, ingredientId: string, why?: string) {
  await requireCoordinator(accountId, 'ask a supplier to reconfirm');
  const data = await loadSiteData();
  const ing = data.ingredients.find((i) => i.id === ingredientId);
  if (!ing) throw new UserError('not_found', 'That ingredient is not in May Contain.');
  const m = await loadManifest();
  if (!(await readyRequestType(m)) || !m?.sup?.requestTypeId) throw new UserError('no_project', 'Reconfirmation requests go in the Supplier changes project. Build the demo (or create the project) first.');
  const st = data.statements.find((s) => s.ingredientId === ing.id);
  const text = reconfirmationText(ing, { statementDate: st?.statementDate ?? null });
  if (why) text.body.splice(1, 0, why);
  const req = await jiraOrUser('POST', '/rest/servicedeskapi/request', { serviceDeskId: m.sup.serviceDeskId, requestTypeId: m.sup.requestTypeId, requestFieldValues: { summary: text.summary.slice(0, 250) } });
  const key = String(req.issueKey);
  // Recorded before anything else so the created-issue trigger does not read our own question as a supplier note.
  m.requests.push(key);
  await saveManifest(m);
  await repo.setStatementRequest(ing.id, key, accountId);
  await jiraOrUser('PUT', `/rest/api/3/issue/${key}`, { fields: { description: adf(...text.body) } });
  await repo.insertAudit('reconfirm_requested', accountId, { requestKey: key, ingredientId: ing.id, ingredient: `${ing.itemCode} ${ing.name}`, supplier: ing.supplierName });
  return { requestKey: key, url: `${await siteUrl()}/browse/${key}` };
}

/** The latest comment a supplier could have written: never an app, an internal note or the person asking. */
async function latestReply(key: string, me: string): Promise<string> {
  const r = await jira<any>('GET', `/rest/api/3/issue/${encodeURIComponent(key)}/comment?orderBy=-created&maxResults=50`);
  const comments = [...(r?.comments ?? [])].sort((a, b) => String(b.created).localeCompare(String(a.created)));
  // Portal customers have their own account type. A colleague's internal note is not the supplier's answer.
  const human = comments.find((c) => c.author?.accountType === 'customer') ?? comments.find((c) => c.author?.accountType !== 'app' && c.jsdPublic === true && c.author?.accountId !== me);
  return human ? adfToText(human.body).trim() : '';
}

/**
 * Check the supplier's reply: the latest comment on the request (or text pasted by the coordinator) goes
 * through the same pipeline as a supplier note, on the same request, so the change panel shows the result.
 */
export async function checkReconfirmationReply(accountId: string, ingredientId: string, pasted?: unknown) {
  await requireCoordinator(accountId, "check a supplier's reply");
  const st = await repo.statementReview(ingredientId);
  if (!st?.request_key) throw new UserError('no_request', 'Ask the supplier to reconfirm first.');
  const ing = await repo.ingredient(ingredientId);
  if (!ing) throw new UserError('not_found', 'That ingredient is not in May Contain.');
  const typed = String(pasted ?? '').trim();
  const reply = typed || (await latestReply(st.request_key, accountId));
  if (reply.length < 10) throw new UserError('no_reply', `No reply on ${st.request_key} yet. Paste the supplier's answer here, or check again when they reply.`);
  if (reply.length > 20000) throw new UserError('too_long', 'That reply is over 20,000 characters.');
  const sup = (await repo.allSuppliers()).find((s: any) => s.id === ing.supplier_id);
  const note = `Reply on ${st.request_key} about item ${ing.item_code} ${ing.name}${sup ? ` from ${sup.name}` : ''}:\n\n${reply}`;
  const { changeId, duplicate } = await intake(st.request_key, note, accountId);
  await repo.insertAudit('reconfirm_reply', accountId, { requestKey: st.request_key, ingredientId, source: typed ? 'pasted' : 'comment', changeId });
  return { requestKey: st.request_key, url: `${await siteUrl()}/browse/${st.request_key}`, changeId, duplicate, source: typed ? 'pasted' : 'comment' };
}

/** The supplier confirmed: the statement is dated today and due for review again in `months`. */
export async function markReconfirmed(accountId: string, ingredientId: string, monthsIn?: unknown) {
  await requireCoordinator(accountId, 'record a reconfirmation');
  const ing = await repo.ingredient(ingredientId);
  if (!ing) throw new UserError('not_found', 'That ingredient is not in May Contain.');
  const months = Math.max(1, Math.min(36, Math.round(Number(monthsIn ?? 12)) || 12));
  const t = today();
  const reviewBy = addDays(t, Math.round(months * 30.4));
  await repo.upsertStatementDates({ ingredient_id: ing.id, statement_date: t, review_by: reviewBy, updated_by: accountId, reconfirmed: true });
  await repo.insertAudit('reconfirmed', accountId, { ingredientId: ing.id, ingredient: `${ing.item_code} ${ing.name}`, reviewBy });
  return getStatements(accountId);
}

/** What-if: the alternate supplier's statement against every product that uses the ingredient. Creates nothing. */
export async function whatIfPreview(p: { ingredientId?: unknown; statement?: unknown; printedName?: unknown }): Promise<WhatIfView> {
  const statement = String(p.statement ?? '').trim();
  if (statement.length < 2) throw new UserError('empty', "Paste the alternate supplier's ingredient statement first.");
  if (statement.length > 5000) throw new UserError('too_long', 'That statement is over 5,000 characters; paste the ingredient list only.');
  const v = whatIf(await loadSiteData(), String(p.ingredientId ?? ''), statement, p.printedName ? String(p.printedName).slice(0, 200) : undefined);
  if (!v) throw new UserError('not_found', 'That ingredient is not in May Contain.');
  return v;
}
