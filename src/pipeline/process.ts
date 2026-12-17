// The change pipeline (stages 2–8). Runs in the mc-change queue consumer (900 s).
// Every stage writes a change_event row so the change panel can replay what happened.
import { Queue } from '@forge/events';
import { kvs } from '@forge/kvs';
import * as repo from '../db/repo';
import { newId } from '../db/sql';
import { extract, redactIds } from '../llm/extract';
import { ChangeClaim } from '../llm/schema';
import { verifyClaim, norm } from './verify';
import { completeClaim } from './complete';
import { GOODS_IN_READER } from '../shared/goodsIn';
import { resolveChanges, applyChange, quoteFor, evaluateProduct, allergenLabel, readingGaps, speciesList, type Gap, type Resolved } from './evaluate';
import { ruleOptions, getSettings } from '../settings';
import { comment, notify } from '../jira/holds';
import { placeHold, announceHold, questionNames, unknownKeyFor, type PlacedHold, type Question } from './hold';
import { noteFromIssue, limitNote, PASTED, type NoteText } from './noteText';
import { jira } from '../jira/client';
import { perSite } from '../env';
import { loadManifest } from '../demo/manifest';
import { publish, HOLDS_CHANNEL } from '../realtime';
import { analyze, type AllergenId } from '@may-contain/rules';
import type { Evidence, RuleHit } from '../shared/types';

export const changeQueue = () => new Queue({ key: 'mc-change' });

/** What the change panel and the request say about a product that could not be checked. */
export function noLabelMessage(product: string): string {
  return `${product} has no current label on file: import or set its label to check it.`;
}

