// CSV import of master data (ingredients, products, recipes, current labels). Every row is validated first
// (src/shared/importCsv.ts); nothing is written while any row has an error. Writes go to the same Forge SQL
// tables the demo build fills. Assets is not written.
import { analyze, type AnalyzeOptions } from '@may-contain/rules';
import * as repo from '../db/repo';
import { loadSiteData } from './data';
import { contextFrom, validateImport, type ImportOp } from '../shared/importCsv';
import type { ImportKind, ImportPreview, ImportResult } from '../shared/registerTypes';
import { isJiraAdmin } from '../jira/holds';
import { getSettings, ruleOptions } from '../settings';
import { UserError } from '../answers';
import { requireCoordinator } from './labelCheck';
import { loadManifest } from '../demo/manifest';
import { lpKey } from '../demo/jiraSetup';
import { jira, jiraStatus, enc } from '../jira/client';
import { adf, transitionTo } from '../jira/holds';
import { catchUpPrintJob } from '../pipeline/hold';
import { removable, inventory } from '../shared/inventory';
import { storedStatus } from '../shared/jobStatus';
import type { InventoryView } from '../shared/registerTypes';

const KINDS: ImportKind[] = ['ingredients', 'products', 'recipes', 'labels', 'printjobs'];
const MAX_BYTES = 2_000_000;

function input(kind: unknown, csv: unknown): { kind: ImportKind; csv: string } {
  if (!KINDS.includes(kind as ImportKind)) throw new UserError('bad_kind', 'Choose what the file holds: ingredients, products, recipes, labels or print jobs.');
  const text = String(csv ?? '');
  if (text.length > MAX_BYTES) throw new UserError('too_big', 'That file is over 2 MB. Split it into smaller files.');
  return { kind: kind as ImportKind, csv: text };
}

async function validate(kind: ImportKind, csv: string) {
  const [data, products, jobs, m] = await Promise.all([loadSiteData(), repo.allProducts(), repo.allPrintJobs(), loadManifest()]);
  const recipeIds = Object.fromEntries(products.map((p) => [p.id, p.recipe_id]));
  const ctx = { ...contextFrom(data, recipeIds), printJobs: jobs.map((j) => ({ issueKey: j.issue_key, productId: j.product_id })), labelPrintKey: m?.lp?.projectId ? lpKey(m) : null };
  const v = validateImport(kind, csv, ctx);
  if (kind === 'printjobs' && !v.preview.errors.length) await checkLinkedIssues(v, m);
  return v;
}

/** A print job to link must exist and be a Print job in the Label print project. */
async function checkLinkedIssues(v: ReturnType<typeof validateImport>, m: Awaited<ReturnType<typeof loadManifest>>) {
  for (const op of v.ops) {
    if (op.kind !== 'printjob' || !op.issueKey) continue;
    const r = await jiraStatus('GET', `/rest/api/3/issue/${enc(op.issueKey)}?fields=issuetype,project,status`);
    const typeId = String(r.body?.fields?.issuetype?.id ?? '');
    const problem =
      r.status === 404 || r.status === 403
        ? `${op.issueKey} was not found, or May Contain cannot see it.`
        : r.status >= 300
          ? `Jira did not answer for ${op.issueKey} (${r.status}). Try again.`
          : m?.lp?.printJobTypeId && typeId !== m.lp.printJobTypeId
            ? `${op.issueKey} is a ${r.body?.fields?.issuetype?.name ?? 'different'} work item, not a Print job.`
            : '';
    if (problem) v.preview.errors.push({ row: op.row, column: 'issue_key', message: problem });
  }
  if (v.preview.errors.length) v.preview.valid = 0;
}

/** Creates (or links) one print job for a product's current label and moves a new one to Ready. */
async function applyPrintJob(op: Extract<ImportOp, { kind: 'printjob' }>) {
  const m = await loadManifest();
  if (!m?.lp) throw new UserError('no_project', 'There is no Label print project yet. Set it up on the Start page first.');
  let key = op.issueKey;
  let id = '';
  let status = 'Draft';
  if (key) {
    const issue = await jira('GET', `/rest/api/3/issue/${enc(key)}?fields=status`);
    id = String(issue.id);
    status = storedStatus(issue.fields?.status);
  } else {
    const created = await jira('POST', '/rest/api/3/issue', {
      fields: {
        project: { id: m.lp.projectId },
        issuetype: { id: m.lp.printJobTypeId },
        summary: op.summary || `Print run: ${op.productName} (label v${op.labelVersion})`,
        description: adf(`Product: ${op.productName}, GTIN ${op.gtin}. Prints label v${op.labelVersion}. Added by a May Contain import.`),
      },
    });
    key = String(created.key);
    id = String(created.id);
  }
  await repo.upsertPrintJob({ issue_key: key, issue_id: id, label_version_id: op.labelId, product_id: op.productId, status });
  // A supplier change that came before this job still counts: ask first, and only then mark the job ready.
  const held = await catchUpPrintJob(key);
  if (!held && !op.issueKey && (await transitionTo(key, 'Ready'))) await repo.setPrintJob(key, { status: 'Ready' });
}

export async function previewImport(accountId: string, kindIn: unknown, csvIn: unknown): Promise<ImportPreview> {
  await requireCoordinator(accountId, 'check an import');
  const { kind, csv } = input(kindIn, csvIn);
  return (await validate(kind, csv)).preview;
}

const rulesJson = (text: string, opts: AnalyzeOptions) => {
  const a = analyze(text, opts);
  return { allergens: JSON.stringify(a.allergens), unknowns: JSON.stringify(a.unknowns.map((u) => u.term)) };
};

