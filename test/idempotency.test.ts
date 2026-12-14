import { describe, it, expect, vi, beforeEach } from 'vitest';

const state: { changes: Map<string, any>; holds: Map<string, any[]> } = { changes: new Map(), holds: new Map() };
vi.mock('@forge/events', () => ({ Queue: class {} }));
vi.mock('@forge/kvs', () => ({ kvs: {} }));
vi.mock('@forge/llm', () => ({ chat: async () => { throw new Error('no model in tests'); } }));
vi.mock('@forge/realtime', () => ({ publishGlobal: async () => undefined, signRealtimeToken: async () => ({ token: '' }) }));
vi.mock('../src/db/repo', () => ({
  changeByIdem: async (k: string) => state.changes.get(k) ?? null,
  holdsForChange: async (id: string) => state.holds.get(id) ?? [],
}));

const { idemKeyFor } = await import('../src/pipeline/process');
const old = '2026-01-01 00:00:00';

describe('idempotency key', () => {
  beforeEach(() => {
    state.changes.clear();
    state.holds.clear();
  });

  it('is the same for notes that differ only in case and spacing', async () => {
    expect(await idemKeyFor('Replacing  soy nuts\nwith PEANUTS')).toBe(await idemKeyFor('replacing soy nuts with peanuts'));
  });

  it('returns the existing key while the earlier change still has open holds', async () => {
    const k = await idemKeyFor('note A');
    state.changes.set(k, { id: 'c1', created_at: old });
    state.holds.set('c1', [{ state: 'open' }]);
    expect(await idemKeyFor('note A')).toBe(k);
  });

  it('gives a fresh key once the earlier change is closed and old', async () => {
    const k = await idemKeyFor('note B');
    state.changes.set(k, { id: 'c2', created_at: old });
    state.holds.set('c2', [{ state: 'answered' }]);
    expect(await idemKeyFor('note B')).toBe(`${k}:1`);
  });
});
