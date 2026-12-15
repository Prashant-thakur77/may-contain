// The EU/UK label fix (emphasis in the ingredient list), a hold with no owner, and a change that
// could not check a product with no current label, through the mock backend.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AnswerPanel } from '../surfaces/AnswerPanel';
import { HoldsPage } from '../surfaces/HoldsPage';
import { ChangePanel } from '../surfaces/ChangePanel';
import { resetMock } from '../mocks/backend';

describe.each(['eu', 'uk'])('%s label fix: emphasis in the ingredient list', (m) => {
  it('pre-fills the emphasised list, refuses it with the new allergen left plain, accepts the proposed list', async () => {
    resetMock(`${m}-peanut`);
    render(<AnswerPanel issueKey="LP-1" />);
    await screen.findByText(/Peanut is new in Harvest Crunch Cookies/);
    fireEvent.click(screen.getByRole('button', { name: /Change the label/ }));
    expect(screen.queryByLabelText('New Contains line')).toBeNull();
    const list = screen.getByLabelText('New ingredient list, allergens emphasised') as HTMLTextAreaElement;
    expect(list.value).toContain('**PEANUTS**');
    expect(screen.getByTestId('emphasis-preview').querySelectorAll('strong').length).toBeGreaterThan(1);

    fireEvent.change(list, { target: { value: list.value.replace(/\*\*PEANUTS\*\*/g, 'PEANUTS') } });
    fireEvent.click(screen.getByRole('button', { name: 'Change the label' }));
    const refusal = await screen.findByTestId('refusal');
    expect(refusal.textContent).toMatch(/not emphasised/);

    fireEvent.click(screen.getByRole('button', { name: 'Use the proposed list' }));
    expect((screen.getByLabelText('New ingredient list, allergens emphasised') as HTMLTextAreaElement).value).toContain('**PEANUTS**');
    fireEvent.click(screen.getByRole('button', { name: 'Change the label' }));
    await screen.findByTestId('label-update');
    expect(screen.getByTestId('label-update').querySelector('strong')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark label update done' }));
    await screen.findByText('No open questions');
    await waitFor(() => expect(screen.getByTestId('job-status').textContent).toMatch(/Ready to print/i));
  });
});

describe('no owner found', () => {
  it('the answer panel and Labels on hold say so and link to Settings', async () => {
    resetMock('no-owner');
    const panel = render(<AnswerPanel issueKey="LP-1" />);
    const note = await screen.findByTestId('no-owner');
    expect(note.textContent).toMatch(/No owner found: set a backup in Settings/);
    expect(note.querySelector('a')?.getAttribute('href')).toMatch(/mc-setup/);
    panel.unmount();
    render(<HoldsPage />);
    await waitFor(() => expect(screen.getAllByTestId('no-owner').length).toBeGreaterThan(0));
    expect(screen.getAllByText('No owner').length).toBeGreaterThan(0);
  });
});

describe('a product with no current label', () => {
  it('the change panel says it was not checked, and the change is not shown as passed', async () => {
    resetMock('no-label');
    render(<ChangePanel issueKey="SC-1" />);
    const box = await screen.findByTestId('unlabelled');
    expect(box.textContent).toMatch(/Honey Oat Bars has no current label on file: import or set its label to check it/);
    expect(box.textContent).toMatch(/not checked: LP-2/);
    expect(screen.getByTestId('change-status').textContent).not.toMatch(/Passed/);
  });
});
