// The change pipeline (stages 2–8). Runs in the mc-change queue consumer (900 s).
// Every stage writes a change_event row so the change panel can replay what happened.
import { isFilmProduct } from '../shared/catalog';
import { Queue } from '@forge/events';
import { kvs } from '@forge/kvs';
import * as repo from '../db/repo';
import { newId } from '../db/sql';
import { extract, redactIds } from '../llm/extract';
import { ChangeClaim } from '../llm/schema';
import { verifyClaim, norm } from './verify';
import { completeClaim } from './complete';
import { resolveChanges, applyChange, evaluateProduct, allergenLabel, type Resolved } from './evaluate';
import { ruleOptions, getSettings } from '../settings';
import { syncHoldProperty, transitionTo, comment, notify, assign, person, adfToText } from '../jira/holds';
import { jira, enc } from '../jira/client';
import { pickOwner } from '../graph/teamwork';
import { loadManifest } from '../demo/manifest';
import { pdfText, pdfBytes, PDF_MAX_BYTES, PDF_MAX_PAGES } from './pdf';
import { publish, HOLDS_CHANNEL } from '../realtime';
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
    const recent = Date.now() - Date.parse(String(prior.created_at).replace(' ', 'T') + 'Z') < 10 * 60000;
    if (stillOpen || recent) return key; // duplicate of a live change
    n++;
  }
}

/** Stage 1 (both doors): record the change and enqueue it. Returns the existing change for duplicates. */
export async function intake(requestKey: string, note: string, createdBy: string | null): Promise<{ changeId: string; duplicate: boolean }> {
  const idem = await idemKeyFor(note);
  const existing = await repo.changeByIdem(idem);
  if (existing) return { changeId: existing.id, duplicate: true };
  const id = newId('chg');
  const inserted = await repo.insertChange({ id, request_key: requestKey, idem_key: idem, note_text: note, created_by: createdBy });
  if (!inserted) {
    const again = await repo.changeByIdem(idem);
    return { changeId: again!.id, duplicate: true };
  }
  await repo.addEvent(id, requestKey, 'intake', { summary: `Received ${requestKey}`, by: createdBy });
  await changeQueue().push({ body: { changeId: id } });
  return { changeId: id, duplicate: false };
}

/** Read the note text from a request: description plus text attachments. */
export async function noteFromIssue(issueKey: string): Promise<string> {
  const issue = await jira('GET', `/rest/api/3/issue/${enc(issueKey)}?fields=summary,description,attachment`);
  const parts = [issue.fields?.summary ?? '', adfToText(issue.fields?.description)];
  for (const a of issue.fields?.attachment ?? []) {
    if (/^text\//.test(a.mimeType) && a.size < 200000) {
      try {
        parts.push(await jira('GET', `/rest/api/3/attachment/content/${a.id}`));
      } catch {
        parts.push(`[Couldn't read the attachment ${a.filename}]`);
      }
    } else if (a.mimeType === 'application/pdf' || /\.pdf$/i.test(a.filename ?? '')) {
      if (a.size > PDF_MAX_BYTES) {
        parts.push(`[PDF ${a.filename} is over 5 MB and was not read. Paste its text in the change panel.]`);
        continue;
      }
      try {
        const pdf = await pdfText(await pdfBytes(a.id));
        if (pdf.text) parts.push(`--- ${a.filename} ---\n${pdf.text}${pdf.truncated ? `\n[Only the first ${PDF_MAX_PAGES} of ${pdf.pages} pages were read.]` : ''}`);
        else parts.push(`[PDF ${a.filename} has no text layer (a scan?). Paste its text in the change panel.]`);
      } catch {
        parts.push(`[Couldn't read the PDF ${a.filename}. Paste its text in the change panel.]`);
      }
    }
  }
  return parts.filter(Boolean).join('\n').trim();
}

let cloudIdCache = '';
export async function cloudId(fromContext?: string): Promise<string> {
  if (fromContext) {
    cloudIdCache = fromContext;
    await kvs.set('site:cloudId', fromContext);
  }
  if (!cloudIdCache) cloudIdCache = ((await kvs.get('site:cloudId')) as string) ?? '';
  return cloudIdCache;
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
    printJobs: { issueKey: string; status: string; outcome: 'held' | 'passed' | 'already_declared' }[];
  }[];
  passReason?: string;
  /** New allergens or unknown parts on products with no open print job: nothing to hold, but someone should know. */
  unscheduled?: { product: string; allergens: string[] }[];
  /** Products that use the changed ingredient but have no current label on file: not checked, so not a pass. */
  unlabelled?: { product: string; printJobs: string[]; message: string }[];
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

/** Stages 2–8 for one change. Safe to re-run: holds are keyed by change + job + allergen. */
/** Model errors worth waiting for: the per-minute token limit is shared across the site, so a burst of notes hits it. */
export const MODEL_RETRIES = 3;
export function retryableModelError(error: string | undefined): boolean {
  return !!error && /too many requests|rate.?limit|429|quota|token limit|overloaded|503|502|500|timed? ?out/i.test(error);
}