async function sha256(s: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Idempotency: the same normalised note is processed once while its earlier run still has open holds. */
export async function idemKeyFor(note: string): Promise<string> {
  const base = (await sha256(norm(note))).slice(0, 40);
  let n = 0;
  for (;;) {
    const key = n ? `${base}:${n}` : base;
    const prior = await repo.changeByIdem(key);
    if (!prior) return key;
    const holds = await repo.holdsForChange(prior.id);
    const stillOpen = holds.some((h) => ['open', 'awaiting_label', 'escalated'].includes(h.state));
    // Stopped or never finished: the same words sent again start a new check
    if (['error', 'needs_input'].includes(prior.status) && !stillOpen) {
      n++;
      continue;
    }
    const recent = Date.now() - Date.parse(String(prior.created_at).replace(' ', 'T') + 'Z') < 10 * 60000;
    if (stillOpen || recent) return key; // duplicate of a live change
    n++;
  }
}

/** The same words again: say on the new request where they are being handled, and let its panel follow the first one. */
async function repeatOf(prior: repo.ChangeRow, requestKey: string): Promise<{ changeId: string; duplicate: boolean }> {
  if (prior.request_key !== requestKey) {
    await repo.addEvent(prior.id, requestKey, 'duplicate', { summary: `${requestKey} sent the same note again; not checked twice` });
    await comment(requestKey, `Same note as ${prior.request_key}. May Contain checks it there, so nothing is held twice.`);
  }
  return { changeId: prior.id, duplicate: true };
}

/**
 * Stage 1 (every door): record the change and enqueue it. Returns the existing change for duplicates. `read`:
 * the fields are already known (a goods-in check copied them from the bag), so the model step is skipped.
 */
export async function intake(requestKey: string, noteIn: string | NoteText, createdBy: string | null, read?: { claim: ChangeClaim; reader: string }): Promise<{ changeId: string; duplicate: boolean }> {
  const { text: note, unread } = typeof noteIn === 'string' ? limitNote({ text: noteIn, unread: [] }) : noteIn;
  // Two requests with nothing readable, or with different unread files, are not the same note
  const idem = await idemKeyFor(note.length < 10 || unread.length ? `${requestKey}\n${note}` : note);
  const existing = await repo.changeByIdem(idem);
  if (existing) return repeatOf(existing, requestKey);
  const id = newId('chg');
  const inserted = await repo.insertChange({ id, request_key: requestKey, idem_key: idem, note_text: note, created_by: createdBy, unread, ...(read ? { claim_json: JSON.stringify(read.claim), result_json: JSON.stringify({ ...EMPTY_RESULT, extraction: { model: read.reader, ms: 0, fallback: false } }) } : {}) });
  if (!inserted) {
    const again = await repo.changeByIdem(idem);
    return repeatOf(again!, requestKey);
  }
  await repo.addEvent(id, requestKey, 'intake', { summary: `Received ${requestKey}`, by: createdBy });
  await changeQueue().push({ body: { changeId: id } });
  return { changeId: id, duplicate: false };
}

const cloudIdCache = perSite<string>();
export async function cloudId(fromContext?: string): Promise<string> {
  if (fromContext) {
    if (cloudIdCache.get() !== fromContext) await kvs.set('site:cloudId', fromContext);
    cloudIdCache.set(fromContext);
    return fromContext;
  }
  const known = cloudIdCache.get() ?? ((await kvs.get('site:cloudId')) as string) ?? '';
  if (known) cloudIdCache.set(known);
  return known;
}

export async function siteUrl(): Promise<string> {
  const cached = (await kvs.get('site:url')) as string | undefined;
  if (cached) return cached;
  const info = await jira('GET', '/rest/api/3/serverInfo');
  await kvs.set('site:url', info.baseUrl);
  return info.baseUrl as string;
}

export interface ChangeResult {
  extraction: { model: string; ms: number; fallback: boolean; error?: string };
  fields: { path: string; value: string; quote: string; span: [number, number] }[];
  dropped: { path: string; value: string; quote: string; why: string }[];
  unclear: string[];
  resolved: { changeIndex: number; ingredientId: string | null; ingredient: string | null; how: string; score?: number }[];
  diff: { added: { allergen: string; hits: RuleHit[] }[]; removed: string[]; unknown: { term: string; reason: string }[] };
  impact: {
    productId: string;
    product: string;
    gtin: string;
    line: string;
    labelVersion: number;
    containsLine: string;
    printJobs: { issueKey: string; status: string; outcome: 'held' | 'passed' | 'already_declared' | 'answered' | 'failed' }[];
  }[];
  passReason?: string;
  /** New allergens or unknown parts on products with no open print job: nothing to hold, but someone should know. */
  unscheduled?: { product: string; allergens: string[]; atPrinter?: string[] }[];
  /** Products that use the changed ingredient but have no current label on file: not checked, so not a pass. */
  unlabelled?: { product: string; printJobs: string[]; message: string }[];
  /** What the check could not cover. While any are left the change waits for a person. */
  gaps?: Gap[];
  /** A person finished the check by hand and said why. */
  handChecked?: { by: string; at: string; reason: string };
  sender?: { address: string; verified: boolean };
  edits?: { path: string; value: string; by: string; at: string }[];
  confirmed?: { by: string; at: string };
}

function toRuleHits(hits: any[], market: string): RuleHit[] {
  return (hits ?? []).map((h) => ({ allergen: h.allergen, allergenLabel: allergenLabel(h.allergen, market), ruleId: h.rule_id, matchedText: h.matched_text, span: h.span, citation: h.citation, custom: h.custom }));
}

/**
 * The note's sender against Settings → trusted supplier domains. Advisory only: an unverified sender
 * still gets checked and held (a hold is the safe side), but the change panel says so.
 */
export async function checkSender(note: string): Promise<{ address: string; verified: boolean } | undefined> {
  const { trustedSupplierDomains } = await getSettings();
  if (!trustedSupplierDomains.length) return undefined;
  const from = note.match(/^From:.*?([A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,}))/im);
  if (!from) return undefined; // portal requests carry no From line; the reporter is a JSM customer
  const domain = from[2].toLowerCase();
  return { address: from[1], verified: trustedSupplierDomains.some((d) => domain === d || domain.endsWith(`.${d}`)) };
}

