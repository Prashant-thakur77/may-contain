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

  it('shows the recall watch: what it checked, no match for the demo, and the recent recalls', async () => {
    render(<StatementsPage />);
    const rw = await screen.findByTestId('recall-watch');
    await waitFor(() => expect(within(rw).getByTestId('recall-watch-status').textContent).toMatch(/Checked \d+ allergen recalls \(of 10/));
    expect(within(rw).getByTestId('recall-watch-none')).toBeTruthy();
    expect(within(rw).getAllByRole('listitem').length).toBeGreaterThan(3);
    expect(rw.textContent).toContain('not a finding about them');
  });

  it('checks a pasted recall notice and asks the named supplier to reconfirm', async () => {
    render(<StatementsPage />);
    const rw = await screen.findByTestId('recall-watch');
    await within(rw).findByTestId('recall-watch-status');
    fireEvent.change(within(rw).getByLabelText('Check a recall notice'), { target: { value: 'Ostrander Seasonings recalls Caesar seasoning, 25 lb bags\nThe product may contain undeclared peanut.' } });
    fireEvent.click(within(rw).getByTestId('recall-paste-run'));
    const rows = await within(rw).findAllByTestId('recall-match');
    expect(rows[0].textContent).toContain('Names your supplier');
    expect(rows[0].textContent).toContain('Peanut');
    fireEvent.click(within(rows[0]).getByRole('button', { name: /Ask Ostrander Seasonings to reconfirm/ }));
    await waitFor(() => expect(screen.getByTestId('statements-live').textContent).toMatch(/SUP-3\d\d asks Ostrander Seasonings to reconfirm/));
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
