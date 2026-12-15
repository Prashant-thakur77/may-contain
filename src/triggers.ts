// Door 2 into the pipeline: Jira events. Email and portal requests in the Supplier changes project
// arrive here (up to 3 minutes late); the in-app send enqueues directly and is deduplicated.
import * as repo from './db/repo';
import { changeQueue, cloudId } from './pipeline/process';
import { completeLabelUpdate } from './answers';
import { loadManifest } from './demo/manifest';
import { supKey, lpKey } from './demo/jiraSetup';
import { onIssueDeleted } from './printJobs';
import { storedStatus, unprinted } from './shared/jobStatus';
import { completeLabelFix } from './registers/labelCheck';

/** Done means the label was made: a status in Jira's Done category that does not say it was given up. */
export function finished(status: { name?: string; statusCategory?: { key?: string } } | null | undefined, movedTo: string): boolean {
  if (/abandon|cancel|reject|declin|won.?t|duplicate|withdrawn/i.test(movedTo)) return false;
  return /^done$/i.test(movedTo.trim()) || (status?.name === movedTo && status.statusCategory?.key === 'done');
}

export async function handleIssueEvent(event: any, context: any) {
  const cid = String(context?.installContext ?? '').split('/').pop();
  if (cid) await cloudId(cid);
  const issue = event?.issue;
  const key: string | undefined = issue?.key;
  if (!key) return;
  const project = issue.fields?.project?.key;
  if (event.eventType === 'avi:jira:created:issue') {
    const m = await loadManifest();
    if (project === lpKey(m) && m?.lp) {
      // Someone made a print job by hand: the consumer links it to its product and asks what is still open.
      await changeQueue().push({ body: { printJobKey: key } });
      return;
    }
    if (project !== supKey(m)) return;
    if (m?.requests.includes(key)) return; // created by the in-app send, already queued
    if ((await repo.changeByRequest(key)) || (await repo.changeRepeatedBy(key))) return;
    if (await repo.statementByRequest(key).catch(() => null)) return; // our own reconfirmation request
    // Only enqueue here: reading the note (and any PDF) happens in the consumer, away from the
    // trigger's time limit.
    await changeQueue().push({ body: { intakeKey: key, by: event.user?.accountId ?? event.atlassianId ?? null } });
    return;
  }
  if (event.eventType === 'avi:jira:deleted:issue') {
    await onIssueDeleted(key, event.user?.accountId ?? event.atlassianId ?? null);
    return;
  }
  if (event.eventType === 'avi:jira:updated:issue') {
    // A print job moved in Jira (printed, sent, back to draft): keep the app's copy in step, so a printed job
    // is never held again.
    const moved = (event.changelog?.items ?? []).find((i: any) => i.field === 'status');
    if (moved?.toString && project === lpKey(await loadManifest())) {
      const job = await repo.printJob(key).catch(() => null);
      const now = issue.fields?.status;
      const to = storedStatus(now?.name === moved.toString ? now : { name: String(moved.toString) });
      if (job && job.status !== to) {
        await repo.setPrintJob(key, { status: to });
        // Back from the printer to print again: changes that came meanwhile still count.
        if (unprinted(to) && !unprinted(job.status)) await changeQueue().push({ body: { printJobKey: key } });
      }
    }
    if (!moved?.toString || !finished(issue.fields?.status, String(moved.toString))) return;
    for (const h of await repo.holdsByLabelUpdate(key)) {
      // Finishing one finishes every question on the same Label update
      if ((await repo.hold(h.id))?.state === 'awaiting_label') await completeLabelUpdate(h.owner_account, h.id, { fromTrigger: true });
    }
    // A Label update opened from the label check
    const fix = await repo.labelFixByIssue(key).catch(() => null);
    if (fix && fix.state !== 'done') await completeLabelFix(event.user?.accountId ?? null, key, { fromTrigger: true });
  }
}
