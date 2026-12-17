// Putting a print job on hold, and the catch-up that makes a question outlive the jobs of the day.
//
// A supplier change is checked once, against the print jobs open at that moment. The label it makes wrong stays
// wrong until it is replaced, so every question is also kept on the product (the pending_question table). When a
// print job is added, linked or re-opened later, catchUpPrintJob asks it whatever the product still carries.
import { analyze, declarationText, declaresByEmphasis, namesSpecies, parseContainsLine, type AllergenId, type AnalyzeOptions, type Market } from '@may-contain/rules';
import * as repo from '../db/repo';
import { newId } from '../db/sql';
import { isFilmProduct } from '../shared/catalog';
import { unprinted } from '../shared/jobStatus';
import { getSettings, ruleOptions } from '../settings';
import { loadManifest } from '../demo/manifest';
import { pickOwner } from '../graph/teamwork';
import { syncHoldProperty, transitionTo, comment, notify, assign, person } from '../jira/holds';
import { publish, HOLDS_CHANNEL } from '../realtime';
import { allergenLabel, speciesList } from './evaluate';
import { norm } from './verify';

/** One question for a print job: which change raised it, about what, and the evidence to show. */
export interface Question {
  changeId: string;
  requestKey: string;
  allergen: string; // the hold key: an allergen id, or "?term" for an unknown part
  kind: 'allergen' | 'unknown';
  market: string;
  evidence: Record<string, any>;
}

const nameOf = (q: Question) => (q.kind === 'unknown' ? `unknown part "${q.evidence.term ?? '?'}"` : `${allergenLabel(q.allergen, q.market)}${speciesList(q.evidence.newSpecies)}`);
export const questionNames = (qs: Question[]) => [...new Set(qs.map(nameOf))].join(', ');

/** The hold key of an unknown part: "?" and its words, shortened with a checksum so two long names stay apart. */
export function unknownKeyFor(term: string): string {
  const t = norm(term);
  if (t.length <= 28) return `?${t}`;
  let h = 0;
  for (const ch of t) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return `?${t.slice(0, 20)}~${h.toString(36).slice(0, 7)}`;
}

const sameEvidence = (a: any, b: any) => ['quote', 'ingredientAfter', 'term', 'ingredientId'].every((k) => (a?.[k] ?? '') === (b?.[k] ?? ''));

interface HoldContext {
  cloudId: string;
  impersonate?: string | null;
  late?: boolean;
}

export interface PlacedHold {
  job: repo.PrintJobRow;
  p: repo.ProductRow;
  label: repo.LabelRow;
  owner: Awaited<ReturnType<typeof pickOwner>>;
  opened: string[]; // hold ids opened or opened again
  asked: Question[]; // the questions behind them
  open: number; // questions open on the job now
  late: boolean;
}

/** The one person a question about this label goes to, and why. The hold drill asks the same person. */
export async function whoIsAsked(p: repo.ProductRow, label: repo.LabelRow, job: repo.PrintJobRow | null, ctx: HoldContext): ReturnType<typeof pickOwner> {
  const settings = await getSettings();
  const manifest = await loadManifest().catch(() => null);
  return pickOwner({
    labelOwner: label.owner_account,
    labelVersion: label.version,
    product: p.name,
    line: p.line,
    issueKeys: [...(job ? [job.issue_key] : []), ...(label.issue_key ? [label.issue_key] : [])],
    issueIds: job?.issue_id ? [job.issue_id] : [],
    cloudId: ctx.cloudId,
    impersonate: ctx.impersonate,
    lineBackup: settings.backupOwners[p.line],
    defaultBackup: settings.defaultBackup,
    setupAdmin: manifest?.ownerAccountId,
  }).catch((e) => {
    // Finding a person must never stop the hold
    console.error('owner lookup failed', p.name, e);
    const accountId = label.owner_account || settings.backupOwners[p.line] || settings.defaultBackup || manifest?.ownerAccountId || '';
    return { accountId, reason: accountId ? 'Owner or backup on file (the contributor lookup failed)' : 'No owner found: set a backup in Settings. Until then any Jira admin can answer it', how: accountId ? 'default_backup' : 'none' } as Awaited<ReturnType<typeof pickOwner>>;
  });
}

/**
 * First half of a hold, the part that stops the print: one owner, the hold rows, then the property the
 * validator reads. Safe to repeat: a hold is keyed by change + job + allergen. A repeat with the same evidence
 * leaves an answered question answered; when the reading was corrected, the question is asked again.
 */
