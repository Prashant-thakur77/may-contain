// Human answers to holds, label updates, and coordinator edits. Each answer is an INSERT into the
// append-only `answer` table and is mirrored into a Jira comment the app owns.
import { analyze, checkProposedLabelFix, declaresByEmphasis, parseContainsLine, parseEmphasis, MARKETS, type AllergenId, type AnalyzeOptions, type Market } from '@may-contain/rules';
import * as repo from './db/repo';
import { newId, migrate } from './db/sql';
import { syncHoldProperty, transitionTo, comment, publicReply, createLabelUpdate, isJiraAdmin, person, adf, isDone } from './jira/holds';
import { jira } from './jira/client';
import { loadManifest, saveManifest } from './demo/manifest';
import { intake, changeQueue, siteUrl, type ChangeResult } from './pipeline/process';
import { getSettings, ruleOptions } from './settings';
import { publish, HOLDS_CHANNEL } from './realtime';
import { holdDetail, proposedFix, OPEN_STATES } from './views';
import { allergenLabel } from './pipeline/evaluate';
import { SAMPLE_NOTES } from './shared/catalog';
import type { AnswerChoice, AnswerResult } from './shared/types';

export class UserError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

async function authorize(h: repo.HoldRowDb, accountId: string): Promise<'owner' | 'override'> {
  if (accountId === h.owner_account || accountId === h.backup_account) return 'owner';
  if (await isJiraAdmin(accountId)) return 'override';
  const owner = await person(h.owner_account);
  throw new UserError('not_owner', `Only ${owner.displayName}${h.backup_account ? ' or the backup owner' : ''} can answer this question (or a Jira admin, as a logged override).`);
}

/** Release a print job when no open questions remain on it. */
async function maybeRelease(issueKey: string) {
  const { open } = await syncHoldProperty(issueKey);
  if (open === 0) {
    const job = await repo.printJob(issueKey);
    if (job?.status === 'On hold' && (await transitionTo(issueKey, 'Ready'))) await repo.setPrintJob(issueKey, { status: 'Ready' });
  }
}

/** The site's rules options (refined-oil policy and custom synonyms) for the hold's market. */
async function optionsFor(market: Market): Promise<AnalyzeOptions & { market: Market }> {
  return { ...(await ruleOptions()), market };
}

