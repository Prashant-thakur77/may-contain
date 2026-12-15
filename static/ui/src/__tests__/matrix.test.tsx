import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MatrixPage } from '../surfaces/MatrixPage';
import { resetMock } from '../mocks/backend';

describe('allergen matrix', () => {
  beforeEach(() => resetMock('ready'));

  it('explains a cell with the matched words, the ingredient and the rule', async () => {
    render(<MatrixPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Contains:\s*Tree nuts, Maple Pecan Bars/ }));
    const why = await screen.findByTestId('matrix-why');
    expect(why.textContent).toContain('PECANS');
    expect(why.textContent).toContain('tree_nut.name.pecan');
  });

  it('marks a vague raw material as needing a breakdown', async () => {
    render(<MatrixPage />);
    await screen.findByTestId('matrix');
    fireEvent.click(screen.getByRole('button', { name: 'Raw materials' }));
    expect(screen.getByRole('button', { name: /Needs a breakdown:\s*Egg, Cheddar cheese powder/ })).toBeTruthy();
  });

  it('exports a questionnaire that says not in recipe is not a free-from claim', async () => {
    render(<MatrixPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Questionnaire\s*for Maple Pecan Bars/ }));
    const q = await screen.findByTestId('questionnaire');
    await within(q).findByText('Tree nuts');
    expect(q.textContent).toContain('Contains');
    expect(q.textContent).toContain('May contain');
    expect(q.textContent).toMatch(/not a "free-from" claim/);
  });
});
