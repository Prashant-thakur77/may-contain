import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HoldsPage } from '../surfaces/HoldsPage';
import { resetMock } from '../mocks/backend';

describe('Labels on hold filters', () => {
  beforeEach(() => resetMock('busy'));

  it('filters by allergen, line and supplier', async () => {
    render(<HoldsPage />);
    await waitFor(() => expect(screen.getAllByTestId('hold-row')).toHaveLength(5));

    fireEvent.change(screen.getByLabelText('Allergen'), { target: { value: 'peanut' } });
    await waitFor(() => expect(screen.getAllByTestId('hold-row')).toHaveLength(2));
    expect(screen.getAllByTestId('hold-row').map((r) => r.querySelector('h2')!.textContent)).toEqual([
      expect.stringContaining('Harvest Crunch Cookies'),
      expect.stringContaining('Honey Oat Bars'),
    ]);

    fireEvent.change(screen.getByLabelText('Line'), { target: { value: 'Bars' } });
    await waitFor(() => expect(screen.getAllByTestId('hold-row')).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(screen.getAllByTestId('hold-row')).toHaveLength(5));

    fireEvent.change(screen.getByLabelText('Supplier'), { target: { value: 'Ostrander Seasonings' } });
    await waitFor(() => expect(screen.getAllByTestId('hold-row')).toHaveLength(2));
  });

  it('shows both names when a question has escalated', async () => {
    render(<HoldsPage />);
    const rows = await screen.findAllByTestId('hold-row');
    const choco = rows.find((r) => r.textContent!.includes('Choco Chunk Cookies'))!;
    expect(choco.textContent).toContain('Marco Ruiz');
    expect(choco.textContent).toContain('and backup');
    expect(choco.textContent).toContain('Escalated');
  });

  it('teaches with passes when nothing is held', async () => {
    resetMock('passes');
    render(<HoldsPage />);
    await screen.findByTestId('holds-empty');
    fireEvent.click(screen.getByRole('button', { name: 'see why' }));
    expect(screen.getByText('No allergen change: cane sugar → cane sugar')).toBeTruthy();
  });
});
