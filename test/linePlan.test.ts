// Line plan: the order with the fewest cleans is the true minimum, and a change reaches the line's neighbours.
import { describe, expect, it } from 'vitest';
import { demoSiteData } from '../src/shared/demoSiteData';
import { bestOrder, linePlan, runPlan, type Trace } from '../src/shared/linePlan';

const t = (key: string): Trace => ({ key, label: key });
const item = (id: string, keys: string) => ({ id, name: id, traces: [...keys].map(t) });

const permutations = <T,>(xs: T[]): T[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));

describe('run order', () => {
  it('needs a clean only when something left behind is not in the next product', () => {
    const r = runPlan([item('a', 'w'), item('b', 'wm'), item('c', 'w'), item('d', 'wm')]);
    expect(r.steps.map((s) => s.clean)).toEqual([false, false, true, false]);
    expect(r.steps[2]!.left.map((x) => x.key)).toEqual(['m']);
    expect(r.cleans).toBe(1);
  });

  it('finds the fewest cleans there can be: every order tried, 400 random days', () => {
    let seed = 20261217;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let day = 0; day < 400; day += 1) {
      const n = 1 + Math.floor(rnd() * 6);
      const items = Array.from({ length: n }, (_, i) => item(`p${i}`, [...'wmsept'].filter(() => rnd() < 0.45).join('')));
      const best = bestOrder(items);
      expect(new Set(best.map((x) => x.id)).size).toBe(n);
      expect(runPlan(best).cleans).toBe(Math.min(...permutations(items).map((o) => runPlan(o).cleans)));
    }
  });

  it('counts nuts by name: almond after pecan is a clean', () => {
    const r = runPlan([{ id: 'a', name: 'a', traces: [t('tree_nut:pecan')] }, { id: 'b', name: 'b', traces: [t('tree_nut:almond')] }]);
    expect(r.cleans).toBe(1);
  });
});

describe('the line on the demo data', () => {
  const data = demoSiteData('2026-12-17');

  it('groups products by line and beats the alphabetical order', () => {
    const v = linePlan({ ...data, openHolds: [] });
    expect(v.lines.map((l) => l.line)).toEqual(['Bars', 'Cookies', 'Crackers']);
    const cookies = v.lines[1]!.products;
    expect(runPlan(bestOrder(cookies)).cleans).toBeLessThan(runPlan(cookies).cleans);
    expect(v.newToLine).toEqual([]);
  });

  it('shows the neighbours an allergen on hold is new to', () => {
    const v = linePlan({ ...data, openHolds: [{ productId: 'prd-harvest', issueKey: 'LP-1', allergen: 'peanut', kind: 'allergen', requestKey: 'SUP-1' }] });
    expect(v.newToLine).toHaveLength(1);
    expect(v.newToLine[0]).toMatchObject({ line: 'Cookies', from: 'Harvest Crunch Cookies', requestKey: 'SUP-1', trace: { key: 'peanut' } });
    expect(v.newToLine[0]!.neighbours.map((n) => n.name)).toContain('Ginger Snaps');
    expect(v.newToLine[0]!.neighbours.map((n) => n.name)).not.toContain('Harvest Crunch Cookies');
    const bars = linePlan({ ...data, openHolds: [{ productId: 'prd-honeyoat', issueKey: 'LP-2', allergen: 'peanut', kind: 'allergen', requestKey: 'SUP-1' }] }).newToLine[0]!;
    expect(bars.neighbours.map((n) => [n.name, n.warned])).toEqual([['Cocoa Crunch Bars', false], ['Maple Pecan Bars', true]]);
  });

  it('still names the neighbours when another product\'s answer has already updated the shared ingredient', () => {
    const ingredients = data.ingredients.map((i) => (i.id === 'ing-soynuts' ? { ...i, labelText: 'ROASTED PEANUTS (PEANUTS, SALT)' } : i));
    const v = linePlan({ ...data, ingredients, openHolds: [{ productId: 'prd-honeyoat', issueKey: 'LP-2', allergen: 'peanut', kind: 'allergen', requestKey: 'SUP-1' }] });
    expect(v.newToLine.map((n) => [n.line, n.from])).toEqual([['Bars', 'Honey Oat Bars']]);
  });

  it('says nothing is new when a neighbour has the allergen already', () => {
    const v = linePlan({ ...data, openHolds: [{ productId: 'prd-lemon', issueKey: 'LP-7', allergen: 'soy', kind: 'allergen', requestKey: 'SUP-2' }] });
    expect(v.newToLine).toEqual([]);
  });

  it('keeps a part nobody has broken down as its own residue', () => {
    const d = { ...data, openHolds: [], ingredients: data.ingredients.map((i) => (i.id === 'ing-ginger' ? { ...i, labelText: 'GROUND GINGER (GINGER, NATURAL FLAVOR)' } : i)) };
    const ginger = linePlan(d).lines.flatMap((l) => l.products).find((p) => p.id === 'prd-ginger')!;
    expect(ginger.traces.filter((x) => x.vague)).toHaveLength(1);
  });
});
