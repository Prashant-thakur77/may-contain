import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { verify, verifyClaim, norm } from '../src/pipeline/verify';

describe('quote check', () => {
  it('accepts any exact substring and maps its span back to the original text', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 200 }), fc.nat(), fc.nat(), (note, a, b) => {
        const i = a % note.length;
        const j = i + 1 + (b % (note.length - i));
        const quote = note.slice(i, j);
        if (!norm(quote)) return true; // whitespace-only quotes are rejected by design
        const r = verify({ value: quote, quote }, note);
        expect(r.ok).toBe(true);
        if (r.ok) expect(norm(note.slice(r.span[0], r.span[1]))).toBe(norm(quote));
      }),
      { numRuns: 500 },
    );
  });

  it('rejects quotes that are not in the note', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (note) => {
        const quote = note + ' zzqx-not-there';
        expect(verify({ value: 'zzqx', quote }, note).ok).toBe(false);
      }),
    );
  });

  it('rejects a value that is not inside its quote', () => {
    const note = 'We are replacing roasted soy nuts with roasted peanuts.';
    expect(verify({ value: 'tree nuts', quote: 'roasted soy nuts' }, note)).toEqual({ ok: false, why: 'value not inside its quote' });
  });

  it('ignores case, whitespace and curly quotes', () => {
    const note = 'The new  pieces are “roasted\nin peanut oil”.';
    const r = verify({ value: 'peanut oil', quote: '"roasted in PEANUT oil"' }, note);
    expect(r.ok).toBe(true);
  });

  it('drops unquoted fields from a claim and keeps the rest', () => {
    const note = 'Item CAL-441: roasted soy nuts become roasted peanuts.';
    const out = verifyClaim(
      {
        changes: [
          {
            kind: 'substitute',
            item_code: { value: 'CAL-441', quote: 'Item CAL-441' },
            old_ingredient: { value: 'roasted soy nuts', quote: 'roasted soy nuts' },
            new_ingredient: { value: 'roasted almonds', quote: 'roasted almonds' },
          },
        ],
        unclear: [],
      } as any,
      note,
    );
    expect(out.dropped.map((d) => d.value)).toEqual(['roasted almonds']);
    expect(out.claim.changes[0].new_ingredient ?? null).toBeNull();
  });
});
