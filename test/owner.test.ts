import { describe, it, expect } from 'vitest';
import { scoreCandidates } from '../src/graph/teamwork';

const now = Date.now();
const m = (...pairs: [string, number][]) => new Map(pairs);

describe('owner scoring (3 approved, 2 edited, 1 commented, 1 teammate, -5 inactive)', () => {
  it('ranks an approver above an editor above a commenter', () => {
    const c = scoreCandidates({ approvals: m(['a', now]), edits: m(['b', now]), comments: m(['c', now]), teammates: new Set(), inactive: new Set(), viaGraph: new Set() });
    expect(c.map((x) => x.accountId)).toEqual(['a', 'b', 'c']);
    expect(c.map((x) => x.score)).toEqual([3, 2, 1]);
  });

  it('pushes inactive people below everyone else', () => {
    const c = scoreCandidates({ approvals: m(['a', now]), edits: m(['a', now]), comments: m(['c', now]), teammates: new Set(), inactive: new Set(['a']), viaGraph: new Set() });
    expect(c[0].accountId).toBe('c');
    expect(c.find((x) => x.accountId === 'a')!.score).toBe(0);
  });

  it('breaks ties by the most recent activity and explains why', () => {
    const c = scoreCandidates({ approvals: new Map(), edits: new Map(), comments: m(['old', now - 86400000 * 3], ['new', now - 60000]), teammates: new Set(), inactive: new Set(), viaGraph: new Set(['new']) });
    expect(c[0].accountId).toBe('new');
    expect(c[0].via).toBe('graph');
    expect(c[1].why[0]).toMatch(/commented 3 days ago/);
  });
});
