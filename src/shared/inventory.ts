// What is loaded, and whether one item can be taken out. Used by the Import page, its resolver and the mock.
// An item is never removed while something still depends on it: an ingredient in a recipe, or a product with
// an open question, an open label fix or a print job that has not gone to print.
import type { InventoryItem, InventoryKind, SiteData } from './registerTypes';

const UNPRINTED = ['Draft', 'Ready', 'On hold'];
const imported = (id: string) => id.includes('-imp-');
const list = (xs: string[], max = 3) => (xs.length > max ? `${xs.slice(0, max).join(', ')} and ${xs.length - max} more` : xs.join(', '));
const DEMO_ROW = 'Part of the demo. Remove the demo on the Start page to take it out.';

export function inventory(d: SiteData): InventoryItem[] {
  const out: InventoryItem[] = [];
  for (const i of d.ingredients) {
    const uses = d.products.filter((p) => p.recipe.includes(i.id)).map((p) => p.name);
    out.push({
      kind: 'ingredient',
      id: i.id,
      name: i.name,
      code: i.itemCode,
      detail: uses.length ? `Used in ${uses.length} recipe${uses.length === 1 ? '' : 's'}` : 'Not used in any recipe',
      blocked: !imported(i.id) ? DEMO_ROW : uses.length ? `Still in the recipe of ${list(uses)}. Import a recipe without it, or remove the product first.` : null,
    });
  }
  for (const p of d.products) {
    const holds = [...new Set(d.openHolds.filter((h) => h.productId === p.id).map((h) => h.issueKey))];
    const fixes = d.labelFixes.filter((f) => f.productId === p.id && f.state === 'open').map((f) => f.issueKey);
    const jobs = d.printJobs.filter((j) => j.productId === p.id && UNPRINTED.includes(j.status)).map((j) => j.issueKey);
    const label = d.labels.find((l) => l.productId === p.id);
    const why = holds.length
      ? `An allergen question is open on ${list(holds)}. Answer it first.`
      : fixes.length
        ? `A label fix is open: ${list(fixes)}. Finish it first.`
        : jobs.length
          ? `${list(jobs)} ${jobs.length === 1 ? 'has' : 'have'} not gone to print. Print or delete ${jobs.length === 1 ? 'it' : 'them'} in Jira first.`
          : null;
    out.push({
      kind: 'product',
      id: p.id,
      name: p.name,
      code: p.gtin,
      detail: [p.recipe.length ? `${p.recipe.length} ingredient${p.recipe.length === 1 ? '' : 's'}` : 'No recipe', label ? `label v${label.version}` : 'no current label'].join(', '),
      blocked: !imported(p.id) ? DEMO_ROW : why,
    });
  }
  return out;
}

/** The item to remove, or the reason it cannot be. */
export function removable(d: SiteData, kind: unknown, id: unknown): { item: InventoryItem } | { refusal: string } {
  const item = inventory(d).find((x) => x.kind === (kind as InventoryKind) && x.id === id);
  if (!item) return { refusal: 'That item is not in May Contain any more. Reload the page.' };
  return item.blocked ? { refusal: `${item.name} was not removed. ${item.blocked}` } : { item };
}
