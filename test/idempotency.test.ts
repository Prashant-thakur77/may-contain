import { describe, it, expect, vi, beforeEach } from 'vitest';

const state: { changes: Map<string, any>; holds: Map<string, any[]>; events: any[]; comments: any[]; queued: any[] } = { changes: new Map(), holds: new Map(), events: [], comments: [], queued: [] };
vi.mock('@forge/events', () => ({ Queue: class { push = async (m: any) => void state.queued.push(m.body); } }));
vi.mock('../src/jira/holds', () => ({ comment: async (key: string, ...lines: string[]) => void state.comments.push({ key, text: lines.join(' ') }), notify: async () => undefined }));
vi.mock('@forge/kvs', () => ({ kvs: {} }));
vi.mock('@forge/llm', () => ({ chat: async () => { throw new Error('no model in tests'); } }));
vi.mock('@forge/realtime', () => ({ publishGlobal: async () => undefined, signRealtimeToken: async () => ({ token: '' }) }));
vi.mock('../src/db/repo', () => ({
  changeByIdem: async (k: string) => state.changes.get(k) ?? null,
  holdsForChange: async (id: string) => state.holds.get(id) ?? [],
  insertChange: async (c: any) => (state.changes.has(c.idem_key) ? false : (state.changes.set(c.idem_key, { ...c, status: 'queued', created_at: new Date().toISOString().slice(0, 19).replace('T', ' ') }), true)),
  addEvent: async (changeId: string, requestKey: string, stage: string, payload: any) => void state.events.push({ changeId, requestKey, stage, payload }),
}));

const { idemKeyFor, intake } = await import('../src/pipeline/process');
const old = '2026-01-01 00:00:00';

describe('idempotency key', () => {
  beforeEach(() => {
    state.changes.clear();
    state.holds.clear();
    Object.assign(state, { events: [], comments: [], queued: [] });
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

describe('the same note sent twice', () => {
  const note = 'Item CAL-441 now contains roasted peanuts in place of roasted soy nuts.';
  beforeEach(() => {
    state.changes.clear();
    state.holds.clear();
    Object.assign(state, { events: [], comments: [], queued: [] });
  });

  it('is checked once, and the second request says where', async () => {
    const first = await intake('SUP-1', note, null);
    const second = await intake('SUP-2', note, null);
    expect(second).toEqual({ changeId: first.changeId, duplicate: true });
    expect(state.queued).toEqual([{ changeId: first.changeId }]);
    expect(state.comments).toEqual([{ key: 'SUP-2', text: 'Same note as SUP-1. May Contain checks it there, so nothing is held twice.' }]);
    // The second request's panel finds the first change through this event
    expect(state.events.find((e) => e.stage === 'duplicate')).toMatchObject({ changeId: first.changeId, requestKey: 'SUP-2' });
  });

  it('stays quiet when the same request is delivered again', async () => {
    await intake('SUP-1', note, null);
    await intake('SUP-1', note, null);
    expect(state.comments).toEqual([]);
    expect(state.events.filter((e) => e.stage === 'duplicate')).toEqual([]);
  });
});
