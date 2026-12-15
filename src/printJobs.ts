// Print jobs that people make, move or delete in Jira by hand, outside the import and the demo.
import * as repo from './db/repo';
import { jira, enc } from './jira/client';
import { adfToText, comment, person, syncHoldProperty } from './jira/holds';
import { requireBrowse, issueKeyOrThrow } from './jira/access';
import { loadManifest } from './demo/manifest';
import { catchUpPrintJob } from './pipeline/hold';
import { cloudId } from './pipeline/process';
import { productInText } from './shared/jobProduct';
import { storedStatus } from './shared/jobStatus';
import { requireCoordinator } from './registers/labelCheck';
import { publish, HOLDS_CHANNEL } from './realtime';
import { UserError } from './answers';

const CHOOSE = (key: string) => `May Contain: choose which product this job prints, in the May Contain panel on ${key}. Until then supplier changes cannot be checked for it.`;

/** Is this work item a Print job in the Label print project? Returns its details, or null. */
async function printJobIssue(issueKey: string) {
  const m = await loadManifest();
  if (!m?.lp?.printJobTypeId) return null;
  const i = await jira('GET', `/rest/api/3/issue/${enc(issueKey)}?fields=summary,description,status,issuetype,project`);
  if (String(i.fields?.project?.id) !== String(m.lp.projectId) || String(i.fields?.issuetype?.id) !== String(m.lp.printJobTypeId)) return null;
  return { id: String(i.id), status: storedStatus(i.fields?.status), text: `${i.fields?.summary ?? ''}\n${adfToText(i.fields?.description)}` };
}

async function link(issueKey: string, issue: { id: string; status: string }, productId: string): Promise<{ held: number; labelVersion: number }> {
  const label = await repo.currentLabel(productId);
  await repo.upsertPrintJob({ issue_key: issueKey, issue_id: issue.id, label_version_id: label?.id ?? '', product_id: productId, status: issue.status });
  return { held: await catchUpPrintJob(issueKey, await cloudId()), labelVersion: label?.version ?? 0 };
}

/**
 * A print job was made in Jira. Link it to the product its own text names. When it names none (or two), block
 * "Send to print" until a person chooses: an unlinked job would never be checked.
 */
export async function adoptPrintJob(issueKey: string): Promise<'linked' | 'asked' | 'ignored'> {
  if (await repo.printJob(issueKey)) {
    await catchUpPrintJob(issueKey, await cloudId());
    return 'linked';
  }
  const issue = await printJobIssue(issueKey);
  if (!issue) return 'ignored';
  const products = await repo.allProducts();
  if (!products.length) {
    // Nothing loaded yet, so there is nothing to check or choose: let it print, and ask once products are in (checkGate)
    await jira('PUT', `/rest/api/3/issue/${enc(issueKey)}/properties/maycontain.hold`, { open: 0, allergens: [], message: '', unlinked: true, updated: new Date().toISOString() });
    return 'ignored';
  }
  const p = productInText(issue.text, products);
  if (p) {
    const { held, labelVersion } = await link(issueKey, issue, p.id);
    if (!held) await comment(issueKey, labelVersion ? `May Contain linked this job to ${p.name} (label v${labelVersion}). Supplier changes to its ingredients will hold it.` : `May Contain linked this job to ${p.name}, which has no current label on file: import its label so supplier changes can be checked.`);
    return 'linked';
  }
  await jira('PUT', `/rest/api/3/issue/${enc(issueKey)}/properties/maycontain.hold`, { open: 1, allergens: [], message: CHOOSE(issueKey), unlinked: true, updated: new Date().toISOString() });
  await comment(issueKey, 'May Contain does not know which product this job prints. Choose it in the May Contain panel on this job; until then it cannot be sent to print.');
  return 'asked';
}

/** What the panel needs to offer the choice: null when this is not an unlinked print job. */
export async function linkChoices(issueKey: string): Promise<{ id: string; name: string; gtin: string }[] | null> {
  if (!(await printJobIssue(issueKey).catch(() => null))) return null;
  return (await repo.allProducts()).map((p) => ({ id: p.id, name: p.name, gtin: p.gtin })).sort((a, b) => a.name.localeCompare(b.name));
}

/** A person chooses the product of an unlinked print job. */
export async function linkPrintJob(accountId: string, keyIn: unknown, productId: unknown): Promise<{ held: number }> {
  const issueKey = issueKeyOrThrow(keyIn);
  await requireBrowse(accountId, issueKey);
  await requireCoordinator(accountId, 'choose the product of a print job');
  if (await repo.printJob(issueKey)) throw new UserError('linked', `${issueKey} is already linked to a product.`);
  const issue = await printJobIssue(issueKey);
  if (!issue) throw new UserError('not_print_job', `${issueKey} is not a Print job in the Label print project.`);
  const p = await repo.product(String(productId ?? ''));
  if (!p) throw new UserError('not_found', 'That product is not in May Contain. Import it first.');
  const { held, labelVersion } = await link(issueKey, issue, p.id);
  await repo.insertAudit('job_linked', accountId, { issueKey, product: p.name, productId: p.id });
  await comment(issueKey, `${(await person(accountId)).displayName} linked this job to ${p.name}${labelVersion ? ` (label v${labelVersion})` : ', which has no current label on file'}.`);
  return { held };
}

/**
 * A work item was deleted in Jira. A deleted print job closes its questions (the product keeps them, so the next
 * job is asked). A deleted Label update can never be done, so the questions waiting for it are open again.
 */
export async function onIssueDeleted(issueKey: string, by: string | null): Promise<void> {
  const job = await repo.printJob(issueKey);
  if (job) {
    const open = (await repo.holdsForIssue(issueKey)).filter((h) => ['open', 'awaiting_label', 'escalated'].includes(h.state));
    for (const h of open) await repo.updateHold(h.id, { state: 'closed', answered: true });
    if (open.length) {
      const p = await repo.product(job.product_id);
      await repo.insertAudit('job_deleted', by ?? 'trigger', { issueKey, product: p?.name ?? job.product_id, questions: open.length });
    }
    await repo.deletePrintJob(issueKey);
    await publish(HOLDS_CHANNEL, 'hold-answered', open.map((h) => h.id));
  }
  const waiting = (await repo.holdsByLabelUpdate(issueKey)).filter((h) => h.state === 'awaiting_label');
  for (const h of waiting) await repo.updateHold(h.id, { state: 'open', reopened: true });
  for (const key of new Set(waiting.map((h) => h.issue_key))) {
    await syncHoldProperty(key);
    await comment(key, `Label update ${issueKey} was deleted before it was done, so the allergen question on this job is open again.`);
  }
  if (waiting.length) await publish(HOLDS_CHANNEL, 'hold-opened', waiting.map((h) => h.id));
  await repo.deleteLabelFix(issueKey);
}
