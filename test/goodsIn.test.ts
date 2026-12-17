// Goods-in check: a delivered bag against the statement on file, and the change it opens.
import { describe, expect, it } from 'vitest';
import { demoSiteData } from '../src/shared/demoSiteData';
import { INGREDIENTS } from '../src/shared/catalog';
import { bagClaim, bagPanel, checkBag, codesIn, topParts } from '../src/shared/goodsIn';
import { analyzeOptions } from '../src/shared/registers';
import { runPure } from './harness';

const data = demoSiteData('2026-12-17');
const opts = analyzeOptions(data);
const bag = `OSTRANDER SEASONINGS
SEASONING 44   ITEM OST-644   LOT 24-1187
INGREDIENTS: SALT, ONION POWDER, SOY SAUCE POWDER (SOYBEANS, WHEAT, SALT), GARLIC POWDER, YEAST EXTRACT.
CONTAINS: SOY, WHEAT.
NET WT 25 KG
STORE IN A COOL DRY PLACE`;

describe('goods-in check', () => {
  it('finds the allergen nobody sent a notice about, and the labels that miss it', () => {
    const v = checkBag(data, 'ing-seasoning44', bag)!;
    expect(v.verdict).toBe('new_allergen');
    expect(v.added.map((a) => a.id).sort()).toEqual(['soy', 'wheat']);
    const crackers = v.products.find((p) => p.product === 'Sea Salt Crackers')!;
    expect(crackers.newAllergens).toEqual(['Soy']); // wheat is already on that label
    expect(crackers.printJobs.length).toBe(1);
    expect(v.canOpen).toBe(true);
  });

  it('passes every ingredient whose bag prints the statement on file', () => {
    for (const i of INGREDIENTS) {
      const v = checkBag(data, i.id, `INGREDIENTS: ${i.statement}.`)!;
      expect([i.name, v.verdict, v.added, v.vague]).toEqual([i.name, 'matches', [], []]);
    }
  });

  it('says when a label already misses an allergen the statement on file has', () => {
    expect(checkBag(data, 'ing-eggs', 'INGREDIENTS: WHOLE EGGS.')!.labelGaps).toEqual(['Ginger Snaps']);
  });

  it('counts an allergen that only the Contains line names', () => {
    const v = checkBag(data, 'ing-seasoning44', 'INGREDIENTS: SALT, ONION POWDER, GARLIC POWDER, YEAST EXTRACT. CONTAINS: MILK.')!;
    expect(v.added).toEqual([expect.objectContaining({ id: 'milk', containsOnly: true })]);
  });

  it('shows "may contain" apart and never holds for it', () => {
    const v = checkBag(data, 'ing-seasoning44', 'INGREDIENTS: SALT, ONION POWDER, GARLIC POWDER, YEAST EXTRACT. MAY CONTAIN PEANUTS. LOT 12. NET WT 25 KG')!;
    expect(v.verdict).toBe('matches');
    expect(v.mayContain).toEqual(['Peanut']);
  });

  it('asks about a vague part, and gives no verdict on an empty read', () => {
    const v = checkBag(data, 'ing-seasoning44', 'INGREDIENTS: SALT, ONION POWDER, GARLIC POWDER, YEAST EXTRACT, NATURAL FLAVOR.')!;
    expect(v.verdict).toBe('ask');
    expect(v.vague.join().toLowerCase()).toContain('natural flavor');
    const empty = checkBag(data, 'ing-seasoning44', 'INGREDIENTS: 12 .')!;
    expect(empty.verdict).toBe('unread');
    expect(empty.canOpen).toBe(false);
  });

  it('notices the wrong bag', () => {
    const other = checkBag(data, 'ing-salt', `ITEM KES-500 INGREDIENTS: SEA SALT.`)!;
    expect(other.otherCode?.itemCode).toBe('KES-500');
    expect(other.verdict).toBe('different');
    const gone = checkBag(data, 'ing-butter', 'INGREDIENTS: PALM OIL, SALT.')!;
    expect(gone.missing).toEqual(['Milk']);
  });

  it('finds the item by its code, however it is spaced', () => {
    expect(codesIn('item ost 644', data.ingredients).map((i) => i.id)).toEqual(['ing-seasoning44']);
    expect(codesIn('OST-6441', data.ingredients)).toEqual([]);
    expect(topParts('A, B (C, D), E.')).toEqual(['A', 'B (C, D)', 'E']);
    expect(bagPanel(bag)).not.toMatch(/LOT|NET WT|STORE/);
  });

  it('opens a change whose every field is quoted from the note, with the outcome the page showed', () => {
    for (const [id, text, name] of [['ing-seasoning44', bag, ''], ['ing-soynuts', 'INGREDIENTS: ROASTED PEANUTS.', ''], ['ing-soynuts', 'INGREDIENTS: PEANUTS, SALT. CONTAINS: PEANUTS AND MILK.', 'ROASTED PEANUT PIECES']] as const) {
      const ing = data.ingredients.find((i) => i.id === id)!;
      const c = bagClaim(ing, text, name, opts);
      const out = runPure(c.claim, c.note);
      const v = checkBag(data, id, text, name)!;
      expect(out.dropped).toBe(0);
      expect(out.matched).toEqual([id]);
      for (const p of v.products) expect(out.outcomes.find((o) => o.product === p.product)!.newAllergens.length).toBe(p.newAllergens.length);
      expect(out.outcomes.some((o) => o.newAllergens.length)).toBe(true);
    }
  });
});
