import { describe, it, expect, vi } from 'vitest';

const watch = vi.hoisted(() => ({
  getRecallWatch: vi.fn(),
  checkRecallNotice: vi.fn(),
}));
vi.mock('../src/registers/recallWatch', () => watch);
vi.mock('../src/registers/statements', () => ({ whatIfPreview: vi.fn() }));
const access = vi.hoisted(() => ({ canCoordinate: vi.fn() }));
vi.mock('../src/registers/labelCheck', () => access);
vi.mock('../src/db/repo', () => ({}));
vi.mock('../src/views', () => ({ listHolds: vi.fn(), holdDetail: vi.fn(), OPEN_STATES: [] }));
vi.mock('../src/pipeline/process', () => ({ siteUrl: vi.fn() }));
vi.mock('../src/settings', () => ({ getSettings: async () => ({ market: 'US' }), ruleOptions: async () => ({}) }));
vi.mock('../src/jira/access', () => ({ filterVisible: vi.fn(), canBrowseIssue: vi.fn() }));
vi.mock('../src/registers/linePlan', async () => {
  const { demoSiteData } = await import('../src/shared/demoSiteData');
  const { linePlan } = await import('../src/shared/linePlan');
  return { getLinePlan: async () => linePlan(demoSiteData('2026-12-15')) };
});
import { checkAction, linePlanAction, recallAction, forCoordinators } from '../src/rovo/actions';

const match = {
  recall: { recallNumber: 'pasted', date: '', firm: '', product: '', reason: '' },
  why: 'supplier', matchedWords: 'Ostrander Seasonings',
  allergens: [{ id: 'peanut', label: 'Peanut' }], notOnStatement: [{ id: 'peanut', label: 'Peanut' }],
  ingredient: { id: 'i1', name: 'Seasoning 44', itemCode: 'OST-644', supplierName: 'Ostrander Seasonings' },
  products: ['Harvest Crunch'],
};

describe('Rovo recall check', () => {
  it('matches pasted text and creates nothing', async () => {
    watch.checkRecallNotice.mockResolvedValue({ recall: match.recall, allergens: [{ id: 'peanut', label: 'Peanut' }], matches: [match] });
    const out: any = await recallAction({ text: 'Ostrander Seasonings recalls seasoning for undeclared peanut' });
    expect(out.allergens_named).toEqual(['Peanut']);
    expect(out.matches[0]).toMatchObject({ ingredient: 'Seasoning 44 (OST-644, Ostrander Seasonings)', why: 'The recall names this supplier', recall: 'the pasted notice', not_on_statement_on_file: ['Peanut'], open_reconfirmation_request: null });
    expect(out.next).toMatch(/creates nothing/);
  });

  it('returns the error message for a notice that is too short', async () => {
    watch.checkRecallNotice.mockRejectedValue(new Error('Paste the recall notice: the product and why it was recalled.'));
    const out: any = await recallAction({ text: 'peanut' });
    expect(out.message).toMatch(/Paste the recall notice/);
  });

  it('with no text, checks the shipped snapshot', async () => {
    watch.getRecallWatch.mockResolvedValue({ source: 'openFDA', fetchedAt: '2026-12-15T07:56:08Z', windowDays: 90, recallsChecked: 112, allergenRecalls: 78, matches: [], recent: [], canRequest: false });
    const out: any = await recallAction({});
    expect(out).toMatchObject({ snapshot_date: '2026-12-15', recalls_checked: 112, matches: [] });
    expect(out.message).toMatch(/No recent FDA allergen recall/);
  });
});

describe('Rovo answers about recipes and statements', () => {
  it('go only to people who can see the Label print project', async () => {
    const fn = vi.fn(async () => ({ products: ['Harvest Crunch'] }));
    access.canCoordinate.mockResolvedValue(false);
    expect(await forCoordinators(fn)({}, 'guest')).toEqual({ message: expect.stringContaining('Label print project') });
    expect(fn).not.toHaveBeenCalled();
    access.canCoordinate.mockResolvedValue(true);
    expect(await forCoordinators(fn)({ a: 1 }, 'coordinator')).toEqual({ products: ['Harvest Crunch'] });
    expect(fn).toHaveBeenCalledWith({ a: 1 }, 'coordinator');
  });
});

describe('Rovo ingredient check', () => {
  it('reads a pasted panel: the list, what the Contains line leaves out and the may-contain sentence', async () => {
    const out: any = await checkAction({ text: 'INGREDIENTS: WHEAT FLOUR, BUTTER, SALT. CONTAINS: WHEAT. MAY CONTAIN PEANUTS.' });
    expect([...out.allergens].sort()).toEqual(['Milk', 'Wheat']);
    expect(out).toMatchObject({ printed_contains_line: 'CONTAINS: WHEAT', in_the_list_but_not_declared: ['Milk'], may_contain: ['Peanut'] });
  });

  it('a bare list has no label lines to report', async () => {
    const out: any = await checkAction({ text: 'ROASTED PEANUTS (PEANUTS, SALT)' });
    expect(out.allergens).toEqual(['Peanut']);
    expect(out).not.toHaveProperty('printed_contains_line');
    expect(out).not.toHaveProperty('may_contain');
  });
});

describe('Rovo line plan', () => {
  it('gives the order with the fewest cleans and says why each clean is there', async () => {
    const out: any = await linePlanAction({ line: 'cookies' });
    expect(out.lines).toHaveLength(1);
    const l = out.lines[0];
    expect(l.fewest_full_cleans).toBeLessThan(l.cleans_in_name_order);
    expect(l.run_order.filter((s: any) => s.clean_first)).toHaveLength(l.fewest_full_cleans);
    expect(l.run_order.every((s: any) => !s.clean_first || s.because_still_on_the_line.length > 0)).toBe(true);
  });

  it('names the lines on file when the line is unknown', async () => {
    const out: any = await linePlanAction({ line: 'pies' });
    expect(out.lines_on_file).toContain('Cookies');
  });
});
