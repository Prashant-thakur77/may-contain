import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import type { Evidence, RuleHit } from '@shared/types';
import { EvidenceCard, changedSegments, segments } from '../components/EvidenceCard';
import { HighlightedNote } from '../surfaces/ChangePanel';

const before = 'INGREDIENTS: ENRICHED WHEAT FLOUR, CANE SUGAR, ROASTED SOY NUTS (SOYBEANS, SALT), SEA SALT.';
const after = 'INGREDIENTS: ENRICHED WHEAT FLOUR, CANE SUGAR, ROASTED PEANUTS (PEANUTS, PEANUT OIL, SALT), SEA SALT.';
const at = after.indexOf('PEANUTS (') ;
const hit: RuleHit = {
  allergen: 'peanut',
  allergenLabel: 'Peanut',
  ruleId: 'peanut.name',
  matchedText: 'PEANUTS',
  span: [at, at + 7],
  citation: { label: 'FDA: Food Allergies', url: 'https://www.fda.gov/' },
};
const evidence: Evidence = { quote: 'replacing roasted soy nuts with roasted peanuts', requestKey: 'SC-1', supplier: 'Calder Ingredients', hits: [hit] };

const text = (els: NodeListOf<Element>) => [...els].map((e) => e.textContent).join('');

describe('EvidenceCard', () => {
  it('splits a list into top-level ingredients', () => {
    const segs = segments(before).map((r) => before.slice(r.start, r.end));
    expect(segs).toEqual(['ENRICHED WHEAT FLOUR', 'CANE SUGAR', 'ROASTED SOY NUTS (SOYBEANS, SALT)', 'SEA SALT']);
    expect(changedSegments(after, before).map((r) => after.slice(r.start, r.end))).toEqual(['ROASTED PEANUTS (PEANUTS, PEANUT OIL, SALT)']);
  });

  it('highlights the changed ingredient and underlines the matched words at the hit span', () => {
    const { container } = render(<EvidenceCard evidence={evidence} before={before} after={after} printedContains="CONTAINS: WHEAT, SOY." proposedContains="CONTAINS: WHEAT, SOY, PEANUT." />);
    const afterEl = container.querySelector('[data-testid="ev-after"]')!;
    expect(text(afterEl.querySelectorAll('.mc-ev__changed-new'))).toBe('ROASTED PEANUTS (PEANUTS, PEANUT OIL, SALT)');
    const matches = afterEl.querySelectorAll('.mc-ev__match');
    expect(matches).toHaveLength(1);
    expect(matches[0].textContent).toBe('PEANUTS');
    // The underline sits at the span (the first PEANUTS inside the brackets), not at "ROASTED PEANUTS".
    expect(afterEl.textContent!.indexOf('PEANUTS (')).toBe(at);
    const beforeEl = container.querySelector('[data-testid="ev-before"]')!;
    expect(text(beforeEl.querySelectorAll('.mc-ev__changed-old'))).toBe('ROASTED SOY NUTS (SOYBEANS, SALT)');
    expect(container.querySelector('.mc-ev__added')!.textContent).toContain('PEANUT');
    expect(container.textContent).toContain('peanut.name');
  });

  it('falls back to searching inside the changed ingredient when a span does not match', () => {
    const bad = { ...hit, span: [0, 7] as [number, number] };
    const { container } = render(<EvidenceCard evidence={{ ...evidence, hits: [bad] }} before={before} after={after} />);
    const m = container.querySelector('[data-testid="ev-after"] .mc-ev__match')!;
    expect(m.textContent).toBe('PEANUTS');
    expect(m.closest('.mc-ev__changed-new') ?? m.classList.contains('mc-ev__changed-new')).toBeTruthy();
  });
});

describe('Change panel note', () => {
  it('highlights each field quote at its span in the original note', () => {
    const note = 'From: Calder Ingredients QA\nWe are replacing roasted soy nuts with roasted peanuts in item CAL-441.';
    const fields = ['Calder Ingredients', 'roasted soy nuts', 'roasted peanuts', 'item CAL-441'].map((q, i) => {
      const s = note.indexOf(q);
      return { path: `f${i}`, label: q, value: q, quote: q, span: [s, s + q.length] as [number, number] };
    });
    const { container } = render(<HighlightedNote note={note} fields={fields} active="f2" onActive={() => undefined} />);
    const marks = [...container.querySelectorAll('mark')];
    expect(marks.map((m) => m.textContent)).toEqual(['Calder Ingredients', 'roasted soy nuts', 'roasted peanuts', 'item CAL-441']);
    expect(marks[2].getAttribute('data-active')).toBe('true');
    expect(container.textContent).toBe(note);
  });
});