export async function processChange(changeId: string, ctx: { cloudId?: string; attempt?: number } = {}): Promise<void> {
  const ch = await repo.change(changeId);
  if (!ch) return;
  const key = ch.request_key;
  const stage = async (s: string, payload: unknown) => {
    await repo.updateChange(changeId, { stage: s, status: 'running' });
    await repo.addEvent(changeId, key, s, payload);
  };
  try {
    // 2 Text
    let note = ch.note_text;
    if (!note && key) note = await noteFromIssue(key);
    await repo.updateChange(changeId, { note_text: note });
    await stage('text', { summary: `${note.length} characters of note text` });
    const sender = await checkSender(note);
    if (sender && !sender.verified) await repo.addEvent(changeId, key, 'sender', { summary: `Unverified sender: ${sender.address} is not on the trusted supplier domains list` });

    // 3 Extract (the only model step) — skipped when a person already fixed the fields
    const prior = repo.safeJson<ChangeResult | null>(ch.result_json, null);
    let claim: ChangeClaim;
    let extraction: ChangeResult['extraction'];
    if (ch.claim_json && prior?.edits?.length) {
      claim = ChangeClaim.parse(JSON.parse(ch.claim_json));
      extraction = prior.extraction;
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
    const completed = completeClaim(claim, note);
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
    const holdsOpened: string[] = [];
    const passed: string[] = [];
    let anyResolved = false;

    for (const r of resolved) {
      if (!r.ingredient) continue;
      anyResolved = true;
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

        const jobs = await repo.openPrintJobs(p.id);
        const holdAllergens: { allergen: string; kind: 'allergen' | 'unknown'; hits: RuleHit[]; term?: string }[] = [
          ...v.newAllergens.map((a) => ({ allergen: a as string, kind: 'allergen' as const, hits: toRuleHits(v.hitsByAllergen[a], market) })),
          ...v.unknowns.map((u) => ({ allergen: '?', kind: 'unknown' as const, hits: [] as RuleHit[], term: u.term })),
        ];
        if (r.how === 'fuzzy' && !result.confirmed) holdAllergens.push({ allergen: '?', kind: 'unknown', hits: [], term: `${r.ingredient.name} (please confirm this is the right item)` });
        const impactRow: ChangeResult['impact'][number] = { productId: p.id, product: p.name, gtin: p.gtin, line: p.line, labelVersion: label.version, containsLine: label.contains_line, printJobs: [] };

        if (!jobs.length && holdAllergens.length) {
          const names = [...new Set(holdAllergens.map((h) => (h.kind === 'unknown' ? `unknown part "${h.term}"` : allergenLabel(h.allergen, market))))];
          const row = (result.unscheduled ??= []).find((x) => x.product === p.name);
          if (row) row.allergens = [...new Set([...row.allergens, ...names])];
          else result.unscheduled.push({ product: p.name, allergens: names });
        }
        for (const job of jobs) {
          if (!holdAllergens.length) {
            impactRow.printJobs.push({ issueKey: job.issue_key, status: job.status, outcome: v.alreadyDeclared.length ? 'already_declared' : 'passed' });
            passed.push(job.issue_key);
            continue;
          }
          // 8 Act: one owner, hold rows, property first, then status, comment, notification
          const owner = await pickOwner({
            labelOwner: label.owner_account,
            labelVersion: label.version,
            product: p.name,
            line: p.line,
            issueKeys: [job.issue_key, ...(label.issue_key ? [label.issue_key] : [])],
            issueIds: [job.issue_id].filter(Boolean),
            cloudId: await cloudId(ctx.cloudId),
            impersonate: ch.created_by,
            lineBackup: settings.backupOwners[p.line],
            defaultBackup: settings.defaultBackup,
            setupAdmin: manifest?.ownerAccountId,
          });
          for (const h of holdAllergens) {
            const evidence: Evidence & Record<string, unknown> = {
              quote: applied.quote,
              oldIngredient: r.change.old_ingredient?.value ?? r.ingredient.name,
              newIngredient: r.change.new_ingredient?.value ?? r.change.new_sub_ingredients?.map((s) => s.value).join(', '),
              supplier: supplierName || r.ingredient.supplier_name,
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
              newSpecies: h.allergen === 'tree_nut' ? v.newSpecies : undefined,
              labelVersionId: label.id,
              ingredientId: r.ingredient.id,
              supplierEmail: r.ingredient.supplier_code,
              candidates: owner.candidates?.slice(0, 5),
              ownerHow: owner.how,
            };
            const id = newId('hold');
            const created = await repo.insertHold({ id, change_id: changeId, issue_key: job.issue_key, product_id: p.id, allergen: h.allergen === '?' ? `?${norm(h.term ?? '').slice(0, 28)}` : h.allergen, kind: h.kind, market, evidence_json: JSON.stringify(evidence), owner_account: owner.accountId, owner_reason: owner.reason, state: 'open' });
            if (created) holdsOpened.push(id);
          }
          await syncHoldProperty(job.issue_key); // the validator reads this: written before anything else
          if (job.status !== 'On hold' && (await transitionTo(job.issue_key, 'On hold'))) await repo.setPrintJob(job.issue_key, { status: 'On hold' });
          if (owner.accountId) await assign(job.issue_key, owner.accountId);
          const who = await person(owner.accountId);
          const what = holdAllergens.map((h) => (h.kind === 'unknown' ? `unknown part "${h.term}"` : allergenLabel(h.allergen, market))).join(', ');
          await comment(
            job.issue_key,
            `May Contain put this print job on hold: ${what}.`,
            `Supplier note ${key}: "${applied.quote}"`,
            owner.accountId ? `Asking ${who.displayName}: ${owner.reason}. Answer in the May Contain panel on this job.` : `${owner.reason}. Answer in the May Contain panel on this job.`,
          );
          if (!isFilmProduct(p.id)) await notify(job.issue_key, [owner.accountId], `Allergen question on ${p.name} (${job.issue_key})`, `A supplier change adds ${what} to ${p.name}, and the printed label does not declare it.\nSupplier note ${key}: "${applied.quote}"\nYou were chosen because: ${owner.reason}.\nAnswer in the May Contain panel on ${job.issue_key}.`);
          impactRow.printJobs.push({ issueKey: job.issue_key, status: 'On hold', outcome: 'held' });
        }
        result.impact.push(impactRow);
      }
    }

    // Outcome
    const held = holdsOpened.length > 0 || result.impact.some((i) => i.printJobs.some((j) => j.outcome === 'held'));
    if (result.unlabelled?.length) {
      await comment(key, `May Contain could not check every product: ${result.unlabelled.map((u) => u.message).join(' ')}`);
      if (!held) {
        // Not a clean pass: a product that uses this ingredient was never compared with a label.
        await repo.updateChange(changeId, { status: 'needs_input', stage: 'impact', result_json: JSON.stringify(result) });
        await repo.addEvent(changeId, key, 'needs_input', { summary: `Not checked: ${result.unlabelled.map((u) => u.message).join(' ')} Then retry this change.` });
        await publish(HOLDS_CHANNEL, 'change', [changeId]);
        return;
      }
    }
    if (!anyResolved && !checked.claim.changes.some((c) => c.kind === 'no_change')) {
      await repo.updateChange(changeId, { status: 'needs_input', stage: 'resolve', result_json: JSON.stringify(result) });
      await repo.addEvent(changeId, key, 'needs_input', { summary: 'No known ingredient matched. Fix the item code or ingredient in the change panel.' });
      await comment(key, 'May Contain could not match this note to a known ingredient. A coordinator will confirm the item in the Supplier change panel.');
      await publish(HOLDS_CHANNEL, 'change', [changeId]);
      return;
    }
    if (!held) {
      const r0 = resolved.find((r) => r.ingredient);
      const summary = r0 ? applyChange(r0.ingredient!, r0.change).summary : 'no ingredient changes';
      const addedDeclared = result.diff.added.map((a) => allergenLabel(a.allergen, market));
      result.passReason = result.unscheduled?.length
        ? `No print job is scheduled for the affected products, so nothing is held. New on the label: ${result.unscheduled.map((u) => `${u.allergens.join(', ')} on ${u.product}`).join('; ')} (${summary}). Update these labels before their next print run`
        : addedDeclared.length
          ? `Already declared: ${addedDeclared.join(', ')} (${summary})`
          : `No allergen change: ${summary}`;
      for (const k of [...new Set(passed)]) await comment(k, `May Contain checked supplier note ${key}: ${result.passReason}. Nothing is held.`);
      await comment(key, `Checked by May Contain: ${result.passReason}. No label print job was held.`);
    }
    await repo.updateChange(changeId, { status: held ? 'held' : 'passed', stage: 'act', result_json: JSON.stringify(result) });
    await repo.addEvent(changeId, key, 'act', { summary: held ? `${holdsOpened.length} question(s) opened` : result.passReason, holds: holdsOpened });
    await publish(HOLDS_CHANNEL, held ? 'hold-opened' : 'pass', held ? holdsOpened : [changeId]);
  } catch (e: any) {
    console.error('processChange failed', changeId, e);
    await repo.updateChange(changeId, { status: 'error' });
    await repo.addEvent(changeId, key, 'error', { summary: redactIds(String(e?.message ?? e)).slice(0, 500) });
    await publish(HOLDS_CHANNEL, 'change', [changeId]);
    throw e;
  }
}