export async function placeHold(job: repo.PrintJobRow, p: repo.ProductRow, label: repo.LabelRow, questions: Question[], ctx: HoldContext): Promise<PlacedHold> {
  const owner = await whoIsAsked(p, label, job, ctx);
  const opened: string[] = [];
  const asked: Question[] = [];
  for (const q of questions) {
    const id = newId('hold');
    const evidence = JSON.stringify({ ...q.evidence, candidates: owner.candidates?.slice(0, 5), ownerHow: owner.how });
    const created = await repo.insertHold({ id, change_id: q.changeId, issue_key: job.issue_key, product_id: p.id, allergen: q.allergen, kind: q.kind, market: q.market, evidence_json: evidence, owner_account: owner.accountId, owner_reason: owner.reason, state: 'open' });
    if (created) {
      opened.push(id);
      asked.push(q);
      continue;
    }
    const prior = await repo.holdFor(q.changeId, job.issue_key, q.allergen);
    if (!prior) continue;
    const same = sameEvidence(repo.safeJson<any>(prior.evidence_json, {}), q.evidence);
    if (same && prior.state !== 'closed') continue;
    await repo.setHoldEvidence(prior.id, evidence);
    if (prior.state === 'open' || prior.state === 'escalated') continue; // still being asked, now with the corrected words
    await repo.updateHold(prior.id, { state: 'open', reopened: true });
    opened.push(prior.id);
    asked.push(q);
  }
  const { open } = await syncHoldProperty(job.issue_key); // the validator reads this: written before anything else
  return { job, p, label, owner, opened, asked, open, late: !!ctx.late };
}

/** Second half: the status, then who is asked and why. Says nothing when nothing new was asked. */
export async function announceHold({ job, p, label, owner, asked, open, late }: PlacedHold): Promise<void> {
  if (open && job.status !== 'On hold' && (await transitionTo(job.issue_key, 'On hold'))) await repo.setPrintJob(job.issue_key, { status: 'On hold' });
  if (!asked.length) return;
  if (owner.accountId) await assign(job.issue_key, owner.accountId);
  const who = await person(owner.accountId);
  const what = questionNames(asked);
  const notes = [...new Map(asked.map((q) => [q.requestKey, q])).values()];
  await comment(
    job.issue_key,
    `May Contain put this print job on hold: ${what}.`,
    ...(late ? [`The supplier change came before this print job. ${p.name} still prints label v${label.version}, which does not declare it.`] : []),
    ...notes.map((q) => `Supplier note ${q.requestKey}: "${q.evidence.quote ?? ''}"`),
    owner.accountId ? `Asking ${who.displayName}: ${owner.reason}. Answer in the May Contain panel on this job.` : `${owner.reason}. Answer in the May Contain panel on this job.`,
  );
  if (isFilmProduct(p.id)) return;
  await notify(
    job.issue_key,
    [owner.accountId],
    `Allergen question on ${p.name} (${job.issue_key})`,
    `A supplier change adds ${what} to ${p.name}, and the printed label does not declare it.\n${notes.map((q) => `Supplier note ${q.requestKey}: "${q.evidence.quote ?? ''}"`).join('\n')}\nYou were chosen because: ${owner.reason}.\nAnswer in the May Contain panel on ${job.issue_key}.`,
  );
}

/** True when a newer label than the one the question was raised on now declares the allergen. */
export function labelSettles(q: Pick<Question, 'allergen' | 'kind' | 'evidence'>, label: Pick<repo.LabelRow, 'id' | 'ingredients_text' | 'contains_line'> | null, opts: AnalyzeOptions & { market: Market }): boolean {
  if (!label || label.id === q.evidence.labelVersionId || q.kind === 'unknown') return false;
  const declared: AllergenId[] = declaresByEmphasis(opts.market) ? analyze(label.ingredients_text ?? '', opts).allergens : parseContainsLine(label.contains_line ?? '', opts.market);
  if (!declared.includes(q.allergen as AllergenId)) return false;
  // A member of a group (the nut, in the US the fish) has to be named itself.
  const text = declaresByEmphasis(opts.market) ? (label.ingredients_text ?? '') : declarationText(label.contains_line ?? '');
  return ((q.evidence.newSpecies as string[] | undefined) ?? []).every((s) => namesSpecies(text, q.allergen as AllergenId, s, opts));
}

/** The questions a product still carries against its current label. */
export async function openQuestions(productId: string, label: repo.LabelRow | null): Promise<Question[]> {
  const rows = await repo.unsettledPending(productId);
  if (!rows.length) return [];
  const opts = await ruleOptions();
  return rows
    .map((r) => ({ changeId: r.change_id, requestKey: r.request_key, allergen: r.allergen, kind: r.kind as Question['kind'], market: r.market, evidence: repo.safeJson<any>(r.evidence_json, {}) }))
    .filter((q) => !labelSettles(q, label, { ...opts, market: (q.market || opts.market || 'US') as Market }));
}

/**
 * A print job was added, linked or re-opened: hold it when its product still carries a question. Returns the
 * number of questions opened. Writes the (empty) hold property otherwise, so the job counts as checked.
 */
export async function catchUpPrintJob(issueKey: string, cloudId = ''): Promise<number> {
  const job = await repo.printJob(issueKey);
  if (!job || !unprinted(job.status)) return 0;
  const p = await repo.product(job.product_id);
  const label = p ? await repo.currentLabel(p.id) : null;
  const qs = p && label ? await openQuestions(p.id, label) : [];
  if (!p || !label || !qs.length) {
    await syncHoldProperty(issueKey);
    return 0;
  }
  const placed = await placeHold(job, p, label, qs, { cloudId, late: true });
  await announceHold(placed);
  if (placed.opened.length) await publish(HOLDS_CHANNEL, 'hold-opened', placed.opened);
  return placed.opened.length;
}
