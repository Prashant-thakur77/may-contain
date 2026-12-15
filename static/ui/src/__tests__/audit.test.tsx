import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { AuditPage } from '../surfaces/AuditPage';
import { resetMock } from '../mocks/backend';
import { auditCsv } from '@shared/registers';
import * as api from '../api';

describe('audit record', () => {
  it('lists the peanut change with its quotes, rule, holds, answer and label update', async () => {
    resetMock('answered-change');
    render(<AuditPage />);
    const card = await screen.findByTestId('audit-change');
    expect(card.textContent).toContain('peanut');
    expect(within(card).getAllByRole('row').length).toBeGreaterThan(2);
    const held = within(card).getAllByTestId('audit-hold').find((r) => r.textContent?.includes('LP-1'))!;
    expect(held.textContent).toContain('Change the label');
    expect(held.textContent).toContain('Peanut is now in the recipe; declare it.');
    expect(held.textContent).toMatch(/LP-1\d\d/);
    await waitFor(() => expect(screen.getByTestId('audit-live').textContent).toMatch(/1 supplier change, 2 holds/));
    expect(screen.getAllByText(/A record of each change and decision for your auditor/).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/compliant|audit-ready|guarantee/i);
  });

  it('exports one CSV row per hold answer with the quotes and rule ids', async () => {
    resetMock('answered-change');
    const today = new Date().toISOString().slice(0, 10);
    const csv = auditCsv(await api.getAudit('2020-01-01', today));
    expect(csv).toContain('Supplier change,SC-');
    expect(csv).toMatch(/peanut\.name/);
    expect(csv).toContain('Change the label');
    expect(csv.split('\r\n')[0]).toContain('Fields read (with quotes)');
  });

  it('teaches when nothing is recorded, and refuses a reversed range', async () => {
    resetMock('ready');
    render(<AuditPage />);
    await screen.findByTestId('audit-empty');
    expect(screen.getByLabelText('From').getAttribute('max')).toBe((screen.getByLabelText('To') as HTMLInputElement).value);
    await expect(api.getAudit('2030-01-02', '2030-01-01')).rejects.toThrow(/end date is before the start date/);
  });
});