export async function answerHold(accountId: string, input: { holdId: string; choice: AnswerChoice; reason?: string; containsLine?: string; ingredients?: string; precautionary?: string; laterJobs?: boolean }): Promise<AnswerResult> {
  const h = await repo.hold(input.holdId);
  if (!h) throw new UserError('not_found', 'That question no longer exists.');
  if (!OPEN_STATES.includes(h.state) || h.state === 'awaiting_label') throw new UserError('closed', 'This question already has an answer. Re-open it to answer again.');
  const how = await authorize(h, accountId);
  const ev = repo.safeJson<any>(h.evidence_json, {});
  const settings = await getSettings();
  const market = (h.market || settings.market) as Market;
  const who = await person(accountId);
  const reason = (input.reason ?? '').trim();
  // One label update or one rejection covers every open question this change raised on this job
  const siblings = (await repo.holdsForChange(h.change_id)).filter((x) => (x.issue_key === h.issue_key && ['open', 'escalated'].includes(x.state)) || x.id === h.id);

  if (input.choice === 'change_label') {
    // Every decision below uses the site's own rules: market, refined-oil policy and custom synonyms.
    const opts = await optionsFor(market);
    const recipeAllergens = analyze(ev.recipeAfter ?? '', opts).allergens as AllergenId[];
    const precautionary = input.precautionary?.trim() || null;
    // EU and UK: no Contains line; the fix is the ingredient list with each allergen emphasised as **WORD**.
    const byEmphasis = declaresByEmphasis(market);
    const list = byEmphasis ? (input.ingredients ?? (await proposedFix(ev, market)).proposedIngredients ?? '').trim() : '';
    const contains = byEmphasis ? (input.containsLine ?? '').trim() : (input.containsLine ?? ev.proposedContainsLine ?? '').trim();
    if (byEmphasis && !list) throw new UserError('ingredients_required', 'Give the new ingredient list, with each allergen marked as **WORD**.');
    const check = checkProposedLabelFix({ recipeAllergens, proposedContains: contains || null, proposedPrecautionary: precautionary, proposedIngredients: byEmphasis ? list : null }, market, opts);
    if (!check.ok) {
      await repo.insertAudit('refused_fix', accountId, { holdId: h.id, contains, ingredients: byEmphasis ? list : undefined, precautionary: input.precautionary, reason: check.reason });
      return { refused: { reason: check.reason, citation: check.citation }, hold: await holdDetail(h) };
    }
    if (!byEmphasis) {
      const declared = parseContainsLine(contains, market);
      const missing = recipeAllergens.filter((a) => !declared.includes(a));
      if (missing.length) {
        return { refused: { reason: `The new Contains line must declare every allergen in the recipe. Missing: ${missing.map((a) => allergenLabel(a, market)).join(', ')}.`, citation: MARKETS[market].law }, hold: await holdDetail(h) };
      }
    }
    const m = await loadManifest();
    const p = await repo.product(h.product_id);
    const key = m?.lp
      ? await createLabelUpdate({ projectId: m.lp.projectId, issueTypeId: m.lp.labelUpdateTypeId, printJobKey: h.issue_key, product: p?.name ?? h.product_id, containsLine: byEmphasis ? '' : contains, ingredients: byEmphasis ? list : (ev.recipeAfter ?? ''), emphasis: byEmphasis, reason: `${ev.summary ?? 'supplier change'} (${ev.requestKey})`, assignee: accountId })
      : '';
    if (m && key && m.mode !== 'own') {
      m.issues.push(key);
      await saveManifest(m);
    }
    if (byEmphasis) await migrate(); // the new_ingredients column
    for (const s of siblings) {
      await repo.insertAnswer({ hold_id: s.id, account: accountId, choice: how === 'override' ? 'override' : 'change_label', reason: reason || 'Change the label', new_contains_line: byEmphasis ? null : contains, new_ingredients: byEmphasis ? list : null });
      await repo.updateHold(s.id, { state: 'awaiting_label', label_update_key: key || undefined });
    }
    await syncHoldProperty(h.issue_key);
    await comment(
      h.issue_key,
      byEmphasis ? `${who.displayName} answered: change the label. New ingredient list, allergens emphasised (marked **like this**): ${list}` : `${who.displayName} answered: change the label. New Contains line: ${contains}.`,
      key ? `Label update ${key} must be done before this job can print.` : '',
    );
  } else if (input.choice === 'reject') {
    if (!reason) throw new UserError('reason_required', 'Give a reason; it is sent to the supplier.');
    for (const s of siblings) {
      await repo.insertAnswer({ hold_id: s.id, account: accountId, choice: how === 'override' ? 'override' : 'reject', reason });
      await repo.updateHold(s.id, { state: 'answered', answered: true });
    }
    await repo.settlePending(h.change_id, h.product_id); // the recipe stays as it was, so later jobs are not asked
    const demo = (await loadManifest())?.mode !== 'own' && (await repo.product(h.product_id).then((p) => !!p && !p.id.includes('-imp-')));
    await publicReply(ev.requestKey, `${demo ? 'Hartwell Bakehouse' : 'We'} cannot accept this change (${ev.summary ?? 'ingredient change'}): ${reason}. Please keep supplying the current specification or contact our QA team.`);
    await comment(h.issue_key, `${who.displayName} rejected the ingredient change from ${ev.requestKey}: ${reason}. The job prints on the current recipe.`);
    await maybeRelease(h.issue_key);
  } else if (input.choice === 'not_affected') {
    if (!reason) throw new UserError('reason_required', 'A reason is required for "Not affected"; it is kept for audit.');
    // The answer is about this job. Later jobs of the product are asked again unless the person says otherwise.
    const scope = input.laterJobs ? ' (also for later print jobs of this product)' : '';
    await repo.insertAnswer({ hold_id: h.id, account: accountId, choice: how === 'override' ? 'override' : 'not_affected', reason: `${reason}${scope}` });
    await repo.updateHold(h.id, { state: 'answered', answered: true });
    if (input.laterJobs) await repo.settlePending(h.change_id, h.product_id, h.allergen);
    await comment(h.issue_key, `${who.displayName} answered: not affected${scope}. Reason: ${reason}`);
    await maybeRelease(h.issue_key);
  } else {
    throw new UserError('bad_choice', 'Unknown answer.');
  }
  await publish(HOLDS_CHANNEL, 'hold-answered', [h.id]);
  return { hold: await holdDetail((await repo.hold(h.id))!) };
}

