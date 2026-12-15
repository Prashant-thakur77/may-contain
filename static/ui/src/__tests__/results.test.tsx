import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ResultsView } from '@shared/types';

// Tests run from static/ui.
const evalDir = resolve(process.cwd(), '../../eval') + '/';
const read = (f: string) => JSON.parse(readFileSync(evalDir + f, 'utf8'));

function fixture(): ResultsView {
  return {
    rulesVersion: 'abc12345',
    legacySha1: readFileSync(evalDir + 'rules.frozen.sha1', 'utf8').split(/\s+/)[0],
    files: {
      results_test: read('results_test.json'),
      swap_seed7: read('results_swap_seed7.json'),
      swap_seed11: read('results_swap_seed11.json'),
      swap_seed23: read('results_swap_seed23.json'),
    },
  };
}

let current: ResultsView = fixture();
vi.mock('../api', () => ({
  getResults: () => Promise.resolve(current),
  rerunOnSite: () => Promise.resolve(current.files.results_test),
}));

const { ResultsPage } = await import('../surfaces/ResultsPage');

describe('Results page', () => {
  it('renders the committed numbers', async () => {
    current = fixture();
    render(<ResultsPage />);
    await screen.findByTestId('results-page');
    const t = document.body.textContent!;
    const test = current.files.results_test;
    expect(t).toContain(`${test.may_contain_rules.hard_found} of ${test.may_contain_rules.hard_declared}`);
    expect(t).toContain(`${(test.may_contain_rules.recall * 100).toFixed(1)}%`);
    expect(t).toContain(`${test.may_contain_rules.missed_by_allergen.soy} of the ${test.may_contain_rules.missed} misses are soy`);
    expect(t).toContain(String(current.files.swap_seed11.may_contain_rules.other_allergens_reported));
    expect(t).toContain(current.legacySha1.slice(0, 8));
    expect(screen.queryByTestId('file-soak')).toBeNull();
  });

  it('changes when the data changes: no number is typed into the page', async () => {
    const f = fixture();
    f.files.results_test.may_contain_rules = { ...f.files.results_test.may_contain_rules, recall: 0.4321, hard_found: 77, missed: 4242, extra_per_100: 66.6 };
    f.files.soak = { p50_ms: 1234, p95_ms: 5678, errors: 0 };
    f.files.ablation = { title: 'Ablation', tables: [{ caption: 'Test half', columns: ['Variant', 'Declared found'], rows: [['Without hidden names', '12.3%']] }] };
    current = f;
    render(<ResultsPage />);
    await screen.findByTestId('results-page');
    const t = document.body.textContent!;
    expect(t).toContain('43.2%');
    expect(t).toContain('77 of 191');
    expect(t).toContain('of the 4242 misses');
    expect(t).toContain('66.6');
    expect(t).not.toContain('98.0%');
    expect(screen.getByTestId('file-soak').textContent).toContain('5678');
    expect(screen.getByTestId('file-ablation').textContent).toContain('12.3%');
  });
});
