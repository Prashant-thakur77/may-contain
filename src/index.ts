// Function entry points named in manifest.yml.
import { Queue } from '@forge/events';
import { migrate as runMigrations } from './db/sql';
import { processChange as runChange, cloudId, intake } from './pipeline/process';
import { noteFromIssue, type NoteText } from './pipeline/noteText';
import * as repo from './db/repo';
import { buildDemo as runBuild, removeDemo, setupOwn, keepProjects } from './demo/build';
import { buildFilm } from './demo/film';
import { escalateHolds, flagStuckChanges, checkGate, syncFromAssets } from './jobs';
import { handleIssueEvent } from './triggers';
import { adoptPrintJob } from './printJobs';
import { listHoldsAction, explainAction, usingAction, checkAction, whatIfAction, recallAction, linePlanAction, labelCheckAction, statementsAction, fileChangeAction, bagAction, drillAction, forCoordinators } from './rovo/actions';
export { handler as resolver } from './resolvers';
export { devTools } from './dev';
import './devOps';

const cid = (context: any) => String(context?.installContext ?? '').split('/').pop() || undefined;

export async function onInstall() {
  await new Queue({ key: 'mc-migrate' }).push({ body: { reason: 'install' } });
}

export async function migrate() {
  console.log('migrations applied', await runMigrations());
}

export async function onIssue(event: any, context: any) {
  await runMigrations();
  await handleIssueEvent(event, context);
}

export async function processChange(event: any, context: any) {
  await runMigrations();
  if (cid(context)) await cloudId(cid(context));
  if (event.body.printJobKey) {
    await adoptPrintJob(String(event.body.printJobKey));
    return;
  }
  let changeId: string | undefined = event.body.changeId;
  if (!changeId && event.body.intakeKey) {
    // From the issue trigger: read the request, then the same intake as the in-app send.
    const key = String(event.body.intakeKey);
    if ((await repo.changeByRequest(key)) || (await repo.changeRepeatedBy(key))) return;
    // A request that cannot be read is still recorded: it then waits for a person instead of vanishing.
    const note: NoteText = await noteFromIssue(key).catch((e) => {
      console.error('request not read', key, e);
      return { text: '', unread: ['the request itself could not be opened (retry it)'] };
    });
    await intake(key, note, event.body.by ?? null);
    return; // intake enqueues the change itself (or reports a duplicate)
  }
  if (changeId) await runChange(changeId, { cloudId: cid(context), attempt: Number(event.body.attempt ?? 0), reread: event.body.reread === true });
}

export async function buildDemo(event: any, context: any) {
  await runMigrations();
  if (cid(context)) await cloudId(cid(context));
  if (event.body.action === 'remove') await removeDemo();
  else if (event.body.action === 'own') await setupOwn(event.body.accountId);
  else if (event.body.action === 'keep') await keepProjects();
  else if (event.body.action === 'film') await buildFilm(event.body.accountId, !!event.body.includeOthers);
  else await runBuild(event.body.accountId);
}

export async function escalate() {
  await runMigrations();
  await escalateHolds();
  await flagStuckChanges();
  await checkGate();
}

export async function syncAssets() {
  console.log('assets sync', await syncFromAssets());
}

// Rovo passes the person in the context argument; the actions read only what that person can see in Jira.
// Never from the payload: the model fills that in.
const principal = (p: any, c: any): string | undefined => {
  const id = c?.principal?.accountId ?? c?.accountId ?? undefined;
  if (!id) console.warn('Rovo action called without a user; context keys:', Object.keys(c ?? {}), Object.keys(p?.context ?? {}));
  return id;
};
export const actListHolds = (p: any, c: any) => listHoldsAction(p, principal(p, c));
export const actExplain = (p: any, c: any) => explainAction(p, principal(p, c));
export const actUsing = (p: any, c: any) => forCoordinators(usingAction)(p, principal(p, c));
export const actCheck = (p: any) => checkAction(p);
export const actWhatIf = (p: any, c: any) => forCoordinators(whatIfAction)(p, principal(p, c));
export const actLinePlan = (p: any, c: any) => forCoordinators(linePlanAction)(p, principal(p, c));
export const actLabelCheck = (p: any, c: any) => forCoordinators(labelCheckAction)(p, principal(p, c));
export const actStatements = (p: any, c: any) => forCoordinators(statementsAction)(p, principal(p, c));
export const actFileChange = (p: any, c: any) => fileChangeAction(p, principal(p, c));
export const actBag = (p: any, c: any) => bagAction(p, principal(p, c));
export const actDrill = (p: any, c: any) => drillAction(p, principal(p, c));
export const actRecall = (p: any, c: any) => forCoordinators(recallAction)(p, principal(p, c));