/** Finish the label update: Done in Jira, new label version current, job released. */
export async function completeLabelUpdate(accountId: string, holdId: string, opts: { fromTrigger?: boolean } = {}) {
  const h = await repo.hold(holdId);
  if (!h || h.state !== 'awaiting_label') throw new UserError('not_waiting', 'This question is not waiting for a label update.');
  if (!opts.fromTrigger) await authorize(h, accountId);
  if (h.label_update_key && !(await isDone(h.label_update_key))) await transitionTo(h.label_update_key, 'Done');
  const ans = (await repo.answersForHolds([h.id])).find((a) => a.new_contains_line || a.new_ingredients);
  const ev = repo.safeJson<any>(h.evidence_json, {});
  const old = await repo.currentLabel(h.product_id);
  if (old && ans) {
    const id = `lbl-${h.product_id.slice(4)}-v${old.version + 1}`;
    // EU and UK: the stored list is plain text (the emphasis is on the artwork and in the answer); no Contains line.
    const emphasised = ans.new_ingredients ?? '';
    const containsLine = emphasised ? '' : (ans.new_contains_line ?? '').toUpperCase().replace(/^CONTAINS:?\s*/i, 'CONTAINS: ').replace(/\.?$/, '.');
    await repo.upsertLabel({ ...old, id, version: old.version + 1, ingredients_text: emphasised ? parseEmphasis(emphasised).text : (ev.recipeAfter ?? old.ingredients_text), contains_line: containsLine, status: 'current', issue_key: h.label_update_key });
    await repo.setLabelStatus(old.id, 'retired');
    await repo.setPrintJob(h.issue_key, { label_version_id: id });
    await repo.settlePending(h.change_id, h.product_id); // the new label answers this change for later jobs too
    // The recipe now uses the new ingredient text
    if (ev.ingredientId && ev.ingredientAfter) {
      const ing = await repo.ingredient(ev.ingredientId);
      const opts = await optionsFor((h.market || (await getSettings()).market) as Market);
      if (ing) await repo.upsertIngredient({ ...ing, label_text: ev.ingredientAfter, allergens_json: JSON.stringify(analyze(ev.ingredientAfter, opts).allergens), unknowns_json: '[]' } as any);
    }
    await comment(h.issue_key, emphasised ? `Label v${old.version + 1} is now current for this job (${h.label_update_key}). Ingredient list, allergens emphasised: ${emphasised}` : `Label v${old.version + 1} is now current for this job (${h.label_update_key}). Contains line: ${ans.new_contains_line}.`);
  }
  for (const s of (await repo.holdsForIssue(h.issue_key)).filter((x) => x.label_update_key && x.label_update_key === h.label_update_key && x.state === 'awaiting_label')) {
    await repo.updateHold(s.id, { state: 'answered', answered: true });
  }
  await maybeRelease(h.issue_key);
  await publish(HOLDS_CHANNEL, 'hold-answered', [h.id]);
  return holdDetail((await repo.hold(h.id))!);
}

export async function reopenHold(accountId: string, holdId: string, reason: string) {
  const h = await repo.hold(holdId);
  if (!h) throw new UserError('not_found', 'That question no longer exists.');
  if (!reason?.trim()) throw new UserError('reason_required', 'Say why you are re-opening it.');
  await authorize(h, accountId);
  await repo.insertAnswer({ hold_id: h.id, account: accountId, choice: 'reopen', reason });
  await repo.updateHold(h.id, { state: 'open', reopened: true });
  await repo.unsettlePending(h.change_id, h.product_id, h.allergen);
  await syncHoldProperty(h.issue_key);
  const job = await repo.printJob(h.issue_key);
  if (job && job.status !== 'On hold' && (await transitionTo(h.issue_key, 'On hold'))) await repo.setPrintJob(h.issue_key, { status: 'On hold' });
  await comment(h.issue_key, `${(await person(accountId)).displayName} re-opened the May Contain question: ${reason}`);
  await publish(HOLDS_CHANNEL, 'hold-opened', [h.id]);
  return holdDetail((await repo.hold(h.id))!);
}

// ---------- the in-app send (door 1) ----------