async function apply(op: ImportOp, accountId: string, market: string) {
  if (op.kind === 'printjob') {
    await applyPrintJob(op);
  } else if (op.kind === 'supplier') {
    await repo.upsertSupplier({ id: op.id, name: op.name, code: op.code, qa_email: '' });
  } else if (op.kind === 'ingredient') {
    const prior = (await repo.ingredient(op.id)) as (repo.IngredientRow & { assets_id?: string | null }) | null;
    const r = rulesJson(op.labelText, await ruleOptions());
    await repo.upsertIngredient({ id: op.id, supplier_id: op.supplierId, name: op.name, item_code: op.itemCode, label_text: op.labelText, statement: op.statement, allergens_json: r.allergens, unknowns_json: r.unknowns, assets_id: prior?.assets_id ?? null });
    if (op.statementDate || op.reviewBy) await repo.upsertStatementDates({ ingredient_id: op.id, statement_date: op.statementDate, review_by: op.reviewBy, updated_by: accountId });
  } else if (op.kind === 'product') {
    const prior = (await repo.product(op.id)) as (repo.ProductRow & { assets_id?: string | null }) | null;
    if (!prior) await repo.upsertRecipe({ id: op.recipeId, name: `${op.name} recipe`, version: 1 });
    await repo.upsertProduct({ id: op.id, name: op.name, gtin: op.gtin, line: op.line, recipe_id: prior?.recipe_id ?? op.recipeId, markets: prior?.markets ?? market, assets_id: prior?.assets_id ?? null });
  } else if (op.kind === 'recipe') {
    const n = op.ingredientIds.length;
    await repo.replaceRecipeLines(op.recipeId, op.ingredientIds.map((id, ord) => ({ ingredient_id: id, pct: Math.round((100 / n) * 1000) / 1000, ord })));
  } else if (op.kind === 'label') {
    const prior = (await repo.labelById(op.id)) as (repo.LabelRow & { assets_id?: string | null }) | null;
    const current = await repo.currentLabel(op.productId);
    await repo.upsertLabel({ id: op.id, product_id: op.productId, version: op.version, ingredients_text: op.ingredientsText, contains_line: op.containsLine, pal_line: op.palLine, owner_account: prior?.owner_account ?? current?.owner_account ?? null, status: 'current', issue_key: prior?.issue_key ?? null, assets_id: prior?.assets_id ?? null });
    if (op.retire) {
      await repo.setLabelStatus(op.retire, 'retired');
      // Print jobs for this product now print the new current label.
      for (const j of (await repo.allPrintJobs()).filter((x) => x.product_id === op.productId && x.label_version_id === op.retire)) await repo.setPrintJob(j.issue_key, { label_version_id: op.id });
    }
    if (op.palReason || op.palSource || op.claims) await repo.upsertLabelRegister({ product_id: op.productId, pal_reason: op.palReason, pal_source: op.palSource, claims: op.claims, updated_by: accountId });
  }
}

export async function runImport(accountId: string, kindIn: unknown, csvIn: unknown): Promise<ImportResult> {
  if (!(await isJiraAdmin(accountId))) throw new UserError('forbidden', 'Only a Jira admin can import master data.');
  const { kind, csv } = input(kindIn, csvIn);
  const v = await validate(kind, csv);
  if (v.preview.errors.length) throw new UserError('invalid', `Nothing was written: fix the ${v.preview.errors.length} problem${v.preview.errors.length === 1 ? '' : 's'} first.`);
  const { market } = await getSettings();
  let done = 0;
  for (const op of v.ops) {
    try {
      await apply(op, accountId, market);
      done++;
    } catch (e: any) {
      if (e instanceof UserError) throw e;
      const row = op.kind === 'printjob' ? ` at row ${op.row}` : '';
      const kept = kind === 'printjobs' && done ? ` The ${done} row${done === 1 ? '' : 's'} before it ${done === 1 ? 'was' : 'were'} written: take ${done === 1 ? 'it' : 'them'} out of the file before you import it again, or they will be created twice.` : done ? ` ${done} item${done === 1 ? ' was' : 's were'} written before it; importing the file again updates them.` : ' Nothing was written.';
      await repo.insertAudit('import', accountId, { kind, rows: done, failed: String(e?.message ?? e).slice(0, 200) });
      throw new UserError('import_failed', `The import stopped${row}: ${String(e?.message ?? e).slice(0, 160)}.${kept}`);
    }
  }
  await repo.insertAudit('import', accountId, { kind, rows: v.preview.valid, creates: v.preview.creates, updates: v.preview.updates });
  return { ...v.preview, written: v.preview.valid };
}

/** What is loaded on this site, each item with the reason it cannot be removed (if any). */
export async function getInventory(accountId: string): Promise<InventoryView> {
  await requireCoordinator(accountId, 'see what is loaded');
  return { items: inventory(await loadSiteData()), canRemove: await isJiraAdmin(accountId) };
}

/** Takes out one imported ingredient or product that nothing depends on any more. */
export async function removeItem(accountId: string, kind: unknown, id: unknown): Promise<InventoryView> {
  if (!(await isJiraAdmin(accountId))) throw new UserError('forbidden', 'Only a Jira admin can remove master data.');
  const r = removable(await loadSiteData(), kind, id);
  if ('refusal' in r) throw new UserError('in_use', r.refusal);
  if (r.item.kind === 'ingredient') {
    if (!(await repo.deleteIngredient(r.item.id))) throw new UserError('in_use', `${r.item.name} was not removed: a recipe started using it. Reload the page.`);
  } else await repo.deleteProduct(r.item.id);
  await repo.insertAudit('remove_item', accountId, { kind: r.item.kind, name: r.item.name, code: r.item.code, id: r.item.id });
  return getInventory(accountId);
}
