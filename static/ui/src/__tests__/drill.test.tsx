import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DrillPage } from '../surfaces/DrillPage';
import { resetMock } from '../mocks/backend';

const start = async () => {
  render(<DrillPage />);
  fireEvent.click(await screen.findByTestId('drill-start'));
  return screen.findByTestId('drill-open');
};

describe('hold drill', () => {
  it('starts with a suggested change, takes the answer and records the result', async () => {
    resetMock('ready');
    const card = await start();
    expect(screen.queryByTestId('drill-start')).toBeNull();
    const form = within(card).queryByTestId('drill-form');
    expect(form).not.toBeNull();
    fireEvent.click(screen.getByTestId('drill-answer'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Choose what you would do/);
    fireEvent.click(within(card).getByRole('radio', { name: /Change the label/ }));
    for (const b of within(card).getAllByRole('checkbox')) fireEvent.click(b);
    fireEvent.click(screen.getByTestId('drill-answer'));
    expect((await screen.findByTestId('drill-result')).textContent).toMatch(/ticked in error/);
    await waitFor(() => expect(screen.getAllByTestId('drill-row')).toHaveLength(1));
    expect(screen.getByTestId('drill-start')).toBeTruthy();
  });

  it('closes a drill nobody answered as missed, and shows who each label reaches', async () => {
    resetMock('ready');
    const card = await start();
    expect(screen.getAllByTestId('ready-row').length).toBeGreaterThan(5);
    fireEvent.click(within(card).getByRole('button', { name: 'Close it as missed' }));
    expect((await screen.findByTestId('drill-row')).textContent).toMatch(/No answer/);
  });
});
