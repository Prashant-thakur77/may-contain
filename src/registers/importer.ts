// CSV import of master data (ingredients, products, recipes, current labels). Every row is validated first
// (src/shared/importCsv.ts); nothing is written while any row has an error. Writes go to the same Forge SQL
// tables the demo build fills. Assets is not written.
import { analyze } from '@may-contain/rules';
import * as repo from '../db/repo';
import { loadSiteData } from './data';
import { contextFrom, validateImport, type ImportOp } from '../shared/importCsv';
import type { ImportKind, ImportPreview, ImportResult } from '../shared/registerTypes';
import { isJiraAdmin } from '../jira/holds';
import { getSettings } from '../settings';
import { UserError } from '../answers';
import { requireCoordinator } from './labelCheck';

const KINDS: ImportKind[] = ['ingredients', 'products', 'recipes', 'labels'];
const MAX_BYTES = 2_000_000;

function input(kind: unknown, csv: unknown): { kind: ImportKind; csv: string } {
  if (!KINDS.includes(kind as ImportKind)) throw new UserError('bad_kind', 'Choose what the file holds: ingredients, products, recipes or labels.');
  const text = String(csv ?? '');
  if (text.length > MAX_BYTES) throw new UserError('too_big', 'That file is over 2 MB. Split it into smaller files.');
  return { kind: kind as ImportKind, csv: text };
}

async function validate(kind: ImportKind, csv: string) {
  const [data, products] = await Promise.all([loadSiteData(), repo.allProducts()]);
  const recipeIds = Object.fromEntries(products.map((p) => [p.id, p.recipe_id]));
  return validateImport(kind, csv, contextFrom(data, recipeIds));
}

export async function previewImport(accountId: string, kindIn: unknown, csvIn: unknown): Promise<ImportPreview> {
  await requireCoordinator(accountId, 'check an import');
  const { kind, csv } = input(kindIn, csvIn);
  return (await validate(kind, csv)).preview;
}

const rulesJson = (text: string) => {
  const a = analyze(text);
  return { allergens: JSON.stringify(a.allergens), unknowns: JSON.stringify(a.unknowns.map((u) => u.term)) };
};

async function apply(op: ImportOp, accountId: string, market: string) {
  if (op.kind === 'supplier') {
    await repo.upsertSupplier({ id: op.id, name: op.name, code: op.code, qa_email: '' });
  } else if (op.kind === 'ingredient') {
    const prior = (await repo.ingredient(op.id)) as (repo.IngredientRow & { assets_id?: string | null }) | null;
    const r = rulesJson(op.labelText);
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
  for (const op of v.ops) await apply(op, accountId, market);
  await repo.insertAudit('import', accountId, { kind, rows: v.preview.valid, creates: v.preview.creates, updates: v.preview.updates });
  return { ...v.preview, written: v.preview.valid };
}
