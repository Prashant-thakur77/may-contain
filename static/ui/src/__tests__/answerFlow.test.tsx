import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AnswerPanel } from '../surfaces/AnswerPanel';
import { resetMock } from '../mocks/backend';

describe('answer flow', () => {
  beforeEach(() => resetMock('peanut'));

  it('refuses "may contain" for an ingredient in the recipe, then accepts the declared line and releases after the label update', async () => {
    render(<AnswerPanel issueKey="LP-1" />);
    await screen.findByText(/Peanut is new in Harvest Crunch Cookies/);
    expect(screen.getByTestId('job-status').textContent).toMatch(/On hold/i);

    fireEvent.click(screen.getByRole('button', { name: /Change the label/ }));
    const line = screen.getByLabelText('New Contains line') as HTMLInputElement;
    expect(line.value).toBe('CONTAINS: WHEAT, MILK, SOY, PEANUT.');
    fireEvent.change(line, { target: { value: 'CONTAINS: WHEAT, MILK, SOY.' } });
    fireEvent.change(screen.getByLabelText(/Precautionary line/), { target: { value: 'MAY CONTAIN PEANUTS.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change the label' }));

    const refusal = await screen.findByTestId('refusal');
    expect(refusal.textContent).toContain('“May contain” is for cross-contact; peanut is in the recipe, so it must be declared');
    expect(refusal.textContent).toContain('FDA allergen labelling Q&A');

    fireEvent.click(screen.getByRole('button', { name: /Use the proposed line/ }));
    expect((screen.getByLabelText('New Contains line') as HTMLInputElement).value).toBe('CONTAINS: WHEAT, MILK, SOY, PEANUT.');
    fireEvent.click(screen.getByRole('button', { name: 'Change the label' }));

    await screen.findByTestId('label-update');
    expect(screen.getByTestId('job-status').textContent).toMatch(/On hold/i);
    fireEvent.click(screen.getByRole('button', { name: 'Mark label update done' }));
    await screen.findByText('No open questions');
    await waitFor(() => expect(screen.getByTestId('job-status').textContent).toMatch(/Ready to print/i));
    expect(screen.getByText(/can go to print on label v4/)).toBeTruthy();
    expect(screen.getByLabelText('Answer history').textContent).toContain('Change the label');
  });

  it('requires a reason for Not affected and keeps it in the history', async () => {
    render(<AnswerPanel issueKey="LP-2" />);
    await screen.findByText(/Peanut is new in Honey Oat Bars/);
    fireEvent.click(screen.getByRole('button', { name: /Not affected/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark not affected' }));
    expect((await screen.findByRole('alert')).textContent).toContain('A reason is required');
    fireEvent.change(screen.getByLabelText(/Why is this job not affected/), { target: { value: 'Uses lot 2291, made before the change.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mark not affected' }));
    await screen.findByText('No open questions');
    expect(screen.getByLabelText('Answer history').textContent).toContain('Uses lot 2291');
  });
});
