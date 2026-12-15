// Putting a print job on hold, and the catch-up that makes a question outlive the jobs of the day.
//
// A supplier change is checked once, against the print jobs open at that moment. The label it makes wrong stays
// wrong until it is replaced, so every question is also kept on the product (the pending_question table). When a
// print job is added, linked or re-opened later, catchUpPrintJob asks it whatever the product still carries.
import { analyze, declaresByEmphasis, parseContainsLine, type AllergenId, type AnalyzeOptions, type Market } from '@may-contain/rules';
import * as repo from '../db/repo';
import { newId } from '../db/sql';
import { isFilmProduct } from '../shared/catalog';
import { getSettings, ruleOptions } from '../settings';
import { loadManifest } from '../demo/manifest';
import { pickOwner } from '../graph/teamwork';
import { syncHoldProperty, transitionTo, comment, notify, assign, person } from '../jira/holds';
import { publish, HOLDS_CHANNEL } from '../realtime';
import { allergenLabel } from './evaluate';

export const UNPRINTED = ['Draft', 'Ready', 'On hold'];

/** One question for a print job: which change raised it, about what, and the evidence to show. */
export interface Question {
  changeId: string;
  requestKey: string;
  allergen: string; // the hold key: an allergen id, or "?term" for an unknown part
  kind: 'allergen' | 'unknown';
  market: string;
  evidence: Record<string, any>;
}

const nameOf = (q: Question) => (q.kind === 'unknown' ? `unknown part "${q.evidence.term ?? '?'}"` : allergenLabel(q.allergen, q.market));
export const questionNames = (qs: Question[]) => [...new Set(qs.map(nameOf))].join(', ');

/**
 * Opens the questions on one print job: one owner, the hold rows, then the property the validator reads, then
 * status, assignee, comment and notification. Safe to repeat: a hold is keyed by change + job + allergen.
 * Returns the ids of the holds it opened (none when every question was already asked on this job).
 */
export async function holdJob(
  job: repo.PrintJobRow,
  p: repo.ProductRow,
  label: repo.LabelRow,
  questions: Question[],
  ctx: { cloudId: string; impersonate?: string | null; late?: boolean },
): Promise<string[]> {
  const settings = await getSettings();
  const manifest = await loadManifest().catch(() => null);
  const owner = await pickOwner({
    labelOwner: label.owner_account,
    labelVersion: label.version,
    product: p.name,
    line: p.line,
    issueKeys: [job.issue_key, ...(label.issue_key ? [label.issue_key] : [])],
    issueIds: [job.issue_id].filter(Boolean),
    cloudId: ctx.cloudId,
    impersonate: ctx.impersonate,
    lineBackup: settings.backupOwners[p.line],
    defaultBackup: settings.defaultBackup,
    setupAdmin: manifest?.ownerAccountId,
  });
  const opened: string[] = [];
  const asked: Question[] = [];
  for (const q of questions) {
    const id = newId('hold');
    const evidence = { ...q.evidence, candidates: owner.candidates?.slice(0, 5), ownerHow: owner.how };
    const created = await repo.insertHold({ id, change_id: q.changeId, issue_key: job.issue_key, product_id: p.id, allergen: q.allergen, kind: q.kind, market: q.market, evidence_json: JSON.stringify(evidence), owner_account: owner.accountId, owner_reason: owner.reason, state: 'open' });
    if (created) {
      opened.push(id);
      asked.push(q);
    }
  }
  if (ctx.late && !opened.length) return opened; // every question was already asked (and maybe answered) on this job
  await syncHoldProperty(job.issue_key); // the validator reads this: written before anything else
  if (job.status !== 'On hold' && (await transitionTo(job.issue_key, 'On hold'))) await repo.setPrintJob(job.issue_key, { status: 'On hold' });
  if (owner.accountId) await assign(job.issue_key, owner.accountId);
  const who = await person(owner.accountId);
  const told = asked.length ? asked : questions;
  const what = questionNames(told);
  const notes = [...new Map(told.map((q) => [q.requestKey, q])).values()];
  await comment(
    job.issue_key,
    `May Contain put this print job on hold: ${what}.`,
    ...(ctx.late ? [`The supplier change came before this print job. ${p.name} still prints label v${label.version}, which does not declare it.`] : []),
    ...notes.map((q) => `Supplier note ${q.requestKey}: "${q.evidence.quote ?? ''}"`),
    owner.accountId ? `Asking ${who.displayName}: ${owner.reason}. Answer in the May Contain panel on this job.` : `${owner.reason}. Answer in the May Contain panel on this job.`,
  );
  if (!isFilmProduct(p.id)) {
    await notify(
      job.issue_key,
      [owner.accountId],
      `Allergen question on ${p.name} (${job.issue_key})`,
      `A supplier change adds ${what} to ${p.name}, and the printed label does not declare it.\n${notes.map((q) => `Supplier note ${q.requestKey}: "${q.evidence.quote ?? ''}"`).join('\n')}\nYou were chosen because: ${owner.reason}.\nAnswer in the May Contain panel on ${job.issue_key}.`,
    );
  }
  return opened;
}

/** True when a newer label than the one the question was raised on now declares the allergen. */
export function labelSettles(q: Pick<Question, 'allergen' | 'kind' | 'evidence'>, label: Pick<repo.LabelRow, 'id' | 'ingredients_text' | 'contains_line'> | null, opts: AnalyzeOptions & { market: Market }): boolean {
  if (!label || label.id === q.evidence.labelVersionId || q.kind === 'unknown') return false;
  const declared: AllergenId[] = declaresByEmphasis(opts.market) ? analyze(label.ingredients_text ?? '', opts).allergens : parseContainsLine(label.contains_line ?? '', opts.market);
  if (!declared.includes(q.allergen as AllergenId)) return false;
  // Tree nuts are declared by species: the new one has to be named.
  const text = `${label.ingredients_text} ${label.contains_line}`.toLowerCase();
  return ((q.evidence.newSpecies as string[] | undefined) ?? []).every((s) => text.includes(s.replace(/_/g, ' ')));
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
  if (!job || !UNPRINTED.includes(job.status)) return 0;
  const p = await repo.product(job.product_id);
  const label = p ? await repo.currentLabel(p.id) : null;
  const qs = p && label ? await openQuestions(p.id, label) : [];
  if (!p || !label || !qs.length) {
    await syncHoldProperty(issueKey);
    return 0;
  }
  const opened = await holdJob(job, p, label, qs, { cloudId, late: true });
  if (opened.length) await publish(HOLDS_CHANNEL, 'hold-opened', opened);
  else await syncHoldProperty(issueKey);
  return opened.length;
}
