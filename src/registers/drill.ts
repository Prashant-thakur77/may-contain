// Hold drill on the server. The person asked is picked by the same routing as a real hold, the question is a
// work item in the Label print project marked as practice, and no print job or gate is touched.
import * as repo from '../db/repo';
import { fromSqlDate } from '../db/sql';
import { UserError } from '../answers';
import { loadManifest, saveManifest } from '../demo/manifest';
import { isHuman } from '../graph/teamwork';
import { canBrowseProject } from '../jira/access';
import { jira } from '../jira/client';
import { adf, comment, notify, person, transitionTo } from '../jira/holds';
import { whoIsAsked } from '../pipeline/hold';
import { cloudId, siteUrl } from '../pipeline/process';
import { getSettings } from '../settings';
import { allergenChoices, drillQuestion, drillScenario, drillStats, markDrill, minutesBetween, suggestDrill, type DrillChoice, type DrillOption, type DrillResult, type DrillRow, type DrillView, type ReadyRow } from '../shared/drill';
import type { SiteData } from '../shared/registerTypes';
import { isFilmProduct } from '../shared/catalog';
import { loadSiteData } from './data';
import { requireCoordinator } from './labelCheck';

const productsOf = (d: SiteData): DrillOption[] => d.products.filter((p) => p.recipe.length).map((p) => ({ id: p.id, label: p.name })).sort((a, b) => a.label.localeCompare(b.label));

async function view(r: repo.DrillDbRow, site: string, me: string, target: number): Promise<DrillRow> {
  const startedAt = fromSqlDate(r.started_at);
  const at = r.answered_at ? fromSqlDate(r.answered_at) : new Date().toISOString();
  const minutes = minutesBetween(startedAt, at);
  return {
    id: r.id,
    issue: { key: r.issue_key, url: `${site}/browse/${r.issue_key}` },
    ingredient: r.ingredient,
    supplier: r.supplier,
    allergenLabel: r.allergen_label,
    product: r.product,
    owner: (await person(r.owner_account)).displayName,
    ownerReason: r.owner_reason,
    yours: r.owner_account === me,
    state: r.state as DrillRow['state'],
    startedAt,
    startedBy: (await person(r.started_by)).displayName,
    minutes,
    ...(r.state === 'open' && minutes > target ? { overdue: true } : {}),
    ...(r.state === 'answered' ? { result: repo.safeJson<DrillResult | undefined>(r.result_json, undefined) } : {}),
  };
}

/** Who a change would reach today, label by label, from what is set up (not from Teamwork Graph activity). */
async function readiness(data: SiteData): Promise<ReadyRow[]> {
  const s = await getSettings();
  const admin = (await loadManifest())?.ownerAccountId ?? '';
  const owners = new Map((await repo.allCurrentLabels()).map((l) => [l.product_id, l.owner_account]));
  const alive = new Map<string, boolean>();
  for (const id of new Set([...owners.values(), ...Object.values(s.backupOwners), s.defaultBackup, admin])) if (id) alive.set(id, await isHuman(id));
  const ok = (id?: string | null): id is string => !!id && !!alive.get(id);
  const rows: ReadyRow[] = [];
  for (const p of data.products.filter((x) => owners.has(x.id))) {
    const own = owners.get(p.id);
    const [how, id]: [ReadyRow['how'], string] = ok(own) ? ['label_owner', own] : ok(s.backupOwners[p.line]) ? ['line_backup', s.backupOwners[p.line]!] : ok(s.defaultBackup) ? ['default_backup', s.defaultBackup] : ok(admin) ? ['setup_admin', admin] : ['none', ''];
    rows.push({ productId: p.id, product: p.name, line: p.line, who: id ? (await person(id)).displayName : '', how, ownerGone: !!own && !ok(own) });
  }
  const rank = { none: 0, setup_admin: 1, default_backup: 2, line_backup: 3, label_owner: 4 };
  return rows.sort((a, b) => Number(b.ownerGone) - Number(a.ownerGone) || rank[a.how] - rank[b.how] || a.product.localeCompare(b.product));
}

export async function getDrills(accountId: string): Promise<DrillView> {
  await requireCoordinator(accountId, 'see hold drills');
  const data = await loadSiteData();
  const settings = await getSettings();
  const site = await siteUrl();
  const rows: DrillRow[] = [];
  const browse = new Map<string, boolean>();
  for (const r of await repo.drills()) {
    const p = r.issue_key.split('-')[0] ?? '';
    if (!browse.has(p)) browse.set(p, await canBrowseProject(accountId, p));
    if (browse.get(p)) rows.push(await view(r, site, accountId, settings.escalationMinutes));
  }
  return {
    open: rows.filter((r) => r.state === 'open'),
    history: rows.filter((r) => r.state !== 'open').slice(0, 20),
    stats: drillStats(rows),
    targetMinutes: settings.escalationMinutes,
    products: productsOf(data),
    ingredients: data.ingredients.filter((i) => data.products.some((p) => p.recipe.includes(i.id))).map((i) => ({ id: i.id, label: `${i.name} (${i.itemCode}, ${i.supplierName})` })).sort((a, b) => a.label.localeCompare(b.label)),
    allergens: allergenChoices(data.market),
    suggestion: suggestDrill(data),
    ready: await readiness(data),
  };
}