const EMPTY_RESULT: ChangeResult = { extraction: { model: '', ms: 0, fallback: false }, fields: [], dropped: [], unclear: [], resolved: [], diff: { added: [], removed: [], unknown: [] }, impact: [] };
const unreadGap = (u: string): Gap => ({ code: 'unread', text: `Not read: ${u}. Paste its text below.` });

/** The check is not complete: say what is missing on the request, and wait. Never a pass. */
async function waitForPerson(changeId: string, key: string, stage: string, result: ChangeResult, before = ''): Promise<void> {
  const list = (result.gaps ?? []).map((g) => g.text);
  const again = JSON.stringify(list) === JSON.stringify((repo.safeJson<ChangeResult | null>((await repo.change(changeId))?.result_json, null)?.gaps ?? []).map((g) => g.text));
  await repo.updateChange(changeId, { status: 'needs_input', stage, result_json: JSON.stringify(result) });
  await repo.addEvent(changeId, key, 'needs_input', { summary: `${before}Not fully checked: ${list.join(' ')}` });
  if (!again) await comment(key, `${before}May Contain has not fully checked this request:`, ...list.map((t) => `• ${t}`), 'A coordinator will finish it in the Supplier change panel.');
  await publish(HOLDS_CHANNEL, 'change', [changeId]);
}

/** Model errors worth waiting for: the per-minute token limit is shared across the site, so a burst of notes hits it. */
export const MODEL_RETRIES = 3;
export function retryableModelError(error: string | undefined): boolean {
  return !!error && /too many requests|rate.?limit|429|quota|token limit|overloaded|503|502|500|timed? ?out/i.test(error);
}

