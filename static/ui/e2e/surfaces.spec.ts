// Every surface in mock mode, light and dark: axe (no serious or critical violations) and a screenshot.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const SCREENS: { name: string; url: string; ready: string; prepare?: (p: Page) => Promise<void> }[] = [
  { name: 'start-welcome', url: '?mock=mc-app&seed=none', ready: 'text=Build the Hartwell Bakehouse demo' },
  { name: 'start-no-admin', url: '?mock=mc-app&seed=none&admin=0', ready: 'text=Ask a Jira admin to click this' },
  { name: 'start-ready', url: '?mock=mc-app&seed=ready', ready: 'text=Send a supplier change' },
  { name: 'admin-get-started', url: '?mock=mc-start&seed=none', ready: 'text=Build the Hartwell Bakehouse demo' },
  { name: 'start-own', url: '?mock=mc-app&seed=own', ready: '[data-testid=getting-started]' },
  { name: 'start-own-data', url: '?mock=mc-app&seed=own-data', ready: '[data-testid=getting-started]' },
  { name: 'import-printjobs', url: '?mock=mc-app&route=/import?kind=printjobs&seed=own-data', ready: '[data-testid=import-template]' },
  { name: 'holds-busy', url: '?mock=mc-app&route=/holds&seed=busy', ready: '[data-testid=hold-row]' },
  { name: 'holds-advisory', url: '?mock=mc-app&route=/holds&seed=advisory', ready: 'text=Holds are advisory on this project' },
  {
    name: 'holds-empty',
    url: '?mock=mc-app&route=/holds&seed=passes',
    ready: '[data-testid=holds-empty]',
    prepare: async (p) => p.getByRole('button', { name: 'see why' }).click(),
  },
  { name: 'answer-open', url: '?mock=mc-answer&issue=LP-1&seed=peanut', ready: '[data-testid=hold-question]' },
  {
    name: 'answer-change-form',
    url: '?mock=mc-answer&issue=LP-1&seed=peanut',
    ready: '[data-testid=hold-question]',
    prepare: async (p) => p.getByRole('button', { name: /Change the label/ }).first().click(),
  },
  { name: 'answer-unknown', url: '?mock=mc-answer&issue=LP-4&seed=unknown', ready: '[data-testid=hold-question]' },
  {
    name: 'answer-eu-change-form',
    url: '?mock=mc-answer&issue=LP-1&seed=eu-peanut',
    ready: '[data-testid=hold-question]',
    prepare: async (p) => p.getByRole('button', { name: /Change the label/ }).first().click(),
  },
  { name: 'answer-no-owner', url: '?mock=mc-answer&issue=LP-1&seed=no-owner', ready: '[data-testid=no-owner]' },
  { name: 'holds-no-owner', url: '?mock=mc-app&route=/holds&seed=no-owner', ready: '[data-testid=no-owner]' },
  { name: 'change-no-label', url: '?mock=mc-change&issue=SC-1&seed=no-label', ready: '[data-testid=unlabelled]' },
  { name: 'change-unread', url: '?mock=mc-change&issue=SC-1&seed=unread', ready: '[data-testid=gaps]' },
  { name: 'holds-waiting', url: '?mock=mc-app&route=/holds&seed=unread', ready: '[data-testid=waiting]' },
  { name: 'answer-changed-label', url: '?mock=mc-answer&issue=LP-1&seed=answered-change', ready: '[data-testid=label-update]' },
  { name: 'answer-not-affected', url: '?mock=mc-answer&issue=LP-1&seed=answered-not', ready: 'text=No open questions' },
  { name: 'answer-clear', url: '?mock=mc-answer&issue=LP-3&seed=peanut', ready: 'text=No open questions' },
  { name: 'change-held', url: '?mock=mc-change&issue=SC-1&seed=peanut', ready: 'text=Allergen difference' },
  { name: 'change-passed', url: '?mock=mc-change&issue=SC-1&seed=passes', ready: '[data-testid=change-status] >> text=Passed' },
  { name: 'change-unknown', url: '?mock=mc-change&issue=SC-1&seed=unknown', ready: 'text=Allergen difference' },
  { name: 'change-error', url: '?mock=mc-change&issue=SC-1&seed=error', ready: 'text=Reading this note failed' },
  { name: 'glance-held', url: '?mock=mc-glance&issue=LP-1&seed=peanut', ready: '[data-testid=glance]' },
  { name: 'glance-clear', url: '?mock=mc-glance&issue=LP-3&seed=peanut', ready: '[data-testid=glance]' },
  {
    name: 'results',
    url: '?mock=mc-app&route=/results&seed=ready',
    ready: '[data-testid=results-page]',
    prepare: async (p) => {
      await p.getByRole('button', { name: 'Re-run on this site' }).click();
      await p.getByTestId('rerun-result').waitFor();
    },
  },
  {
    name: 'label-check',
    url: '?mock=mc-app&route=/labels&seed=ready',
    ready: '[data-testid=run-label-check]',
    prepare: async (p) => {
      await p.getByTestId('run-label-check').click();
      await p.locator('[data-testid=check-row]').first().waitFor();
      await p.locator('[data-testid=pal-row]').first().waitFor();
    },
  },
  {
    name: 'label-check-pal-edit',
    url: '?mock=mc-app&route=/labels&seed=ready',
    ready: '[data-testid=run-label-check]',
    prepare: async (p) => {
      await p.getByTestId('run-label-check').click();
      await p.getByRole('button', { name: 'Record reason for Maple Pecan Bars' }).click();
      await p.getByLabel('Why the precautionary line is there').waitFor();
    },
  },
  {
    name: 'label-check-proof',
    url: '?mock=mc-app&route=/labels&seed=ready',
    ready: '[data-testid=run-label-check]',
    prepare: async (p) => {
      await p.getByTestId('run-label-check').click();
      await p.getByTestId('proof-check').waitFor();
      await p.getByLabel('Product').selectOption({ label: 'Harvest Crunch Cookies' });
      await p.getByLabel('Or paste the proof text').fill('INGREDIENTS: ENRICHED WHEAT FLOUR, BUTTER (CREAM, SALT), ROASTED SOY NUTS (SOYBEANS, SALT).\nCONTAINS: WHEAT, SOY.');
      await p.getByTestId('proof-run').click();
      await p.getByTestId('proof-checks').waitFor();
      await p.getByTestId('proof-check').scrollIntoViewIfNeeded();
    },
  },
  { name: 'label-check-empty', url: '?mock=mc-app&route=/labels&seed=none', ready: '[data-testid=run-label-check]', prepare: async (p) => { await p.getByTestId('run-label-check').click(); await p.getByTestId('check-empty').waitFor(); } },
  {
    name: 'matrix-products',
    url: '?mock=mc-app&route=/matrix&seed=ready',
    ready: '[data-testid=matrix]',
    prepare: async (p) => {
      await p.getByRole('button', { name: /C Contains: Tree nuts, Maple Pecan Bars/ }).click();
      await p.getByTestId('matrix-why').waitFor();
    },
  },
  {
    name: 'matrix-raw-materials',
    url: '?mock=mc-app&route=/matrix&seed=ready',
    ready: '[data-testid=matrix]',
    prepare: async (p) => {
      await p.getByRole('button', { name: 'Raw materials' }).click();
      await p.getByRole('button', { name: /\? Needs a breakdown: Egg, Cheddar cheese powder/ }).click();
      await p.getByTestId('matrix-why').waitFor();
    },
  },
  {
    name: 'matrix-questionnaire',
    url: '?mock=mc-app&route=/matrix&seed=ready',
    ready: '[data-testid=matrix]',
    prepare: async (p) => {
      await p.getByRole('button', { name: 'Questionnaire for Maple Pecan Bars' }).click();
      await p.getByTestId('questionnaire').getByText('May contain').first().waitFor();
    },
  },
  { name: 'line-plan', url: '?mock=mc-app&route=/line-plan&seed=ready', ready: '[data-testid=line-plan]' },
  { name: 'line-plan-new-allergen', url: '?mock=mc-app&route=/line-plan&seed=peanut', ready: '[data-testid=new-to-line]' },
  { name: 'line-plan-empty', url: '?mock=mc-app&route=/line-plan&seed=none', ready: '[data-testid=line-plan-empty]' },
  { name: 'drill', url: '?mock=mc-app&route=/drill&seed=ready', ready: '[data-testid=drill-page]' },
  {
    name: 'drill-open',
    url: '?mock=mc-app&route=/drill&seed=ready',
    ready: '[data-testid=drill-page]',
    prepare: async (p) => {
      await p.getByTestId('drill-start').click();
      await p.getByTestId('drill-form').waitFor();
      await p.getByRole('radio', { name: /Change the label/ }).check();
    },
  },
  {
    name: 'drill-done',
    url: '?mock=mc-app&route=/drill&seed=ready',
    ready: '[data-testid=drill-page]',
    prepare: async (p) => {
      await p.getByTestId('drill-start').click();
      await p.getByRole('radio', { name: /Change the label/ }).check();
      await p.getByRole('checkbox').first().check();
      await p.getByTestId('drill-answer').click();
      await p.getByTestId('drill-row').waitFor();
    },
  },
  { name: 'drill-empty', url: '?mock=mc-app&route=/drill&seed=none', ready: '[data-testid=drill-empty]' },
  { name: 'goods-in', url: '?mock=mc-app&route=/goods-in&seed=ready', ready: '[data-testid=goods-in]' },
  {
    name: 'goods-in-new-allergen',
    url: '?mock=mc-app&route=/goods-in&seed=ready',
    ready: '[data-testid=goods-in]',
    prepare: async (p) => {
      await p.getByRole('button', { name: 'Use a sample bag' }).click();
      await p.getByTestId('bag-check').click();
      await p.getByTestId('bag-result').waitFor();
      await p.getByTestId('bag-open').click();
      await p.getByTestId('bag-sent').waitFor();
    },
  },
  { name: 'goods-in-empty', url: '?mock=mc-app&route=/goods-in&seed=none', ready: '[data-testid=goods-in-empty]' },
  { name: 'matrix-empty', url: '?mock=mc-app&route=/matrix&seed=none', ready: '[data-testid=matrix-empty]' },
  { name: 'statements', url: '?mock=mc-app&route=/statements&seed=ready', ready: '[data-testid=statement-row]' },
  {
    name: 'statements-what-if',
    url: '?mock=mc-app&route=/statements&seed=ready',
    ready: '[data-testid=statement-row]',
    prepare: async (p) => {
      await p.getByRole('button', { name: 'Try another supplier for Roasted soy nuts' }).click();
      await p.getByLabel('Name on the label (optional)').fill('Roasted peanuts');
      await p.getByLabel("The new supplier's ingredient statement").fill('Roasted peanuts, salt');
      await p.getByTestId('what-if-run').click();
      await p.getByTestId('what-if-products').waitFor();
    },
  },
  { name: 'statements-empty', url: '?mock=mc-app&route=/statements&seed=none', ready: '[data-testid=statements-empty]' },
  { name: 'import', url: '?mock=mc-app&route=/import&seed=ready', ready: '[data-testid=import-template]' },
  {
    name: 'import-errors',
    url: '?mock=mc-app&route=/import&seed=ready',
    ready: '[data-testid=import-template]',
    prepare: async (p) => {
      await p.getByLabel('Or paste the CSV').fill('item_code,name,supplier,ingredient_statement,statement_date\nX-1,Oat flour,Northfield,OAT FLOUR,2026-13-01\nX-1,Oat flour,Northfield,,\n');
      await p.getByTestId('import-check').click();
      await p.getByTestId('import-errors').waitFor();
    },
  },
  {
    name: 'import-done',
    url: '?mock=mc-app&route=/import&seed=ready',
    ready: '[data-testid=import-template]',
    prepare: async (p) => {
      await p.getByRole('button', { name: 'Use the sample' }).click();
      await p.getByTestId('import-check').click();
      await p.getByTestId('import-preview').waitFor();
      await p.getByTestId('import-run').click();
      await p.getByTestId('import-done').waitFor();
    },
  },
  { name: 'audit', url: '?mock=mc-app&route=/audit&seed=answered-change', ready: '[data-testid=audit-change]' },
  { name: 'audit-empty', url: '?mock=mc-app&route=/audit&seed=ready', ready: '[data-testid=audit-empty]' },
  {
    name: 'settings',
    url: '?mock=mc-setup&seed=ready',
    ready: '[data-testid=settings-page]',
    prepare: async (p) => {
      await p.getByRole('button', { name: 'Run self-test' }).click();
      await p.getByTestId('self-tests').waitFor();
    },
  },
];

for (const mode of ['light', 'dark'] as const) {
  for (const s of SCREENS) {
    test(`${s.name} (${mode})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${s.url}&theme=${mode}`);
      await page.locator(s.ready).first().waitFor();
      await expect(page.locator('html')).toHaveAttribute('data-color-mode', mode);
      if (s.prepare) await s.prepare(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(250);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      await page.screenshot({ path: `test-results/screens/${s.name}-${mode}.png`, fullPage: true });
      expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}
