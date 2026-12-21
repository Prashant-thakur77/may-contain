// Human answers to holds, label updates, and coordinator edits. Each answer is an INSERT into the
// append-only `answer` table and is mirrored into a Jira comment the app owns.
import { analyze, checkProposedLabelFix, cleanText, declarationText, declaresByEmphasis, namesSpecies, parseContainsLine, parseEmphasis, readEmphasis, speciesLabel, MARKETS, type AllergenId, type AnalyzeOptions, type Market } from '@may-contain/rules';
import * as repo from './db/repo';
import { newId, migrate } from './db/sql';
import { syncHoldProperty, transitionTo, comment, publicReply, createLabelUpdate, isJiraAdmin, person, adf, isDone } from './jira/holds';
import { jira, jiraOrUser } from './jira/client';
import { loadManifest, saveManifest } from './demo/manifest';
import { readyRequestType } from './demo/jiraSetup';
import { intake, changeQueue, siteUrl, type ChangeResult } from './pipeline/process';
import { PASTED } from './pipeline/noteText';
import { isOpen, jobRecipe } from './pipeline/jobRecipe';
import { getSettings, ruleOptions } from './settings';
import { publish, HOLDS_CHANNEL } from './realtime';
import { holdDetail } from './views';
import { allergenLabel, recipeOptions } from './pipeline/evaluate';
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
  if (!isOpen(h) || h.state === 'awaiting_label') throw new UserError('closed', 'This question already has an answer. Re-open it to answer again.');
  const how = await authorize(h, accountId);
  const ev = repo.safeJson<any>(h.evidence_json, {});
  const settings = await getSettings();
  const market = (h.market || settings.market) as Market;
  const who = await person(accountId);
  const reason = (input.reason ?? '').trim();
  // Two people may answer at once: the first one moves the hold, the second is told it has an answer. If
  // recording the answer then fails, the question is open again.
  const claimed = async <T>(to: string, fn: () => Promise<T>): Promise<T> => {
    if (!(await repo.claimHold(h.id, ['open', 'escalated'], to))) throw new UserError('closed', 'Someone else has just answered this question.');
    try {
      return await fn();
    } catch (e) {
      await repo.updateHold(h.id, { state: h.state, reopened: true });
      throw e;
    }
  };
  // Every open question on this job, whichever supplier note raised it
  const onJob = (await repo.holdsForIssue(h.issue_key)).filter(isOpen);

  if (input.choice === 'change_label') {
    // Every decision below uses the site's own rules: market, refined-oil policy and custom synonyms.
    const opts = await optionsFor(market);
    const recipe = await jobRecipe(h.product_id, onJob, opts);
    const ro = recipeOptions(opts);
    const recipeText = recipe?.text ?? ev.recipeAfter ?? '';
    // What the printed label must declare: the recipe with every open change in it, and what this question is about
    const recipeAllergens = [...new Set([...(recipe?.allergens ?? []), ...(h.kind === 'allergen' ? [h.allergen as AllergenId] : [])])];
    const precautionary = input.precautionary?.trim() || null;
    // EU and UK: no Contains line; the fix is the ingredient list with each allergen emphasised as **WORD**.
    const byEmphasis = declaresByEmphasis(market);
    const list = byEmphasis ? (input.ingredients ?? recipe?.ingredients ?? '').trim() : '';
    const contains = byEmphasis ? (input.containsLine ?? '').trim() : (input.containsLine ?? recipe?.containsLine ?? '').trim();
    if (byEmphasis && !list) throw new UserError('ingredients_required', 'Give the new ingredient list, with each allergen marked as **WORD**.');
    if (contains.length > 500) throw new UserError('too_long', 'A Contains line can be up to 500 characters.');
    const refuse = async (reason: string, citation: { label: string; url: string }): Promise<AnswerResult> => {
      await repo.insertAudit('refused_fix', accountId, { holdId: h.id, contains, ingredients: byEmphasis ? list : undefined, precautionary: input.precautionary, reason });
      return { refused: { reason, citation }, hold: await holdDetail(h) };
    };
    const check = checkProposedLabelFix({ recipeAllergens, proposedContains: contains || null, proposedPrecautionary: precautionary, proposedIngredients: byEmphasis ? list : null }, market, ro);
    if (!check.ok) return refuse(check.reason!, check.citation!);
    const declared = new Set<AllergenId>(byEmphasis ? readEmphasis(list, ro).declared : parseContainsLine(contains, market));
    const declaredWords = byEmphasis ? parseEmphasis(list).text : declarationText(contains);
    const unnamed = (x: repo.HoldRowDb) => ((repo.safeJson<any>(x.evidence_json, {}).newSpecies as string[] | undefined) ?? []).filter((sp) => !namesSpecies(declaredWords, x.allergen as AllergenId, sp, opts));
    const missingNames = onJob.filter((x) => x.kind === 'allergen' && declared.has(x.allergen as AllergenId)).flatMap(unnamed);
    if (missingNames.length) return refuse(`Name each one on the label: ${[...new Set(missingNames)].map(speciesLabel).join(', ')}. The group name alone does not say what is new.`, MARKETS[market].law);
    // The label update answers this question and every other one whose allergen it declares. An unknown part is
    // answered only when it is the question itself: a label cannot say what a "spice blend" holds.
    const siblings = onJob.filter((x) => x.id === h.id || (x.kind === 'allergen' && declared.has(x.allergen as AllergenId)));
    const m = await loadManifest();
    const p = await repo.product(h.product_id);
    const key = await claimed('awaiting_label', async () => m?.lp
      ? createLabelUpdate({ projectId: m.lp.projectId, issueTypeId: m.lp.labelUpdateTypeId, printJobKey: h.issue_key, product: p?.name ?? h.product_id, containsLine: byEmphasis ? '' : contains, ingredients: byEmphasis ? list : recipeText, emphasis: byEmphasis, reason: [...new Set(siblings.map((x) => repo.safeJson<any>(x.evidence_json, {})).map((e) => `${e.summary ?? 'supplier change'} (${e.requestKey})`))].join('; '), assignee: accountId })
      : '');
    if (m && key && m.mode !== 'own') {
      m.issues.push(key);
      await saveManifest(m);
    }
    if (byEmphasis) await migrate(); // the new_ingredients column
    const replaced = [...new Set(siblings.map((x) => x.label_update_key).filter((k): k is string => !!k && k !== key))];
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
    if (key) for (const k of replaced) await comment(k, `Replaced by ${key}, which also declares what a later supplier change adds. ${key} is the one to print.`).catch(() => undefined);
  } else if (input.choice === 'reject') {
    if (!reason) throw new UserError('reason_required', 'Give a reason; it is sent to the supplier.');
    // Rejecting this ingredient's change answers what that change raised, not other changes in the same note
    const rejected = onJob.filter((x) => x.id === h.id || (x.change_id === h.change_id && ['open', 'escalated'].includes(x.state) && repo.safeJson<any>(x.evidence_json, {}).ingredientId === ev.ingredientId));
    await claimed('answered', async () => {
    for (const s of rejected) {
      await repo.insertAnswer({ hold_id: s.id, account: accountId, choice: how === 'override' ? 'override' : 'reject', reason });
      await repo.updateHold(s.id, { state: 'answered', answered: true });
      await repo.settlePending(s.change_id, s.product_id, s.allergen); // the recipe stays as it was, so later jobs are not asked
    }
    });
    const demo = (await loadManifest())?.mode !== 'own' && (await repo.product(h.product_id).then((p) => !!p && !p.id.includes('-imp-')));
    await publicReply(ev.requestKey, `${demo ? 'Hartwell Bakehouse' : 'We'} cannot accept this change (${ev.summary ?? 'ingredient change'}): ${reason}. Please keep supplying the current specification or contact our QA team.`);
    await comment(h.issue_key, `${who.displayName} rejected the ingredient change from ${ev.requestKey}: ${reason}. The job prints on the current recipe.`);
    await maybeRelease(h.issue_key);
  } else if (input.choice === 'not_affected') {
    if (!reason) throw new UserError('reason_required', 'A reason is required for "Not affected"; it is kept for audit.');
    // The answer is about this job. Later jobs of the product are asked again unless the person says otherwise.
    const scope = input.laterJobs ? ' (also for later print jobs of this product)' : '';
    await claimed('answered', () => repo.insertAnswer({ hold_id: h.id, account: accountId, choice: how === 'override' ? 'override' : 'not_affected', reason: `${reason}${scope}` }));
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
  const fromTrigger = opts.fromTrigger === true;
  if (!fromTrigger) await authorize(h, accountId);
  if (h.label_update_key && !(await isDone(h.label_update_key))) await transitionTo(h.label_update_key, 'Done');
  // Every question this label update answers, and the recipe with all their changes in it
  const covered = h.label_update_key ? (await repo.holdsForIssue(h.issue_key)).filter((x) => x.label_update_key === h.label_update_key && x.state === 'awaiting_label') : [h];
  const ans = (await repo.answersForHolds([h.id])).find((a) => a.new_contains_line || a.new_ingredients);
  const market = (h.market || (await getSettings()).market) as Market;
  const ruleOpts = await optionsFor(market);
  const recipe = await jobRecipe(h.product_id, covered, ruleOpts);
  const old = await repo.currentLabel(h.product_id);
  if (old && ans) {
    // EU and UK: the stored list is plain text (the emphasis is on the artwork and in the answer); no Contains line.
    const emphasised = ans.new_ingredients ?? '';
    // The recipe may have moved on since the answer (another job's label update, a new import): check again.
    const still = checkProposedLabelFix({ recipeAllergens: recipe?.allergens ?? [], proposedContains: emphasised ? null : ans.new_contains_line, proposedPrecautionary: null, proposedIngredients: emphasised || null }, market, recipeOptions(ruleOpts));
    if (!still.ok) {
      for (const s of covered) await repo.updateHold(s.id, { state: 'open', reopened: true });
      await syncHoldProperty(h.issue_key);
      await comment(h.issue_key, `Label update ${h.label_update_key} is done, but the recipe changed after it was written, so its label would be wrong: ${still.reason} The question is open again.`);
      await publish(HOLDS_CHANNEL, 'hold-opened', covered.map((s) => s.id));
      if (fromTrigger) return holdDetail((await repo.hold(h.id))!);
      throw new UserError('recipe_changed', `The recipe changed after this label was written: ${still.reason} Answer the question again.`);
    }
    const id = `lbl-${h.product_id.slice(4)}-v${old.version + 1}`;
    const containsLine = emphasised ? '' : (ans.new_contains_line ?? '').toUpperCase().replace(/^CONTAINS:?\s*/i, 'CONTAINS: ').replace(/\.?$/, '.');
    await repo.upsertLabel({ ...old, id, version: old.version + 1, ingredients_text: emphasised ? parseEmphasis(emphasised).text : (recipe?.text ?? old.ingredients_text), contains_line: containsLine, status: 'current', issue_key: h.label_update_key });
    await repo.setLabelStatus(old.id, 'retired');
    await repo.setPrintJob(h.issue_key, { label_version_id: id });
    for (const s of covered) await repo.settlePending(s.change_id, s.product_id, s.allergen); // the new label answers these for later jobs too
    // The recipe now uses the new ingredient texts
    for (const [ingredientId, text] of recipe?.after ?? []) {
      const ing = await repo.ingredient(ingredientId);
      if (ing) await repo.upsertIngredient({ ...ing, label_text: text, allergens_json: JSON.stringify(analyze(text, ruleOpts).allergens), unknowns_json: '[]' } as any);
    }
    await comment(h.issue_key, emphasised ? `Label v${old.version + 1} is now current for this job (${h.label_update_key}). Ingredient list, allergens emphasised: ${emphasised}` : `Label v${old.version + 1} is now current for this job (${h.label_update_key}). Contains line: ${ans.new_contains_line}.`);
  }
  for (const s of covered) await repo.updateHold(s.id, { state: 'answered', answered: true });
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

/** A request in the Supplier changes project carrying this note, recorded before the created-issue trigger sees it. */
export async function openRequest(subject: string, text: string): Promise<string> {
  const m = await loadManifest();
  if (!(await readyRequestType(m)) || !m?.sup?.requestTypeId) throw new UserError('no_project', 'There is no Supplier changes project yet. On the Start page, click "Set up with my own data" (or build the demo) first.');
  const req = await jiraOrUser('POST', '/rest/servicedeskapi/request', { serviceDeskId: m.sup.serviceDeskId, requestTypeId: m.sup.requestTypeId, requestFieldValues: { summary: subject.slice(0, 250) } });
  const key = String(req.issueKey);
  await jiraOrUser('PUT', `/rest/api/3/issue/${key}`, { fields: { description: adf(...text.split(/\n{2,}/)) } });
  m.requests.push(key);
  await saveManifest(m);
  return key;
}

export async function sendSupplierChange(accountId: string, input: { sampleId?: string; text?: string; supplier?: string }) {
  const sample = input.sampleId ? SAMPLE_NOTES.find((s) => s.id === input.sampleId) : undefined;
  const text = cleanText(sample?.text ?? input.text ?? '').trim();
  if (text.length < 10) throw new UserError('empty', 'Paste the supplier note first.');
  if (text.length > 20000) throw new UserError('too_long', 'That note is over 20,000 characters; attach it as a file instead.');
  const subject = text.match(/^Subject:\s*(.+)$/im)?.[1]?.trim() ?? `Supplier change${input.supplier ? ` from ${input.supplier}` : ''}`;
  const key = await openRequest(subject, text);
  const { changeId, duplicate } = await intake(key, text, accountId);
  return { requestKey: key, requestUrl: `${await siteUrl()}/browse/${key}`, changeId, duplicate };
}

// ---------- change panel actions ----------

// Only these can be set by hand. The path comes from the browser, so it is matched whole, never walked as given.
const TOP_FIELD = /^(supplier|effective_date)$/;
const CHANGE_FIELD = /^changes\.(\d{1,2})\.(item_code|item_name|old_ingredient|new_ingredient|new_supplier|new_item_code)$/;
const SUB_FIELD = /^changes\.(\d{1,2})\.new_sub_ingredients\.(\d{1,2})$/;

/** Set one quoted field in a claim. Returns false when the path is not a field. */
export function setField(claim: any, path: string, value: string): boolean {
  const field = { value, quote: value };
  if (TOP_FIELD.test(path)) {
    claim[path] = field;
    return true;
  }
  const m = path.match(CHANGE_FIELD) ?? path.match(SUB_FIELD);
  if (!m) return false;
  const i = Number(m[1]);
  if (i > claim.changes.length) return false; // the next new change at most
  const change = (claim.changes[i] ??= { kind: 'other' });
  if (CHANGE_FIELD.test(path)) change[m[2]] = field;
  else {
    const subs = (change.new_sub_ingredients ??= []);
    if (Number(m[2]) > subs.length) return false;
    subs[Number(m[2])] = field;
  }
  return true;
}

/**
 * A coordinator corrects a field. The corrected value must still be quoted from the note (quotes or
 * nothing); then stages 5–8 re-run.
 */
export async function fixField(accountId: string, input: { changeId: string; path: string; value: string }) {
  const ch = await repo.change(input.changeId);
  if (!ch) throw new UserError('not_found', 'Change not found.');
  const value = String(input.value ?? '').trim();
  if (!value) throw new UserError('empty', 'Give the words from the note.');
  const noteNorm = ch.note_text.toLowerCase().replace(/\s+/g, ' ');
  if (!noteNorm.includes(value.toLowerCase().replace(/\s+/g, ' '))) throw new UserError('not_in_note', `"${value}" is not written in the note. Every field must be copied from the note's own words.`);
  const claim = repo.safeJson<any>(ch.claim_json, null) ?? { changes: [], unclear: [] };
  claim.changes ??= [];
  if (!setField(claim, String(input.path ?? ''), value)) throw new UserError('bad_path', 'That is not a field of this change.');
  const res = repo.safeJson<ChangeResult | null>(ch.result_json, null) ?? ({} as ChangeResult);
  res.edits = [...(res.edits ?? []).filter((e) => e.path !== input.path), { path: input.path, value, by: (await person(accountId)).displayName, at: new Date().toISOString() }];
  await repo.updateChange(ch.id, { claim_json: JSON.stringify(claim), result_json: JSON.stringify(res), status: 'queued' });
  await repo.addEvent(ch.id, ch.request_key, 'fix', { summary: `${(await person(accountId)).displayName} set ${input.path} to "${value}"` });
  await repo.insertAudit('fix_field', accountId, { changeId: ch.id, path: input.path, value });
  await changeQueue().push({ body: { changeId: ch.id } });
}

async function changeOrThrow(changeId: string) {
  const ch = await repo.change(changeId);
  if (!ch) throw new UserError('not_found', 'Change not found.');
  return { ch, res: repo.safeJson<ChangeResult | null>(ch.result_json, null) ?? ({} as ChangeResult) };
}

async function requeue(ch: { id: string }, extra: { reread?: boolean } = {}) {
  await repo.updateChange(ch.id, { status: 'queued' });
  await changeQueue().push({ body: { changeId: ch.id, ...extra } });
}

/** "The fields match the note." Runs the check again when it was waiting for exactly that. */
export async function confirmExtraction(accountId: string, changeId: string) {
  const { ch, res } = await changeOrThrow(changeId);
  res.confirmed = { by: (await person(accountId)).displayName, at: new Date().toISOString() };
  await repo.updateChange(ch.id, { result_json: JSON.stringify(res) });
  await repo.addEvent(ch.id, ch.request_key, 'confirm', { summary: `Extraction confirmed by ${res.confirmed.by}` });
  await repo.insertAudit('confirm_extraction', accountId, { changeId });
  if (ch.status === 'needs_input' && res.gaps?.some((g) => g.code === 'simple_reader')) await requeue(ch);
}

/** Read the request again (it may have been edited) and repeat the check. */
export async function retryChange(changeId: string) {
  const { ch } = await changeOrThrow(changeId);
  await repo.addEvent(ch.id, ch.request_key, 'retry', { summary: 'Retry requested' });
  await requeue(ch, { reread: true });
}

/** Text from something May Contain could not read (a scan, a photo, a long file), pasted by a person. */
export async function addNoteText(accountId: string, changeId: string, textIn: unknown) {
  const text = cleanText(String(textIn ?? '')).trim();
  if (text.length < 3) throw new UserError('empty', 'Paste the text first.');
  if (text.length > 40_000) throw new UserError('too_long', 'That is over 40,000 characters. Paste only the ingredient statement.');
  const { ch, res } = await changeOrThrow(changeId);
  const [note] = (ch.note_text ?? '').split(PASTED);
  const who = (await person(accountId)).displayName;
  // New words mean a new reading, so earlier corrections do not carry over
  await repo.updateChange(ch.id, { note_text: `${note}${PASTED}${text}`, unread_json: null, result_json: JSON.stringify({ ...res, edits: undefined, confirmed: undefined, handChecked: undefined }) });
  await repo.addEvent(ch.id, ch.request_key, 'add_text', { summary: `${who} added ${text.length} characters of text` });
  await repo.insertAudit('add_note_text', accountId, { changeId: ch.id, requestKey: ch.request_key, text: text.slice(0, 5000), standsFor: repo.safeJson(ch.unread_json ?? null, []) });
  await requeue(ch);
}

/** A person finished by hand what May Contain could not check, and says how. Open holds stay open. */
export async function checkedByHand(accountId: string, changeId: string, reasonIn: unknown) {
  const reason = String(reasonIn ?? '').trim().slice(0, 1000);
  if (reason.length < 5) throw new UserError('reason_required', 'Say what you checked; it is kept for audit.');
  const { ch, res } = await changeOrThrow(changeId);
  if (ch.status !== 'needs_input') throw new UserError('not_waiting', 'This change is not waiting for a person.');
  res.handChecked = { by: (await person(accountId)).displayName, at: new Date().toISOString(), reason };
  const open = (await repo.holdsForChange(ch.id)).some(isOpen);
  if (!open) res.passReason = `Checked by hand by ${res.handChecked.by}: ${reason}`;
  await repo.updateChange(ch.id, { status: open ? 'held' : 'passed', result_json: JSON.stringify(res) });
  await repo.addEvent(ch.id, ch.request_key, 'checked_by_hand', { summary: `${res.handChecked.by} checked the rest by hand: ${reason}` });
  await repo.insertAudit('checked_by_hand', accountId, { changeId: ch.id, requestKey: ch.request_key, reason, gaps: (res.gaps ?? []).map((g) => g.text) });
  await comment(ch.request_key, `${res.handChecked.by} checked by hand what May Contain could not: ${reason}`);
  await publish(HOLDS_CHANNEL, 'change', [ch.id]);
}

export { newId };