/** Stages 2–8 for one change. Safe to re-run: holds are keyed by change + job + allergen. */
export async function processChange(changeId: string, ctx: { cloudId?: string; attempt?: number; reread?: boolean } = {}): Promise<void> {
  const ch = await repo.change(changeId);
  if (!ch) return;
  const key = ch.request_key;
  const before = ch.status;
  let prior = repo.safeJson<ChangeResult | null>(ch.result_json, null);
  const stage = async (s: string, payload: unknown) => {
    await repo.updateChange(changeId, { stage: s, status: 'running' });
    await repo.addEvent(changeId, key, s, payload);
  };
  try {
    // 2 Text
    let note = ch.note_text ?? '';
    let unread = repo.safeJson<string[]>(ch.unread_json ?? null, []) ?? [];
    if (key && (!note || ctx.reread)) {
      // Asked to try again: the request may have been edited, or its attachment replaced
      const [, added] = note.split(PASTED);
      const fresh = await noteFromIssue(key);
      const text = added ? `${fresh.text}${PASTED}${added}` : fresh.text;
      // The request of a goods-in check is its summary line plus the note as we wrote it: unchanged unless edited.
      const asWritten = prior?.extraction?.model === GOODS_IN_READER && norm(text).endsWith(norm(note)) && norm(text).length - norm(note).length < 260;
      if (!asWritten && norm(text) !== norm(note) && prior && (prior.edits?.length || prior.extraction?.model === GOODS_IN_READER)) prior = { ...prior, edits: undefined, confirmed: undefined, extraction: EMPTY_RESULT.extraction };
      if (!asWritten) note = text;
      if (!added) unread = fresh.unread; // pasted text stands in for the files it was pasted for
      await repo.updateChange(changeId, { note_text: note, unread_json: unread.length ? JSON.stringify(unread) : null });
    }
    await stage('text', { summary: `${note.length} characters of note text${unread.length ? `; not read: ${unread.join('; ')}` : ''}` });
    if (note.trim().length < 10) {
      const gaps: Gap[] = [{ code: 'no_text', text: 'There is no text to read in this request.' }, ...unread.map(unreadGap)];
      await waitForPerson(changeId, key, 'text', { ...EMPTY_RESULT, gaps });
      return;
    }
    const sender = await checkSender(note);
    if (sender && !sender.verified) await repo.addEvent(changeId, key, 'sender', { summary: `Unverified sender: ${sender.address} is not on the trusted supplier domains list` });

    // 3 Extract (the only model step) — skipped when a person already fixed the fields
    let claim: ChangeClaim;
    let extraction: ChangeResult['extraction'];
    const fromBag = prior?.extraction?.model === GOODS_IN_READER;
    if (ch.claim_json && prior && (prior.edits?.length || fromBag)) {
      claim = ChangeClaim.parse(JSON.parse(ch.claim_json));
      extraction = prior.extraction;
      if (fromBag) await stage('extract', { summary: 'Fields copied from the label on the bag by the goods-in check; no model was used', changes: claim.changes.length });
    } else {
      const ex = await extract(note);
      const attempt = ctx.attempt ?? 0;
      if (ex.fallback && retryableModelError(ex.error) && attempt < MODEL_RETRIES) {
        // Wait and ask the model again before settling for the pattern reader.
        const delay = 30 * 2 ** attempt;
        await repo.addEvent(changeId, key, 'extract', { summary: `Model busy (${ex.error}); trying again in ${delay} s` });
        await repo.updateChange(changeId, { status: 'queued', stage: 'extract' });
        await changeQueue().push({ body: { changeId, attempt: attempt + 1 }, delayInSeconds: delay });
        return;
      }
      claim = ex.claim;
      extraction = { model: ex.model, ms: ex.ms, fallback: ex.fallback, error: ex.error };
      await stage('extract', { summary: ex.fallback ? `Model unavailable; read with the pattern reader (${ex.error ?? ''})` : `Read by ${ex.model} in ${ex.ms} ms`, changes: claim.changes.length });
    }

    // 3b Breakdown given in a later sentence
    const completed = fromBag ? { claim, filled: [] } : completeClaim(claim, note);
    if (completed.filled.length) {
      claim = completed.claim;
      await repo.addEvent(changeId, key, 'complete', { summary: `Breakdown taken from the note: ${completed.filled.join('; ')}` });
    }

    // 4 Verify quotes
    const checked = verifyClaim(claim, note);
    await repo.updateChange(changeId, { claim_json: JSON.stringify(checked.claim) });
    await stage('verify', { summary: `${checked.fields.length} fields quoted, ${checked.dropped.length} dropped`, dropped: checked.dropped });

    // 5 Resolve
    const ingredients = await repo.allIngredients();
    const resolved: Resolved[] = resolveChanges(checked.claim, ingredients);
    await stage('resolve', { summary: resolved.map((r) => (r.ingredient ? `${r.ingredient.item_code} ${r.ingredient.name} (${r.how})` : 'no ingredient matched')).join('; ') || 'nothing to resolve' });

    // 6 + 7 Diff and impact
    const manifest = await loadManifest().catch(() => null);
    const opts = await ruleOptions();
    const market = opts.market ?? 'US';
    const settings = await getSettings();
    const result: ChangeResult = {
      extraction,
      sender,
      fields: checked.fields,
      dropped: checked.dropped,
      unclear: checked.claim.unclear,
      resolved: resolved.map((r) => ({ changeIndex: r.changeIndex, ingredientId: r.ingredient?.id ?? null, ingredient: r.ingredient ? `${r.ingredient.name} (${r.ingredient.item_code})` : null, how: r.how, score: r.score })),
      diff: { added: [], removed: [], unknown: [] },
      impact: [],
      edits: prior?.edits,
      confirmed: prior?.confirmed,
    };
    const supplierName = checked.claim.supplier?.value ?? '';
    const placed: PlacedHold[] = [];
    const failed: string[] = []; // jobs whose hold could not be written
    const atPrinterNow: (() => Promise<void>)[] = [];
    const passed: string[] = [];
    const pending: { product_id: string; allergen: string }[] = [];

    for (const r of resolved) {
      if (!r.ingredient) continue;
      const applied = applyChange(r.ingredient, r.change);
      const products = await repo.productsUsing(r.ingredient.id);
      for (const p of products) {
        const label = await repo.currentLabel(p.id);
        if (!label) {
          // Nothing to compare with: say so, and do not count it as a pass.
          if (!(result.unlabelled ??= []).some((x) => x.product === p.name)) {
            const jobs = (await repo.openPrintJobs(p.id)).map((j) => j.issue_key);
            const message = noLabelMessage(p.name);
            result.unlabelled.push({ product: p.name, printJobs: jobs, message });
            await repo.addEvent(changeId, key, 'no_label', { summary: message, productId: p.id, printJobs: jobs });
          }
          continue;
        }
        const recipe = await repo.recipeIngredients(p.recipe_id);
        const idx = recipe.findIndex((i) => i.id === r.ingredient!.id);
        if (idx < 0) continue;
        const v = evaluateProduct(recipe.map((i) => i.label_text), idx, applied, label, opts);
        for (const a of v.newAllergens.concat(v.alreadyDeclared)) {
          if (!result.diff.added.find((x) => x.allergen === a)) result.diff.added.push({ allergen: a, hits: toRuleHits(v.hitsByAllergen[a], market) });
        }
        for (const a of v.removedAllergens) if (!result.diff.removed.includes(a)) result.diff.removed.push(a);
        for (const u of v.unknowns) if (!result.diff.unknown.find((x) => x.term === u.term)) result.diff.unknown.push({ term: u.term, reason: u.reason });

        const holdAllergens: { allergen: string; kind: 'allergen' | 'unknown'; hits: RuleHit[]; term?: string }[] = [
          ...v.newAllergens.map((a) => ({ allergen: a as string, kind: 'allergen' as const, hits: toRuleHits(v.hitsByAllergen[a], market) })),
          ...v.unknowns.map((u) => ({ allergen: '?', kind: 'unknown' as const, hits: [] as RuleHit[], term: u.term })),
        ];
        if (r.how === 'fuzzy' && !result.confirmed) holdAllergens.push({ allergen: '?', kind: 'unknown', hits: [], term: `${r.ingredient.name} (please confirm this is the right item)` });
        const impactRow: ChangeResult['impact'][number] = { productId: p.id, product: p.name, gtin: p.gtin, line: p.line, labelVersion: label.version, containsLine: label.contains_line, printJobs: [] };
        const questions: Question[] = holdAllergens.map((h) => {
          const evidence: Evidence & Record<string, unknown> = {
            quote: quoteFor(r.change, [...h.hits.map((x) => x.matchedText), h.term ?? ''], applied.quote),
            oldIngredient: r.change.old_ingredient?.value ?? r.ingredient!.name,
            newIngredient: r.change.new_ingredient?.value ?? r.change.new_sub_ingredients?.map((s) => s.value).join(', '),
            supplier: supplierName || r.ingredient!.supplier_name,
            requestKey: key,
            hits: h.hits,
            term: h.term,
            summary: applied.summary,
            ingredientBefore: v.ingredientBefore,
            ingredientAfter: v.ingredientAfter,
            recipeBefore: v.recipeBefore,
            recipeAfter: v.recipeAfter,
            proposedContainsLine: v.proposedContainsLine,
            proposedIngredients: v.proposedIngredients,
            declared: v.declared,
            newSpecies: v.newSpecies?.[h.allergen as AllergenId],
            labelVersionId: label.id,
            ingredientId: r.ingredient!.id,
            change: r.change, // so a label fix can put every open change into one recipe
            supplierEmail: r.ingredient!.supplier_code,
          };
          return { changeId, requestKey: key, allergen: h.allergen === '?' ? unknownKeyFor(h.term ?? '') : h.allergen, kind: h.kind, market, evidence };
        });
        // The questions go on the product before the jobs are read: a job added at this moment either is in
        // the list below or finds them there (src/pipeline/hold.ts).
        for (const q of questions) {
          await repo.savePending({ change_id: changeId, request_key: key, product_id: p.id, allergen: q.allergen, kind: q.kind, market, evidence_json: JSON.stringify(q.evidence) });
          pending.push({ product_id: p.id, allergen: q.allergen });
        }
        const jobs = await repo.openPrintJobs(p.id);

        if (questions.length) {
          const atPrinter = await repo.jobsAtPrinter(p.id);
          if (!jobs.length || atPrinter.length) {
            const names = [...new Set(holdAllergens.map((h) => (h.kind === 'unknown' ? `unknown part "${h.term}"` : `${allergenLabel(h.allergen, market)}${speciesList(v.newSpecies?.[h.allergen as AllergenId])}`)))];
            const row = (result.unscheduled ??= []).find((x) => x.product === p.name);
            if (row) row.allergens = [...new Set([...row.allergens, ...names])];
            else result.unscheduled.push({ product: p.name, allergens: names, ...(atPrinter.length ? { atPrinter: atPrinter.map((j) => j.issue_key) } : {}) });
          }
          for (const job of atPrinter) {
            // Jira can no longer stop this one: say so on the job and tell whoever can ring the printer.
            atPrinterNow.push(async () => {
              const what = questionNames(questions);
              const said = [...new Set(questions.map((q) => q.evidence.quote))].join('" and "');
              await comment(job.issue_key, `Already sent to print: May Contain cannot hold this job. Supplier note ${key} adds ${what} to ${p.name}, and label v${label.version} does not declare it. Stop the print run and check before these labels are used.`, `Supplier note ${key}: "${said}"`);
              await notify(job.issue_key, [label.owner_account || settings.backupOwners[p.line] || settings.defaultBackup || manifest?.ownerAccountId || ''], `Stop the print run: ${p.name} (${job.issue_key})`, `${job.issue_key} was already sent to print. A supplier change adds ${what} to ${p.name}, and label v${label.version} does not declare it.\nSupplier note ${key}: "${said}"`);
            });
          }
        }
        for (const job of jobs) {
          if (!questions.length) {
            impactRow.printJobs.push({ issueKey: job.issue_key, status: job.status, outcome: v.alreadyDeclared.length ? 'already_declared' : 'passed' });
            passed.push(job.issue_key);
            continue;
          }
          // 8 Act, first half: stop every job before telling anyone. One job that fails must not cost the others.
          try {
            const h = await placeHold(job, p, label, questions, { cloudId: await cloudId(ctx.cloudId), impersonate: ch.created_by });
            placed.push(h);
            impactRow.printJobs.push({ issueKey: job.issue_key, status: h.open ? 'On hold' : job.status, outcome: h.open ? 'held' : 'answered' });
          } catch (e) {
            console.error('hold failed', job.issue_key, e);
            if (!failed.includes(job.issue_key)) failed.push(job.issue_key);
            impactRow.printJobs.push({ issueKey: job.issue_key, status: job.status, outcome: 'failed' });
          }
        }
        result.impact.push(impactRow);
      }
    }

    if (!failed.length) await repo.dropStalePending(changeId, pending); // a corrected read may no longer raise some of them

    // Second half: status, owner, comments and notifications. The jobs are already blocked, so a failure here is
    // recorded and does not undo anything.
    const tell = async (what: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (e: any) {
        console.error('could not tell', what, e);
        await repo.addEvent(changeId, key, 'notify_error', { summary: `${what} is blocked, but the status, comment or notification failed: ${redactIds(String(e?.message ?? e)).slice(0, 200)}` });
      }
    };
    for (const h of placed) await tell(h.job.issue_key, () => announceHold(h));
    for (const fn of atPrinterNow) await tell('A job already at the printer', fn);

    // Outcome
    const holdsOpened = placed.flatMap((h) => h.opened);
    const held = result.impact.some((i) => i.printJobs.some((j) => j.outcome === 'held'));
    if (holdsOpened.length) await publish(HOLDS_CHANNEL, 'hold-opened', holdsOpened);
    if (failed.length) {
      await repo.updateChange(changeId, { result_json: JSON.stringify(result) });
      throw new Error(`Could not hold ${failed.join(', ')}. ${placed.length ? 'The other jobs are held. ' : ''}Stop ${failed.length > 1 ? 'these jobs' : 'this job'} by hand, then retry this change`);
    }
    const gaps: Gap[] = [
      ...readingGaps(resolved, checked.dropped, { simpleReader: extraction.fallback, confirmed: !!(result.confirmed || result.edits?.length) }),
      ...unread.map(unreadGap),
      ...(result.unlabelled ?? []).map((u): Gap => ({ code: 'no_label', text: u.message })),
    ];
    if (!checked.claim.changes.length) gaps.unshift({ code: 'nothing_new', text: 'No ingredient change was found in this note. If there is one, add its words below.' });
    if (gaps.length) {
      result.gaps = gaps;
      await waitForPerson(changeId, key, 'impact', result, held ? `${placed.filter((h) => h.open).length} print job(s) are on hold. ` : '');
      return;
    }
    if (!held) {
      const r0 = resolved.find((r) => r.ingredient);
      const answered = result.impact.some((i) => i.printJobs.some((j) => j.outcome === 'answered'));
      const a0 = r0 ? applyChange(r0.ingredient!, r0.change) : null;
      const summary = a0?.summary ?? 'no ingredient changes';
      const named = a0?.stated ? analyze(a0.stated, opts).allergens : [];
      const onFile = !!a0 && named.length > 0 && named.every((x) => analyze(a0.before, opts).allergens.includes(x));
      const addedDeclared = result.diff.added.map((a) => allergenLabel(a.allergen, market));
      result.passReason = result.unscheduled?.length
        ? `No print job is waiting for the affected products, so nothing is held yet. New on the label: ${result.unscheduled.map((u) => `${u.allergens.join(', ')} on ${u.product}${u.atPrinter?.length ? ` (${u.atPrinter.join(', ')} already sent to print: stop it by hand)` : ''}`).join('; ')} (${summary}). Update these labels; a print job added before that is held`
        : answered
          ? `Every question from this note already has an answer (${summary})`
          : addedDeclared.length
          ? `Already declared: ${addedDeclared.join(', ')} (${summary})`
          : onFile && result.impact.length
          ? `Nothing new: the recipe on file already has ${named.map((x) => allergenLabel(x, market)).join(', ')} from this ingredient, and the labels declare it (${summary})`
          : `No allergen change: ${summary}`;
      for (const k of [...new Set(passed)]) {
        const open = (await repo.holdsForIssue(k)).some((h) => ['open', 'escalated', 'awaiting_label'].includes(h.state));
        await comment(k, `May Contain checked supplier note ${key}: ${result.passReason}. ${open ? 'It adds no question to this job; the one already open stays.' : 'Nothing is held.'}`);
      }
      await comment(key, `Checked by May Contain: ${result.passReason}. No label print job was held.`);
    }
    await repo.updateChange(changeId, { status: held ? 'held' : 'passed', stage: 'act', result_json: JSON.stringify(result) });
    await repo.addEvent(changeId, key, 'act', { summary: held ? (holdsOpened.length ? `${holdsOpened.length} question(s) opened` : 'Its questions are already open') : result.passReason, holds: holdsOpened });
    if (!holdsOpened.length) await publish(HOLDS_CHANNEL, held ? 'change' : 'pass', [changeId]);
  } catch (e: any) {
    console.error('processChange failed', changeId, e);
    const why = redactIds(String(e?.message ?? e)).slice(0, 500);
    await repo.updateChange(changeId, { status: 'error' });
    await repo.addEvent(changeId, key, 'error', { summary: why });
    // Once per request, not once per retry
    if (before !== 'error') await comment(key, `May Contain could not finish checking this request: ${why}. Retry it in the Supplier change panel.`).catch(() => undefined);
    await publish(HOLDS_CHANNEL, 'change', [changeId]);
    throw e;
  }
}