export async function startDrill(accountId: string, p: { ingredientId?: unknown; allergen?: unknown }, cid?: string): Promise<{ issueKey: string; url: string; owner: string }> {
  await requireCoordinator(accountId, 'start a hold drill');
  const data = await loadSiteData();
  const s = drillScenario(data, String(p.ingredientId ?? ''), String(p.allergen ?? ''));
  if (!s) throw new UserError('no_scenario', 'Every label that uses this ingredient has that allergen already, so there is nothing to practise. Pick another allergen.');
  if ((await repo.drills()).some((d) => d.state === 'open')) throw new UserError('already_open', 'A drill is running already. Wait for its answer, or close it as missed, before starting another.');
  const m = await loadManifest();
  if (!m?.lp) throw new UserError('no_project', 'The question goes in the Label print project. Build the demo (or set up your own data) first.');
  const prod = await repo.product(s.productId);
  const label = prod && (await repo.currentLabel(prod.id));
  if (!prod || !label) throw new UserError('not_found', 'That product has no current label.');
  const job = (await repo.openPrintJobs(prod.id))[0] ?? null;
  const owner = await whoIsAsked(prod, label, job, { cloudId: await cloudId(cid), impersonate: accountId });
  if (!owner.accountId) throw new UserError('no_owner', `Nobody would be asked about ${prod.name}: no owner was found. Set a backup owner in Settings first. That is what this drill is for.`);
  const created = await jira('POST', '/rest/api/3/issue', {
    fields: {
      project: { id: m.lp.projectId },
      issuetype: { id: m.lp.labelUpdateTypeId },
      summary: `DRILL, nothing is held: ${s.ingredient} and ${s.allergenLabel.toLowerCase()}`.slice(0, 250),
      description: adf(
        'This is practice. No supplier sent this, no print job is on hold and no label changes.',
        drillQuestion(s),
        `You were asked because: ${owner.reason}. A real change would reach you the same way.`,
        'Answer on the Hold drill page of May Contain (open Labels on hold, then Hold drill). The clock is running.',
      ),
      assignee: { accountId: owner.accountId },
    },
  });
  const key = String(created.key);
  m.issues.push(key);
  await saveManifest(m);
  await repo.insertDrill({ issue_key: key, ingredient_id: s.ingredientId, ingredient: s.ingredient, supplier: s.supplier, allergen: s.allergen, allergen_label: s.allergenLabel, product_id: s.productId, product: s.product, owner_account: owner.accountId, owner_reason: owner.reason, expected_json: JSON.stringify(s.affected), started_by: accountId });
  const who = (await person(owner.accountId)).displayName;
  await repo.insertAudit('drill_started', accountId, { issueKey: key, ingredient: s.ingredient, allergen: s.allergenLabel, product: s.product, owner: who });
  if (!isFilmProduct(s.productId)) await notify(key, [owner.accountId], `Drill: what would you do? (${key})`, `This is practice, nothing is held.\n${drillQuestion(s)}\nAnswer on the Hold drill page of May Contain.`).catch(() => undefined);
  return { issueKey: key, url: `${await siteUrl()}/browse/${key}`, owner: who };
}

/** Only the person asked answers, as with a real hold. */
export async function answerDrill(accountId: string, p: { id?: unknown; choice?: unknown; products?: unknown }): Promise<DrillResult & { minutes: number }> {
  const d = await repo.drillById(String(p.id ?? ''));
  if (!d || d.state !== 'open') throw new UserError('closed', 'That drill is closed.');
  if (d.owner_account !== accountId) throw new UserError('not_owner', `${(await person(d.owner_account)).displayName} was asked, so only they can answer this drill.`);
  const choice = String(p.choice ?? '') as DrillChoice;
  if (!['change_label', 'reject', 'not_affected'].includes(choice)) throw new UserError('no_choice', 'Choose what you would do with the label.');
  const products = productsOf(await loadSiteData());
  const result = markDrill(repo.safeJson<DrillOption[]>(d.expected_json, []), choice, Array.isArray(p.products) ? p.products.map(String) : [], products);
  if (!(await repo.closeDrill(d.id, 'answered', JSON.stringify(result)))) throw new UserError('closed', 'That drill is closed.');
  const minutes = minutesBetween(fromSqlDate(d.started_at), new Date().toISOString());
  await repo.insertAudit('drill_answered', accountId, { issueKey: d.issue_key, minutes, found: result.found.length, expected: result.found.length + result.missed.length, extra: result.extra.length, stopped: result.stopped });
  const text = `Drill answered in ${minutes} minutes. Labels found: ${result.found.length} of ${result.found.length + result.missed.length}.${result.missed.length ? ` Missed: ${result.missed.join(', ')}.` : ''}${result.extra.length ? ` Not affected, but ticked: ${result.extra.join(', ')}.` : ''}${result.stopped ? '' : ' "Not affected" would have let an undeclared allergen go to print.'}`;
  await comment(d.issue_key, text).catch(() => undefined);
  await transitionTo(d.issue_key, 'Done').catch(() => false);
  return { ...result, minutes };
}

export async function missDrill(accountId: string, id: unknown): Promise<void> {
  await requireCoordinator(accountId, 'close a hold drill');
  const d = await repo.drillById(String(id ?? ''));
  if (!d || !(await repo.closeDrill(d.id, 'missed', null))) throw new UserError('closed', 'That drill is closed.');
  const minutes = minutesBetween(fromSqlDate(d.started_at), new Date().toISOString());
  await repo.insertAudit('drill_missed', accountId, { issueKey: d.issue_key, minutes, owner: (await person(d.owner_account)).displayName });
  await comment(d.issue_key, `Drill closed without an answer after ${minutes} minutes.`).catch(() => undefined);
  await transitionTo(d.issue_key, 'Done').catch(() => false);
}
