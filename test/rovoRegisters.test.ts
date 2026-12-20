// The Rovo label check and statement review: real register logic on the demo data, red and overdue first,
// and nothing created.
import { describe, expect, it, vi } from 'vitest';
import { demoSiteData } from '../src/shared/demoSiteData';
import { labelCheck, statementRegister } from '../src/shared/registers';

const DATA = demoSiteData('2026-12-15');
const canCoordinate = vi.fn(async () => true);
vi.mock('../src/registers/labelCheck', () => ({ canCoordinate, getLabelCheck: async () => ({ ...labelCheck(DATA), canFix: true }) }));
vi.mock('../src/registers/statements', () => ({ whatIfPreview: vi.fn(), getStatements: async () => ({ ...statementRegister(DATA, '2026-12-20'), canRequest: true }) }));
vi.mock('../src/registers/linePlan', () => ({ getLinePlan: vi.fn() }));
vi.mock('../src/registers/recallWatch', () => ({ getRecallWatch: vi.fn(), checkRecallNotice: vi.fn() }));
vi.mock('../src/registers/goodsIn', () => ({ checkDeliveredBag: vi.fn(), openFromBag: vi.fn() }));
vi.mock('../src/registers/drill', () => ({ startDrill: vi.fn() }));
vi.mock('../src/registers/data', () => ({ loadSiteData: async () => DATA }));
vi.mock('../src/answers', () => ({ sendSupplierChange: vi.fn() }));
vi.mock('../src/db/repo', () => ({}));
vi.mock('../src/views', () => ({ listHolds: vi.fn(), holdDetail: vi.fn(), OPEN_STATES: [] }));
vi.mock('../src/pipeline/process', () => ({ siteUrl: vi.fn() }));
vi.mock('../src/settings', () => ({ getSettings: async () => ({ market: 'US' }), ruleOptions: async () => ({}) }));
vi.mock('../src/jira/access', () => ({ filterVisible: vi.fn(), canBrowseIssue: vi.fn() }));

const { labelCheckAction, statementsAction, forCoordinators } = await import('../src/rovo/actions');

describe('Label check in chat', () => {
  it('lists the labels that need attention, red first, each finding with its words, rule and source', async () => {
    const r: any = await labelCheckAction({});
    const all = labelCheck(DATA);
    expect(r.counts).toEqual(all.counts);
    expect(r.labels.length).toBe(Math.min(25, all.rows.filter((x) => x.status !== 'green').length));
    expect(r.labels.every((l: any) => l.status !== 'green')).toBe(true);
    const ranks = r.labels.map((l: any) => ({ red: 0, amber: 1 })[l.status as 'red' | 'amber']);
    expect(ranks).toEqual([...ranks].sort((a: number, b: number) => a - b));
    for (const l of r.labels.filter((x: any) => x.status === 'red')) {
      expect(l.findings.length).toBeGreaterThan(0);
      for (const f of l.findings) expect(f).toMatchObject({ rule: expect.any(String), source: expect.any(String) });
    }
  });

  it('answers for one product, green included, and says when nothing matches', async () => {
    const green = labelCheck(DATA).rows.find((x) => x.status === 'green');
    if (green) {
      const r: any = await labelCheckAction({ product: green.product });
      expect(r.labels.map((l: any) => l.product)).toContain(green.product);
    }
    expect(await labelCheckAction({ product: 'Moon cheese' })).toMatchObject({ message: expect.stringMatching(/No product/) });
  });

  it('is for coordinators only', async () => {
    canCoordinate.mockResolvedValueOnce(false);
    expect(await forCoordinators(labelCheckAction)({}, 'x')).toMatchObject({ message: expect.stringMatching(/Label print project/) });
  });
});

describe('Statements due in chat', () => {
  it('puts overdue statements first and counts the current ones', async () => {
    const r: any = await statementsAction({});
    const all = statementRegister(DATA, '2026-12-20');
    expect(r.counts).toEqual(all.counts);
    expect(r.current).toBe(all.rows.filter((x) => x.status === 'current').length);
    const firstNot = r.needs_attention.findIndex((x: any) => x.status !== 'overdue');
    if (firstNot > 0) expect(r.needs_attention.slice(firstNot).every((x: any) => x.status !== 'overdue')).toBe(true);
    expect(r.needs_attention.every((x: any) => x.status !== 'current')).toBe(true);
  });

  it('filters by supplier or item code', async () => {
    const row = statementRegister(DATA, '2026-12-20').rows[0];
    const r: any = await statementsAction({ supplier: row.itemCode });
    expect((r.needs_attention.length + r.current)).toBe(1);
    expect(await statementsAction({ supplier: 'Nobody Ltd' })).toMatchObject({ message: expect.stringMatching(/No supplier/) });
  });
});
