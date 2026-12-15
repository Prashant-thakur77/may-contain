// The Hartwell Bakehouse master data as SiteData, exactly as "Build demo" writes it to Forge SQL
// (catalog plus demoSeeds). Used by the unit tests and the UI's mock backend.
import { INGREDIENTS, PRODUCTS, SUPPLIERS } from './catalog';
import { REGISTER_SEEDS, seededContains, seededIngredient, seededPal, seededPrinted, statementSeeds } from './demoSeeds';
import type { SiteData } from './registerTypes';
import type { Market } from './types';

export function demoSiteData(today: string, opts: { market?: Market } = {}): SiteData {
  const suppliers = new Map(SUPPLIERS.map((s) => [s.id, s]));
  return {
    market: opts.market ?? 'US',
    declareRefinedOils: false,
    synonyms: [],
    suppliers: SUPPLIERS.map((s) => ({ id: s.id, name: s.name, code: s.code, qaEmail: s.qaEmail })),
    ingredients: INGREDIENTS.map(seededIngredient).map((i) => ({ id: i.id, name: i.name, itemCode: i.itemCode, supplierId: i.supplierId, supplierName: suppliers.get(i.supplierId)?.name ?? '', labelText: i.label, statement: i.statement })),
    products: PRODUCTS.map((p) => ({ id: p.id, name: p.name, gtin: p.gtin, line: p.line, recipe: [...p.recipe] })),
    labels: PRODUCTS.map((p) => ({ id: `lbl-${p.id.slice(4)}-v${p.labelVersion}`, productId: p.id, version: p.labelVersion, ingredientsText: seededPrinted(p), containsLine: seededContains(p), palLine: seededPal(p) })),
    pal: REGISTER_SEEDS.map((r) => ({ productId: r.productId, reason: r.reason, source: r.source, claims: r.claims })),
    statements: statementSeeds(today).map((s) => ({ ...s, requestKey: null, requestedAt: null, reconfirmedAt: null })),
    openHolds: [],
    printJobs: PRODUCTS.filter((p) => p.printJob).map((p, i) => ({ productId: p.id, issueKey: `LP-${i + 1}`, status: 'Ready' })),
    labelFixes: [],
  };
}
