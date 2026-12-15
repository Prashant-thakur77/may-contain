// Loads the site's master data from Forge SQL into the shape the pure register functions read.
import * as repo from '../db/repo';
import { fromSqlDate, migrate } from '../db/sql';
import { getSettings } from '../settings';
import { person } from '../jira/holds';
import type { SiteData } from '../shared/registerTypes';

export async function loadSiteData(): Promise<SiteData> {
  await migrate();
  const [settings, suppliers, ingredients, products, lines, labels, register, reviews, holds, jobs, fixes, syns, pending] = await Promise.all([
    getSettings(),
    repo.allSuppliers(),
    repo.allIngredients(),
    repo.allProducts(),
    repo.allRecipeLines(),
    repo.allCurrentLabels(),
    repo.labelRegister(),
    repo.statementReviews(),
    repo.openHolds(),
    repo.allPrintJobs(),
    repo.labelFixes(),
    repo.synonyms().catch(() => []),
    repo.unsettledPending(),
  ]);
  const byRecipe = new Map<string, string[]>();
  for (const l of lines) byRecipe.set(l.recipe_id, [...(byRecipe.get(l.recipe_id) ?? []), l.ingredient_id]);
  const names = new Map<string, string>();
  for (const id of [...new Set(register.map((r) => r.updated_by).filter((x): x is string => !!x))]) names.set(id, (await person(id)).displayName);
  return {
    market: settings.market,
    declareRefinedOils: settings.declareRefinedOils,
    synonyms: syns.map((s) => ({ allergen: s.allergen, term: s.term })),
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.name, code: s.code, qaEmail: s.qa_email })),
    ingredients: ingredients.map((i) => ({ id: i.id, name: i.name, itemCode: i.item_code, supplierId: i.supplier_id, supplierName: i.supplier_name ?? '', labelText: i.label_text ?? '', statement: i.statement ?? '' })),
    products: products.map((p) => ({ id: p.id, name: p.name, gtin: p.gtin, line: p.line, recipe: byRecipe.get(p.recipe_id) ?? [] })),
    labels: labels.map((l) => ({ id: l.id, productId: l.product_id, version: Number(l.version), ingredientsText: l.ingredients_text ?? '', containsLine: l.contains_line ?? '', palLine: l.pal_line ?? '' })),
    pal: register.map((r) => ({ productId: r.product_id, reason: r.pal_reason ?? '', source: r.pal_source ?? '', claims: r.claims ?? '', updatedBy: r.updated_by ? names.get(r.updated_by) : undefined, updatedAt: r.updated_at ? fromSqlDate(r.updated_at) : undefined })),
    statements: reviews.map((r) => ({ ingredientId: r.ingredient_id, statementDate: r.statement_date, reviewBy: r.review_by, requestKey: r.request_key, requestedAt: r.requested_at ? fromSqlDate(r.requested_at) : null, reconfirmedAt: r.reconfirmed_at ? fromSqlDate(r.reconfirmed_at) : null })),
    openHolds: holds.map((h) => ({ productId: h.product_id, issueKey: h.issue_key, allergen: h.allergen, kind: h.kind, requestKey: repo.safeJson<any>(h.evidence_json, {}).requestKey ?? '' })),
    // Questions nobody is being asked right now (no hold is open for them): the label check shows these.
    pending: pending
      .filter((q) => !holds.some((h) => h.product_id === q.product_id && h.change_id === q.change_id && h.allergen === q.allergen))
      .map((q) => {
        const ev = repo.safeJson<any>(q.evidence_json, {});
        return { changeId: q.change_id, requestKey: q.request_key, productId: q.product_id, ingredientId: ev.ingredientId ?? '', ingredientAfter: ev.ingredientAfter ?? '', summary: ev.summary ?? '' };
      })
      .filter((q) => q.ingredientId && q.ingredientAfter),
    printJobs: jobs.map((j) => ({ productId: j.product_id, issueKey: j.issue_key, status: j.status })),
    labelFixes: fixes.map((f) => ({ productId: f.product_id, labelId: f.label_version_id, issueKey: f.issue_key, state: f.state, containsLine: f.contains_line })),
  };
}
