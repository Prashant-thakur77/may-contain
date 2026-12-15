import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LabelCheckPage } from '../surfaces/LabelCheckPage';
import { resetMock } from '../mocks/backend';

const row = (name: string) => screen.getAllByTestId('check-row').find((r) => r.textContent?.includes(name))!;

describe('label check', () => {
  beforeEach(() => resetMock('ready'));

  it('checks every label, announces the result and fixes Ginger Snaps through a Label update', async () => {
    render(<LabelCheckPage />);
    fireEvent.click(screen.getByTestId('run-label-check'));
    await waitFor(() => expect(screen.getByTestId('check-live').textContent).toBe('Checked 12 labels: 2 to fix, 3 to check, 7 match the recipe.'));
    const ginger = row('Ginger Snaps');
    expect(ginger.dataset.status).toBe('red');
    expect(ginger.textContent).toContain('Egg is in the recipe but the label only says "may contain"');
    expect(ginger.textContent).toContain('in Whole eggs (TAR-370, Tarrow Dairy)');
    expect(ginger.textContent).toContain('pal.ingredient_only');
    // A vague ingredient is a question for the supplier, not a label update
    expect(within(row('Cheddar Rounds')).queryByRole('button', { name: 'Open a Label update' })).toBeNull();

    fireEvent.click(within(ginger).getByRole('button', { name: 'Open a Label update' }));
    await within(row('Ginger Snaps')).findByRole('button', { name: 'Mark label update done' });
    fireEvent.click(within(row('Ginger Snaps')).getByRole('button', { name: 'Mark label update done' }));
    await waitFor(() => expect(screen.getAllByTestId('check-row').some((r) => r.textContent?.includes('Ginger Snaps'))).toBe(false));
    expect(screen.getByText(/8 labels match today/)).toBeTruthy();
  });

  it('records a reason for a precautionary line, which turns it green', async () => {
    render(<LabelCheckPage />);
    fireEvent.click(screen.getByTestId('run-label-check'));
    fireEvent.click(await screen.findByRole('button', { name: /Record reason\s*for Maple Pecan Bars/ }));
    fireEvent.change(screen.getByLabelText('Why the precautionary line is there'), { target: { value: 'Peanut bars share the packing line' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save to the register' }));
    const maple = await waitFor(() => screen.getAllByTestId('pal-row').find((r) => r.textContent?.includes('Peanut bars share the packing line'))!);
    expect(maple.textContent).toContain('Matches recipe');
  });
});
