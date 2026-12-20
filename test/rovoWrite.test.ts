// The Rovo actions that change something: they run as the person, pass the note word for word, and report a
// refusal as a message instead of failing the chat.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoSiteData } from '../src/shared/demoSiteData';
import { checkBag } from '../src/shared/goodsIn';

const st = vi.hoisted(() => ({ sent: [] as any[], bags: [] as any[], opened: [] as string[], drills: [] as any[], refuse: '' }));
const DATA = demoSiteData('2026-12-15');
class UserError extends Error { constructor(public code: string, m: string) { super(m); } }

vi.mock('../src/answers', () => ({
  UserError,
  sendSupplierChange: async (accountId: string, p: any) => {
    if (st.refuse) throw new UserError('forbidden', st.refuse);
    st.sent.push({ accountId, ...p });
    return { requestKey: 'SUP-9', requestUrl: 'https://site/browse/SUP-9', changeId: 'c', duplicate: false };
  },
}));
vi.mock('../src/registers/data', () => ({ loadSiteData: async () => DATA }));
vi.mock('../src/registers/goodsIn', () => ({
  checkDeliveredBag: async (accountId: string, p: any) => {
    st.bags.push({ accountId, ...p });
    if (!p.ingredientId) return { pick: [] };
    return { id: 'gi-1', check: checkBag(DATA, p.ingredientId, p.text, '') };
  },
  openFromBag: async (_a: string, id: string) => (st.opened.push(id), { requestKey: 'SUP-10', url: 'https://site/browse/SUP-10', changeId: 'c', duplicate: false }),
}));
vi.mock('../src/registers/drill', () => ({ startDrill: async (accountId: string, p: any) => (st.drills.push({ accountId, ...p }), { issueKey: 'LP-40', url: 'u', owner: 'Jordan Reyes' }) }));
vi.mock('../src/registers/linePlan', () => ({ getLinePlan: vi.fn() }));
vi.mock('../src/registers/statements', () => ({ whatIfPreview: vi.fn() }));
vi.mock('../src/registers/recallWatch', () => ({ getRecallWatch: vi.fn(), checkRecallNotice: vi.fn() }));
const canCoordinate = vi.fn(async () => true);
vi.mock('../src/registers/labelCheck', () => ({ canCoordinate }));
vi.mock('../src/db/repo', () => ({}));
vi.mock('../src/views', () => ({ listHolds: vi.fn(), holdDetail: vi.fn(), OPEN_STATES: [] }));
vi.mock('../src/pipeline/process', () => ({ siteUrl: vi.fn() }));
vi.mock('../src/settings', () => ({ getSettings: async () => ({ market: 'US' }), ruleOptions: async () => ({}) }));
vi.mock('../src/jira/access', () => ({ filterVisible: vi.fn(), canBrowseIssue: vi.fn() }));

const { bagAction, drillAction, fileChangeAction } = await import('../src/rovo/actions');

beforeEach(() => Object.assign(st, { sent: [], bags: [], opened: [], drills: [], refuse: '' }));

describe('File a supplier change', () => {
  it('files the note word for word, as the person in chat', async () => {
    const note = 'From March our Seasoning 44 (item OST-644) will include whey powder for a creamier taste.';
    const r: any = await fileChangeAction({ note }, 'acc-1');
    expect(r).toMatchObject({ done: true, request: 'SUP-9' });
    expect(st.sent).toEqual([{ accountId: 'acc-1', text: note, supplier: undefined }]);
  });

  it('asks for the whole note, and passes a refusal on as a message', async () => {
    expect(await fileChangeAction({ note: 'peanuts now' }, 'a')).toMatchObject({ done: false });
    st.refuse = 'Only a Jira admin or someone who can see the Label print project can send a supplier change.';
    expect(await fileChangeAction({ note: 'x'.repeat(40) }, 'a')).toMatchObject({ done: false, message: st.refuse });
  });

  it('files nothing for someone who cannot see the Label print project', async () => {
    canCoordinate.mockResolvedValueOnce(false);
    expect(await fileChangeAction({ note: 'x'.repeat(40) }, 'a')).toMatchObject({ done: false, message: expect.stringMatching(/Label print project/) });
    expect(st.sent).toEqual([]);
  });
});

describe('Check a delivered bag', () => {
  const bag = 'OSTRANDER  SEASONING 44  ITEM OST-644  INGREDIENTS: SALT, ONION POWDER, SOY SAUCE POWDER (SOYBEANS, WHEAT, SALT), GARLIC POWDER, YEAST EXTRACT.';

  it('names the allergen nobody announced, and opens the change only when asked', async () => {
    const r: any = await bagAction({ bagText: bag, ingredient: 'OST-644' }, 'a');
    expect(r.verdict).toBe('new_allergen');
    expect(r.new_allergens.map((x: any) => x.allergen)).toContain('Soy');
    expect(r.next).toMatch(/open the supplier change/);
    expect(st.opened).toEqual([]);
    const o: any = await bagAction({ bagText: bag, ingredient: 'OST-644', openChange: true }, 'a');
    expect(o).toMatchObject({ request: 'SUP-10' });
    expect(st.opened).toEqual(['gi-1']);
  });

  it('asks which item when the text does not say', async () => {
    expect(await bagAction({ bagText: 'salt, soy' }, 'a')).toMatchObject({ done: false, message: expect.stringMatching(/Say which ingredient/) });
    expect(await bagAction({ bagText: bag, ingredient: 'XYZ-1' }, 'a')).toMatchObject({ done: false });
  });
});

describe('Start a hold drill', () => {
  it('finds the ingredient and the allergen by their names', async () => {
    const r: any = await drillAction({ ingredient: 'BRN-100', allergen: 'Milk' }, 'a');
    expect(r).toMatchObject({ done: true, issue: 'LP-40', asked: 'Jordan Reyes' });
    expect(st.drills).toEqual([{ accountId: 'a', ingredientId: 'ing-flour', allergen: 'milk' }]);
    await drillAction({ ingredient: 'pecan', allergen: 'peanuts' }, 'a');
    expect(st.drills[1]).toMatchObject({ ingredientId: 'ing-pecans', allergen: 'peanut' });
    await drillAction({ ingredient: 'pecan', allergen: 'Sesame seeds' }, 'a');
    expect(st.drills[2]).toMatchObject({ allergen: 'sesame' });
  });

  it('says which allergens it knows', async () => {
    expect(await drillAction({ ingredient: 'BRN-100', allergen: 'moonlight' }, 'a')).toMatchObject({ done: false, message: expect.stringMatching(/Milk/) });
  });
});
