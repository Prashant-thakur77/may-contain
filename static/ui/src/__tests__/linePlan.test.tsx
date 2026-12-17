import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LinePlanPage } from '../surfaces/LinePlanPage';
import { resetMock } from '../mocks/backend';

const sum = () => screen.getByTestId('plan-summary').dataset;

describe('line plan', () => {
  it('starts with the fewest cleans, counts the cleans of any other order, and records the plan', async () => {
    resetMock('ready');
    render(<LinePlanPage />);
    await screen.findByTestId('line-plan');
    fireEvent.click(screen.getByRole('button', { name: /^Cookies/ }));
    const fewest = sum().fewest;
    expect(sum().cleans).toBe(fewest);
    expect(screen.queryAllByTestId('run-clean').length).toBe(Number(fewest));
    // the product with the most allergens, run first
    for (let i = 4; i > 0; i -= 1) fireEvent.click(screen.getAllByRole('button', { name: /earlier$/ })[i]!);
    expect(Number(sum().cleans)).toBeGreaterThan(Number(fewest));
    fireEvent.click(screen.getByTestId('use-best'));
    expect(sum().cleans).toBe(fewest);
    fireEvent.click(screen.getByTestId('record-plan'));
    await waitFor(() => expect(screen.getByTestId('plan-msg').textContent).toMatch(/Recorded in the audit record: Cookies/));
  });

  it('names the neighbours when an allergen on hold is new to their line', async () => {
    resetMock('peanut');
    render(<LinePlanPage />);
    const cards = await screen.findAllByTestId('new-to-line');
    expect(cards.map((c) => c.textContent).join()).toContain('Ginger Snaps');
    expect(screen.getByText('Peanut is new to the Cookies line')).toBeTruthy();
  });
});
