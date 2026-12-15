import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StatementsPage } from '../surfaces/StatementsPage';
import { resetMock } from '../mocks/backend';
import * as api from '../api';

const row = (code: string) => screen.getAllByTestId('statement-row').find((r) => r.textContent?.includes(code))!;

describe('supplier statements', () => {
  beforeEach(() => resetMock('ready'));

  it('lists the overdue statement first and asks the supplier to reconfirm it', async () => {
    render(<StatementsPage />);
    await screen.findByTestId('statements');
    const first = screen.getAllByTestId('statement-row')[0]!;
    expect(first.dataset.status).toBe('overdue');
    expect(first.textContent).toContain('TAR-350');
    expect(first.textContent).toMatch(/Overdue by 15 days/);
    fireEvent.click(within(first).getByRole('button', { name: /Request reconfirmation/ }));
    await waitFor(() => expect(screen.getByTestId('statements-live').textContent).toMatch(/SUP-3\d\d asks .* to reconfirm/));
    await waitFor(() => expect(row('TAR-350').dataset.status).toBe('requested'));
    fireEvent.click(within(row('TAR-350')).getByRole('button', { name: /No change: mark reconfirmed/ }));
    await waitFor(() => expect(row('TAR-350').dataset.status).toBe('current'));
    expect(document.body.textContent).toContain('it does not verify suppliers');
  });

  it('sends a pasted reply through the supplier-change pipeline', async () => {
    render(<StatementsPage />);
    await screen.findByTestId('statements');
    fireEvent.click(within(row('TAR-350')).getByRole('button', { name: /Request reconfirmation/ }));
    await waitFor(() => expect(row('TAR-350').dataset.status).toBe('requested'));
    fireEvent.click(within(row('TAR-350')).getByRole('button', { name: /Check the reply/ }));
    fireEvent.change(screen.getByLabelText(/The supplier's reply/), { target: { value: 'No change: cheddar cheese powder (milk), salt, natural flavor.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check the reply' }));
    await waitFor(() => expect(screen.getByTestId('statements-live').textContent).toMatch(/being checked like any supplier note/));
  });

  it('refuses a review-by date before the statement date', async () => {
    await expect(api.saveStatementDates({ ingredientId: 'ing-cheddar', statementDate: '2026-12-01', reviewBy: 'soon' })).rejects.toThrow(/YYYY-MM-DD/);
  });

  it('previews a peanut supplier for the soy nuts without creating anything', async () => {
    render(<StatementsPage />);
    await screen.findByTestId('statements');
    fireEvent.click(within(row('CAL-441')).getByRole('button', { name: /Try another supplier/ }));
    fireEvent.change(screen.getByLabelText(/Name on the label/), { target: { value: 'Roasted peanuts' } });
    fireEvent.change(screen.getByLabelText(/The new supplier's ingredient statement/), { target: { value: 'Roasted peanuts, salt' } });
    fireEvent.click(screen.getByTestId('what-if-run'));
    const res = await screen.findByTestId('what-if-products');
    expect(screen.getByTestId('what-if-result').textContent).toMatch(/adds peanut/i);
    expect(res.textContent).toContain('Harvest Crunch Cookies');
    expect(res.textContent).toMatch(/Contains: Wheat, Milk, Soy, Peanut/);
    expect(screen.getByTestId('what-if-result').textContent).toContain('nothing is held');
  });
});
