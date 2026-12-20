// Run order on a shared production line: the cleans an order needs, and an order with the fewest.

export interface RunPlan {
  steps: PlanStep[];
  cleans: number;
}

export interface PlanStep {
  id: string;
  name: string;
  /** A full clean is needed before this product runs. */
  clean: boolean;
  /** What is left on the line that this product does not contain. */
  left: Trace[];
}

/** One thing a product leaves on the line: an allergen, a named nut or fish, or a part nobody has broken down. */
export interface Trace {
  key: string;
  label: string;
  vague?: boolean;
}

/** Anything with a name and the allergens it leaves on the line. */
export interface RunItem {
  id: string;
  name: string;
  traces: readonly Trace[];
}

type Item = RunItem;

/** The cleans one given order needs, starting from a clean line. What is left builds up until the next clean. */
export function runPlan(order: readonly Item[]): RunPlan {
  let onLine = new Map<string, Trace>();
  const steps = order.map((p): PlanStep => {
    const has = new Set(p.traces.map((t) => t.key));
    const left = [...onLine.values()].filter((t) => !has.has(t.key));
    if (left.length) onLine = new Map();
    for (const t of p.traces) onLine.set(t.key, t);
    return { id: p.id, name: p.name, clean: left.length > 0, left };
  });
  return { steps, cleans: steps.filter((s) => s.clean).length };
}

/**
 * An order with the fewest cleans there can be. No clean is needed between two products when the second has
 * everything the first leaves behind, so a day without cleans is a chain of growing allergen sets, and the
 * fewest cleans is the fewest chains that cover every product, less one. That is the products minus a maximum
 * matching (Dilworth), so this is exact, not a guess.
 */
export function bestOrder<T extends Item>(products: readonly T[]): T[] {
  const sets = products.map((p) => new Set(p.traces.map((t) => t.key)));
  const n = products.length;
  const within = (a: number, b: number) => [...sets[a]!].every((k) => sets[b]!.has(k));
  // Equal sets go by position, so the relation has no loops
  const before = (a: number, b: number) => a !== b && within(a, b) && (sets[a]!.size < sets[b]!.size || a < b);
  const next: number[] = Array(n).fill(-1);
  const prev: number[] = Array(n).fill(-1);
  const extend = (a: number, seen: Set<number>): boolean => {
    for (let b = 0; b < n; b += 1) {
      if (seen.has(b) || !before(a, b)) continue;
      seen.add(b);
      if (prev[b] === -1 || extend(prev[b]!, seen)) {
        next[a] = b;
        prev[b] = a;
        return true;
      }
    }
    return false;
  };
  for (let a = 0; a < n; a += 1) extend(a, new Set());
  const chains: number[][] = [];
  for (let i = 0; i < n; i += 1) {
    if (prev[i] !== -1) continue;
    const chain: number[] = [];
    for (let j = i; j !== -1; j = next[j]!) chain.push(j);
    chains.push(chain);
  }
  // Fewest allergens first
  chains.sort((a, b) => sets[a[a.length - 1]!]!.size - sets[b[b.length - 1]!]!.size || sets[a[0]!]!.size - sets[b[0]!]!.size);
  return chains.flat().map((i) => products[i]!);
}
