// Function entry points named in manifest.yml.
import { Queue } from '@forge/events';
import { migrate as runMigrations } from './db/sql';
import { processChange as runChange, cloudId } from './pipeline/process';
import { buildDemo as runBuild, removeDemo } from './demo/build';
import { escalateHolds, syncFromAssets } from './jobs';
import { handleIssueEvent } from './triggers';
import { listHoldsAction, explainAction, usingAction, checkAction } from './rovo/actions';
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
  await runChange(event.body.changeId, { cloudId: cid(context) });
}

export async function buildDemo(event: any, context: any) {
  await runMigrations();
  if (cid(context)) await cloudId(cid(context));
  if (event.body.action === 'remove') await removeDemo();
  else await runBuild(event.body.accountId);
}

export async function escalate() {
  await runMigrations();
  await escalateHolds();
}

export async function syncAssets() {
  console.log('assets sync', await syncFromAssets());
}

export const actListHolds = (p: any) => listHoldsAction(p);
export const actExplain = (p: any) => explainAction(p);
export const actUsing = (p: any) => usingAction(p);
export const actCheck = (p: any) => checkAction(p);
