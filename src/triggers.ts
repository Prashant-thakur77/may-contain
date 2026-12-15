// Door 2 into the pipeline: Jira events. Email and portal requests in the Supplier changes project
// arrive here (up to 3 minutes late); the in-app send enqueues directly and is deduplicated.
import * as repo from './db/repo';
import { changeQueue, cloudId } from './pipeline/process';
import { completeLabelUpdate } from './answers';
import { loadManifest } from './demo/manifest';
import { supKey } from './demo/jiraSetup';
import { completeLabelFix } from './registers/labelCheck';

export async function handleIssueEvent(event: any, context: any) {
  const cid = String(context?.installContext ?? '').split('/').pop();
  if (cid) await cloudId(cid);
  const issue = event?.issue;
  const key: string | undefined = issue?.key;
  if (!key) return;
  const project = issue.fields?.project?.key;
  if (event.eventType === 'avi:jira:created:issue') {
    const m = await loadManifest();
    if (project !== supKey(m)) return;
    if (m?.requests.includes(key)) return; // created by the in-app send, already queued
    if (await repo.changeByRequest(key)) return;
    if (await repo.statementByRequest(key).catch(() => null)) return; // our own reconfirmation request
    // Only enqueue here: reading the note (and any PDF) happens in the consumer, away from the
    // trigger's time limit.
    await changeQueue().push({ body: { intakeKey: key, by: event.user?.accountId ?? event.atlassianId ?? null } });
    return;
  }
  if (event.eventType === 'avi:jira:updated:issue') {
    const toDone = (event.changelog?.items ?? []).some((i: any) => i.field === 'status' && /done/i.test(i.toString ?? ''));
    if (!toDone) return;
    for (const h of await repo.holdsByLabelUpdate(key)) {
      if (h.state === 'awaiting_label') await completeLabelUpdate(h.owner_account, h.id, { fromTrigger: true });
    }
    // A Label update opened from the label check
    const fix = await repo.labelFixByIssue(key).catch(() => null);
    if (fix && fix.state !== 'done') await completeLabelFix(event.user?.accountId ?? null, key, { fromTrigger: true });
  }
}