export async function sendSupplierChange(accountId: string, input: { sampleId?: string; text?: string; supplier?: string }) {
  const sample = input.sampleId ? SAMPLE_NOTES.find((s) => s.id === input.sampleId) : undefined;
  const text = (sample?.text ?? input.text ?? '').trim();
  if (text.length < 10) throw new UserError('empty', 'Paste the supplier note first.');
  if (text.length > 20000) throw new UserError('too_long', 'That note is over 20,000 characters; attach it as a file instead.');
  const m = await loadManifest();
  if (!m?.sup?.requestTypeId) throw new UserError('no_project', 'There is no Supplier changes project yet. On the Start page, click "Set up with my own data" (or build the demo) first.');
  const subject = text.match(/^Subject:\s*(.+)$/im)?.[1]?.trim() ?? `Supplier change${input.supplier ? ` from ${input.supplier}` : ''}`;
  const req = await jira('POST', '/rest/servicedeskapi/request', { serviceDeskId: m.sup.serviceDeskId, requestTypeId: m.sup.requestTypeId, requestFieldValues: { summary: subject.slice(0, 250) } });
  const key = String(req.issueKey);
  await jira('PUT', `/rest/api/3/issue/${key}`, { fields: { description: adf(...text.split(/\n{2,}/)) } });
  m.requests.push(key);
  await saveManifest(m);
  const { changeId, duplicate } = await intake(key, text, accountId);
  if (duplicate) {
    const prior = await repo.change(changeId);
    await comment(key, `Duplicate of ${prior?.request_key}: May Contain already handled this exact note, so no second hold was opened.`);
  }
  return { requestKey: key, requestUrl: `${await siteUrl()}/browse/${key}`, changeId, duplicate };
}

// ---------- change panel actions ----------

function setPath(obj: any, path: string, value: string) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i];
    if (cur[k] == null) cur[k] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    cur = cur[k];
  }
  const last = /^\d+$/.test(parts[parts.length - 1]) ? Number(parts[parts.length - 1]) : parts[parts.length - 1];
  cur[last] = { value, quote: value };
}

/**
 * A coordinator corrects a field. The corrected value must still be quoted from the note (quotes or
 * nothing); then stages 5–8 re-run.
 */
export async function fixField(accountId: string, input: { changeId: string; path: string; value: string }) {
  const ch = await repo.change(input.changeId);
  if (!ch) throw new UserError('not_found', 'Change not found.');
  const value = input.value.trim();
  const noteNorm = ch.note_text.toLowerCase().replace(/\s+/g, ' ');
  if (!noteNorm.includes(value.toLowerCase().replace(/\s+/g, ' '))) throw new UserError('not_in_note', `"${value}" is not written in the note. Every field must be copied from the note's own words.`);
  const claim = repo.safeJson<any>(ch.claim_json, { changes: [], unclear: [] });
  if (input.path.startsWith('changes.') && !claim.changes?.length) claim.changes = [{ kind: 'substitute' }];
  setPath(claim, input.path, value);
  const res = repo.safeJson<ChangeResult | null>(ch.result_json, null) ?? ({} as ChangeResult);
  res.edits = [...(res.edits ?? []).filter((e) => e.path !== input.path), { path: input.path, value, by: (await person(accountId)).displayName, at: new Date().toISOString() }];
  await repo.updateChange(ch.id, { claim_json: JSON.stringify(claim), result_json: JSON.stringify(res), status: 'queued' });
  await repo.addEvent(ch.id, ch.request_key, 'fix', { summary: `${(await person(accountId)).displayName} set ${input.path} to "${value}"` });
  await repo.insertAudit('fix_field', accountId, input);
  await changeQueue().push({ body: { changeId: ch.id } });
}

export async function confirmExtraction(accountId: string, changeId: string) {
  const ch = await repo.change(changeId);
  if (!ch) throw new UserError('not_found', 'Change not found.');
  const res = repo.safeJson<ChangeResult | null>(ch.result_json, null) ?? ({} as ChangeResult);
  res.confirmed = { by: (await person(accountId)).displayName, at: new Date().toISOString() };
  await repo.updateChange(ch.id, { result_json: JSON.stringify(res) });
  await repo.addEvent(ch.id, ch.request_key, 'confirm', { summary: `Extraction confirmed by ${res.confirmed.by}` });
  await repo.insertAudit('confirm_extraction', accountId, { changeId });
}

export async function retryChange(changeId: string) {
  const ch = await repo.change(changeId);
  if (!ch) throw new UserError('not_found', 'Change not found.');
  await repo.updateChange(ch.id, { status: 'queued' });
  await repo.addEvent(ch.id, ch.request_key, 'retry', { summary: 'Retry requested' });
  await changeQueue().push({ body: { changeId: ch.id } });
}

export { newId };
