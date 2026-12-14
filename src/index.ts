import Resolver from '@forge/resolver';
import { Queue } from '@forge/events';
import { migrate as runMigrations } from './db/sql';
export { devTools } from './dev';
import './devOps';

const resolverDef = new Resolver();
resolverDef.define('ping', async () => ({ ok: true, data: 'pong' }));
export const resolver = resolverDef.getDefinitions();

export async function onInstall() {
  await new Queue({ key: 'mc-migrate' }).push({ body: { reason: 'install' } });
}
export async function migrate() {
  console.log('migrations applied', await runMigrations());
}
export async function onIssue(_e: unknown) {}
export async function processChange(_e: unknown) {}
export async function buildDemo(_e: unknown) {}
export async function escalate() {}
export async function syncAssets() {
  await runMigrations();
}
export async function actListHolds() { return { holds: [] }; }
export async function actExplain() { return {}; }
export async function actUsing() { return {}; }
export async function actCheck() { return {}; }
