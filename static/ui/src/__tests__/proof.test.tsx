import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ProofCheck } from '../surfaces/ProofCheck';
import { LawFor, MarketContext } from '../components/LawFor';
import { resetMock } from '../mocks/backend';

describe('proof check', () => {
  beforeEach(() => resetMock('ready'));

  it('a proof that drops milk from the Contains line is flagged with the rule', async () => {
    render(<ProofCheck products={[{ id: 'prd-harvest', name: 'Harvest Crunch Cookies' }]} />);
    fireEvent.change(screen.getByLabelText('Product'), { target: { value: 'prd-harvest' } });
    fireEvent.change(screen.getByLabelText('Or paste the proof text'), { target: { value: 'Harvest Crunch Cookies\nINGREDIENTS: ENRICHED WHEAT FLOUR, BUTTER (CREAM, SALT), ROASTED SOY NUTS (SOYBEANS, SALT).\nCONTAINS: WHEAT, SOY.' } });
    fireEvent.click(screen.getByTestId('proof-run'));
    const table = await screen.findByTestId('proof-checks');
    const contains = within(table).getAllByRole('row').find((r) => r.textContent?.startsWith('Contains line'))!;
    expect(contains.dataset.status).toBe('red');
    expect(contains.textContent).toContain('Missing from the proof: Milk.');
    expect(screen.getByTestId('proof-result').textContent).toMatch(/does not check the rest of the artwork/);
  });
});

describe('law next to a source', () => {
  it('shows the market law for a non-US market when the source is something else, and nothing for the US', () => {
    const { container, rerender } = render(
      <MarketContext.Provider value="EU">
        <LawFor url="https://www.foodallergy.org/x" />
      </MarketContext.Provider>,
    );
    expect(container.textContent).toMatch(/Law for EU: /);
    rerender(
      <MarketContext.Provider value="US">
        <LawFor url="https://www.foodallergy.org/x" />
      </MarketContext.Provider>,
    );
    expect(container.textContent).toBe('');
  });
});
