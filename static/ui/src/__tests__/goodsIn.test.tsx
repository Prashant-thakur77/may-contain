import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GoodsInPage, lotIn } from '../surfaces/GoodsInPage';
import { mockConfig, resetMock } from '../mocks/backend';
import * as api from '../api';

const type = (text: string) => fireEvent.change(screen.getByLabelText(/Or type what the bag says|What was read/), { target: { value: text } });

describe('goods in', () => {
  beforeEach(() => {
    resetMock('ready');
    mockConfig.processMs = 20;
  });

  it('finds the item by its code, names the allergen nobody announced and opens the change once', async () => {
    render(<GoodsInPage />);
    await screen.findByTestId('goods-in');
    fireEvent.click(screen.getByRole('button', { name: 'Use a sample bag' }));
    expect((screen.getByLabelText('Ingredient') as HTMLSelectElement).value).toBe('ing-seasoning44');
    expect((screen.getByLabelText('Lot (optional)') as HTMLInputElement).value).toBe('24-1187');
    fireEvent.click(screen.getByTestId('bag-check'));
    const card = await screen.findByTestId('bag-result');
    expect(card.dataset.verdict).toBe('new_allergen');
    expect(card.textContent).toContain('New on this bag: soy and wheat. The Sea Salt Crackers label does not declare soy.');
    fireEvent.click(screen.getByTestId('bag-open'));
    await screen.findByTestId('bag-sent');
    await waitFor(async () => expect((await api.listHolds({})).holds.map((h) => h.allergen)).toEqual(['soy']));
    fireEvent.click(screen.getByTestId('bag-check'));
    await waitFor(() => expect(screen.queryByTestId('bag-sent')).toBeNull());
    fireEvent.click(await screen.findByTestId('bag-open'));
    expect((await screen.findByTestId('bag-sent')).textContent).toContain('nothing is held twice');
  });

  it('says a matching bag matches, and offers nothing to open', async () => {
    render(<GoodsInPage />);
    await screen.findByTestId('goods-in');
    type('OST-644 INGREDIENTS: SALT, ONION POWDER, GARLIC POWDER, YEAST EXTRACT. MAY CONTAIN PEANUTS.');
    fireEvent.click(screen.getByTestId('bag-check'));
    const card = await screen.findByTestId('bag-result');
    expect(card.dataset.verdict).toBe('matches');
    expect(screen.getByTestId('bag-may-contain').textContent).toContain('peanut');
    expect(screen.queryByTestId('bag-open')).toBeNull();
    expect((await screen.findAllByTestId('bag-recent')).length).toBe(1);
  });

  it('asks which ingredient it is when the bag has no known code', async () => {
    render(<GoodsInPage />);
    await screen.findByTestId('goods-in');
    type('INGREDIENTS: SALT, WHEY.');
    fireEvent.click(screen.getByTestId('bag-check'));
    expect((await screen.findByText(/No item code on file was found/)).getAttribute('role')).toBe('alert');
    expect(screen.queryByTestId('bag-result')).toBeNull();
  });

  it('reads the lot however it is written', () => {
    expect([lotIn('LOT 24-1187'), lotIn('Lot No.: B12'), lotIn('A LOT OF SALT'), lotIn('none')]).toEqual(['24-1187', 'B12', '', '']);
  });
});
