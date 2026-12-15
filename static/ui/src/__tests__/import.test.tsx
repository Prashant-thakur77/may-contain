import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ImportPage } from '../surfaces/ImportPage';
import { resetMock } from '../mocks/backend';
import { TEMPLATES } from '@shared/importCsv';
import * as api from '../api';

describe('CSV import', () => {
  beforeEach(() => resetMock('ready'));

  it('checks every row and writes nothing while there is a problem', async () => {
    render(<ImportPage />);
    fireEvent.change(screen.getByLabelText(/Or paste the CSV/), { target: { value: 'item_code,name,supplier,ingredient_statement,statement_date\r\nX-1,Oat flour,Northfield,OAT FLOUR,2026-13-01\r\nX-1,Oat flour,Northfield,,\r\n' } });
    fireEvent.click(screen.getByTestId('import-check'));
    const errors = await screen.findByTestId('import-errors');
    expect(errors.textContent).toContain('"2026-13-01" is not a date in the form YYYY-MM-DD.');
    expect(errors.textContent).toContain('X-1 appears twice in this file.');
    expect(errors.textContent).toContain('"ingredient_statement" is required.');
    expect((screen.getByTestId('import-run') as HTMLButtonElement).disabled).toBe(true);
    await expect(api.runImport('ingredients', 'item_code,name,supplier,ingredient_statement\r\nX-1,,,\r\n')).rejects.toThrow(/Nothing was written/);
  });

  it('imports the samples in order and the label check finds the missing sesame', async () => {
    render(<ImportPage nav={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use the sample' }));
    fireEvent.click(screen.getByTestId('import-check'));
    await waitFor(() => expect(screen.getByTestId('import-live').textContent).toBe('3 rows ready: 3 new, 0 updated.'));
    fireEvent.click(screen.getByTestId('import-run'));
    const done = await screen.findByTestId('import-done');
    expect(done.textContent).toContain('Imported 3 rows');
    expect(within(done).getByRole('button', { name: 'Run the label check' })).toBeTruthy();
    for (const k of ['products', 'recipes', 'labels'] as const) await api.runImport(k, TEMPLATES[k].sample);
    const row = (await api.getLabelCheck()).rows.find((r) => r.product === 'Seeded Oat Bars')!;
    expect(row.status).toBe('red');
    expect(row.findings.map((f) => f.message).join(' ')).toMatch(/Sesame/);
    expect(row.proposedContainsLine).toMatch(/Milk, Sesame/);
  });

  it('a recipe that names an unknown product or item is refused', async () => {
    const p = await api.previewImport('recipes', 'gtin,position,item_code\r\n12345678,1,NOPE-1\r\n');
    expect(p.errors.map((e) => e.message)).toEqual(['No product with GTIN 12345678. Import products first.', 'No ingredient with item code NOPE-1. Import ingredients first.']);
  });
});
