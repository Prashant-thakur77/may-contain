// Removing the demo never touches what a user imported: imported rows carry "-imp-" in their ids.
import { describe, expect, it } from 'vitest';
import { demoRowStatements } from '../src/db/repo';
import { validateImport, contextFrom, TEMPLATES, IMPORT_ORDER } from '../src/shared/importCsv';
import { demoSiteData } from '../src/shared/demoSiteData';

describe('demo removal', () => {
  it('scopes every master-data delete to rows that were not imported', () => {
    const all = demoRowStatements('all');
    for (const t of ['supplier', 'ingredient', 'recipe', 'product', 'label_version', 'recipe_line', 'label_register', 'statement_review']) {
      const st = all.find((x) => x.sql.startsWith(`DELETE FROM ${t} `));
      expect(st, t).toBeTruthy();
      expect(st!.sql).toMatch(/NOT LIKE '%-imp-%'/);
    }
    // The full removal deletes the projects, so everything in them goes
    expect(all.map((x) => x.sql)).toContain('DELETE FROM print_job');
  });

  it('keeping the projects deletes only demo jobs and the demo requests', () => {
    const keep = demoRowStatements('keepProjects', ['SUP-1', 'SUP-2']);
    expect(keep.map((x) => x.sql)).not.toContain('DELETE FROM print_job');
    expect(keep.find((x) => x.sql.startsWith('DELETE FROM print_job'))!.sql).toMatch(/product_id NOT LIKE '%-imp-%'/);
    const req = keep.find((x) => x.sql.startsWith('DELETE FROM supplier_change'))!;
    expect(req.params).toEqual(['SUP-1', 'SUP-2']);
    expect(keep.some((x) => x.sql === 'DELETE FROM supplier_change')).toBe(false);
  });

  it('every id an import writes carries the marker', () => {
    let ctx = { ...contextFrom(demoSiteData('2026-12-15')), labelPrintKey: 'LP' };
    const ids: string[] = [];
    for (const k of IMPORT_ORDER) {
      const v = validateImport(k, TEMPLATES[k].sample, ctx);
      for (const op of v.ops as any[]) for (const key of ['id', 'supplierId', 'recipeId', 'labelId']) if (op[key] && op.create !== false) ids.push(op[key]);
      // later files refer to the rows the earlier ones add
      for (const op of v.ops as any[]) {
        if (op.kind === 'ingredient') ctx = { ...ctx, ingredients: [...ctx.ingredients, { id: op.id, itemCode: op.itemCode }] };
        if (op.kind === 'product') ctx = { ...ctx, products: [...ctx.products, { id: op.id, gtin: op.gtin, name: op.name, recipeId: op.recipeId }] };
        if (op.kind === 'label') ctx = { ...ctx, labels: [...ctx.labels, { id: op.id, productId: op.productId, version: op.version }] };
      }
    }
    expect(ids.length).toBeGreaterThan(5);
    for (const id of ids) expect(id).toMatch(/-imp-/);
  });
});
