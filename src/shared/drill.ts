// Hold drill: a fire drill for allergen changes. It asks the person a real hold would ask, about a made-up
// change, and measures how long the answer takes and whether every affected label was found. Nothing is held.
import { ALLERGENS, analyze, marketAllergens } from '@may-contain/rules';
import type { SiteData } from './registerTypes';
import { allergenName, analyzeOptions, recipeOf } from './registers';

export type DrillChoice = 'change_label' | 'reject' | 'not_affected';

export interface DrillOption {
  id: string;
  label: string;
}

export interface DrillScenario {
  ingredientId: string;
  ingredient: string;
  supplier: string;
  allergen: string;
  allergenLabel: string;
  /** The label whose owner is asked. */
  productId: string;
  product: string;
  /** Every product whose label the change would touch. */
  affected: DrillOption[];
}

export interface DrillRow {
  id: string;
  issue: { key: string; url: string };
  ingredient: string;
  supplier: string;
  allergenLabel: string;
  product: string;
  owner: string;
  ownerReason: string;
  /** The person looking at the page is the one asked. */
  yours: boolean;
  state: 'open' | 'answered' | 'missed';
  startedAt: string;
  startedBy: string;
  minutes?: number;
  overdue?: boolean;
  /** Only after the answer. */
  result?: DrillResult;
}

export interface DrillResult {
  choice: DrillChoice | '';
  found: string[];
  missed: string[];
  extra: string[];
  stopped: boolean;
  full: boolean;
}

export interface ReadyRow {
  productId: string;
  product: string;
  line: string;
  who: string;
  how: 'label_owner' | 'line_backup' | 'default_backup' | 'setup_admin' | 'none';
  /** The label names an owner whose Jira account is closed or is not a person. */
  ownerGone: boolean;
}

export interface DrillView {
  open: DrillRow[];
  history: DrillRow[];
  stats: { answered: number; missed: number; medianMinutes: number | null; full: number };
  targetMinutes: number;
  products: DrillOption[];
  ingredients: DrillOption[];
  allergens: DrillOption[];
  suggestion: { ingredientId: string; allergen: string } | null;
  ready: ReadyRow[];
}

/** The products a made-up change would touch: they use the ingredient, and their recipe has no such allergen today. */
export function drillScenario(data: SiteData, ingredientId: string, allergen: string, only?: string): DrillScenario | null {
  const ing = data.ingredients.find((i) => i.id === ingredientId);
  if (!ing || !marketAllergens(data.market).includes(allergen as never)) return null;
  const opts = analyzeOptions(data);
  const labelled = new Set(data.labels.map((l) => l.productId));
  const affected = data.products.filter((p) => p.recipe.includes(ing.id) && labelled.has(p.id) && !analyze(recipeOf(data, p).text, opts).allergens.includes(allergen as never)).sort((a, b) => a.name.localeCompare(b.name));
  if (!affected.length) return null;
  const waiting = new Set(data.printJobs.filter((j) => j.status !== 'Printed').map((j) => j.productId));
  const target = affected.find((p) => p.id === only) ?? affected.find((p) => waiting.has(p.id)) ?? affected[0]!;
  return { ingredientId, ingredient: `${ing.name} (${ing.itemCode})`, supplier: ing.supplierName, allergen, allergenLabel: allergenName(allergen, data.market), productId: target.id, product: target.name, affected: affected.map((p) => ({ id: p.id, label: p.name })) };
}

/**
 * A first drill worth running: an ingredient made of at least three things, where a supplier could really change one,
 * and the allergen that would touch the most labels without touching every label.
 */
export function suggestDrill(data: SiteData): { ingredientId: string; allergen: string } | null {
  let best: { ingredientId: string; allergen: string; n: number } | null = null;
  const mixed = data.ingredients.filter((i) => i.labelText.split(',').length > 2);
  for (const i of mixed.length ? mixed : data.ingredients) {
    for (const allergen of ['milk', 'soy', 'peanut', 'egg']) {
      const n = drillScenario(data, i.id, allergen)?.affected.length ?? 0;
      if (n && n <= Math.max(1, data.products.length / 2) && n > (best?.n ?? 0)) best = { ingredientId: i.id, allergen, n };
    }
  }
  return best && { ingredientId: best.ingredientId, allergen: best.allergen };
}

/** Mark an answer. `expected` was worked out when the drill started. */
export function markDrill(expected: DrillOption[], choice: DrillChoice, picked: string[], products: DrillOption[]): DrillResult {
  const want = new Set(expected.map((e) => e.id));
  const got = new Set(picked);
  const missed = expected.filter((e) => !got.has(e.id)).map((e) => e.label);
  const extra = products.filter((p) => got.has(p.id) && !want.has(p.id)).map((p) => p.label);
  const stopped = choice !== 'not_affected';
  return { choice, found: expected.filter((e) => got.has(e.id)).map((e) => e.label), missed, extra, stopped, full: stopped && !missed.length && !extra.length };
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : Math.round(((s[m - 1]! + s[m]!) / 2) * 10) / 10;
}

export const minutesBetween = (from: string, to: string): number => Math.max(0, Math.round(((Date.parse(to) - Date.parse(from)) / 60000) * 10) / 10);

export const allergenChoices = (market: SiteData['market']): DrillOption[] => marketAllergens(market).filter((id) => id in ALLERGENS).map((id) => ({ id, label: allergenName(id, market) }));

export const drillQuestion = (d: { supplier: string; ingredient: string; allergenLabel: string; product: string }): string =>
  `Suppose ${d.supplier || 'the supplier'} writes today: ${d.ingredient} now contains ${d.allergenLabel.toLowerCase()}. What do you do with the ${d.product} label, and which other labels does it touch?`;

export function drillStats(rows: DrillRow[]): DrillView['stats'] {
  const done = rows.filter((r) => r.state === 'answered');
  return { answered: done.length, missed: rows.filter((r) => r.state === 'missed').length, medianMinutes: median(done.map((r) => r.minutes ?? 0)), full: done.filter((r) => r.result?.full).length };
}
