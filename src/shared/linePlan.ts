// Line plan: the run order on a shared production line that needs the fewest full allergen cleans, and what a
// supplier change newly brings to that line. A change to one product can matter to the labels of its
// neighbours, whose own recipes did not change at all.
import { allergensNamed, analyze, speciesIn, speciesLabel, type Trace } from '@may-contain/rules';
export { bestOrder, runPlan, type PlanStep, type RunPlan, type Trace } from '@may-contain/rules';
import type { SiteData } from './registerTypes';
import { allergenName, analyzeOptions, recipeOf, withAnnounced } from './registers';

export interface LineProduct {
  id: string;
  name: string;
  line: string;
  containsLine: string;
  palLine: string;
  traces: Trace[];
  /** Traces a supplier change brings that the recipe on file does not have yet. They count in `traces` too. */
  incoming: (Trace & { requestKey: string })[];
}

/** An allergen that no other product on the line has: the neighbours' cross-contact review starts here. */
export interface NewToLine {
  line: string;
  trace: Trace;
  requestKey: string;
  from: string;
  /** `warned`: its precautionary line names the allergen already. */
  neighbours: { id: string; name: string; palLine: string; warned: boolean }[];
}

export interface LinePlanView {
  lines: { line: string; products: LineProduct[] }[];
  newToLine: NewToLine[];
  note: string;
}

export const LINE_NOTE =
  'It plans by the allergens in today\'s recipes. A full clean means the allergen clean in your own procedure, checked the way you check it. A "may contain" line never removes a clean here, and dust, rework and shared tools are yours to judge.';

const traceOf = (allergen: string, market: SiteData['market'], species?: string): Trace => ({
  key: species ? `${allergen}:${species}` : allergen,
  label: species ? `${allergenName(allergen, market)} (${speciesLabel(species)})` : allergenName(allergen, market),
});
const vagueTrace = (term: string): Trace => ({ key: `?:${term.toLowerCase()}`, label: `"${term.toLowerCase()}", not broken down`, vague: true });

function tracesOf(text: string, data: SiteData): Trace[] {
  const opts = analyzeOptions(data);
  const a = analyze(text, opts);
  const species = speciesIn(text, opts);
  return [
    ...a.allergens.flatMap((id) => {
      const named = [...(species.get(id) ?? [])].sort();
      return named.length ? named.map((sp) => traceOf(id, data.market, sp)) : [traceOf(id, data.market)];
    }),
    ...[...new Set(a.unknowns.map((u) => u.term.toLowerCase()))].map(vagueTrace),
  ];
}

const uniq = <T extends { key: string }>(xs: T[]): T[] => [...new Map(xs.map((x) => [x.key, x])).values()];

/** Every product by line, with what it leaves behind: the recipe on file plus each change announced or on hold. */
export function linePlan(data: SiteData): LinePlanView {
  const labels = new Map(data.labels.map((l) => [l.productId, l]));
  const products = data.products
    .filter((p) => p.recipe.length)
    .map((p): LineProduct => {
      const onFile = tracesOf(recipeOf(data, p).text, data);
      const have = new Set(onFile.map((t) => t.key));
      const ahead = withAnnounced(data, p.id);
      const noted = ahead.notes.length ? tracesOf(recipeOf(ahead.data, p).text, data).map((t) => ({ ...t, requestKey: ahead.notes[0]!.requestKey })) : [];
      const held = data.openHolds
        .filter((h) => h.productId === p.id)
        .map((h) => ({ ...(h.kind === 'unknown' ? vagueTrace(h.allergen.replace(/^\?:?/, '') || 'a part') : traceOf(h.allergen, data.market)), requestKey: h.requestKey }));
      // A hold names the group; when the recipe has a named member of it, the new member still counts as new.
      // An open hold counts even when the recipe on file has the allergen by now: one product's answer updates the
      // shared ingredient, while this product's question, and its neighbours' review, are still open.
      const incoming = uniq([...noted.filter((t) => !have.has(t.key)), ...held]);
      const l = labels.get(p.id);
      return { id: p.id, name: p.name, line: p.line || 'No line set', containsLine: l?.containsLine ?? '', palLine: l?.palLine ?? '', traces: uniq([...onFile, ...incoming.map(({ requestKey: _k, ...t }) => t)]), incoming };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const lines = [...new Set(products.map((p) => p.line))].sort().map((line) => ({ line, products: products.filter((p) => p.line === line) }));
  const newToLine = lines.flatMap(({ line, products: ps }) => {
    const out = new Map<string, NewToLine>();
    for (const p of ps) {
      for (const t of p.incoming) {
        if (t.vague || ps.some((o) => o.id !== p.id && o.traces.some((x) => x.key.split(':')[0] === t.key.split(':')[0] && !o.incoming.some((i) => i.key === x.key)))) continue;
        const neighbours = ps.filter((o) => o.id !== p.id && !o.traces.some((x) => x.key === t.key)).map((o) => ({ id: o.id, name: o.name, palLine: o.palLine, warned: !!o.palLine && allergensNamed(o.palLine, data.market).some((a) => a === t.key.split(':')[0]) }))
          .sort((x, y) => Number(x.warned) - Number(y.warned));
        const { requestKey, ...trace } = t;
        if (neighbours.length && !out.has(t.key)) out.set(t.key, { line, trace, requestKey, from: p.name, neighbours });
      }
    }
    return [...out.values()];
  });
  return { lines, newToLine, note: LINE_NOTE };
}

