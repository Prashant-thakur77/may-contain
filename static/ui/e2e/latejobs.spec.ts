// Print jobs that come after the supplier change, or that somebody makes by hand, and taking a wrong item out.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function axeClean(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
}

test('a print job May Contain does not know: choose the product, and its open question is asked at once', async ({ page }) => {
  await page.goto('?mock=mc-answer&issue=LP-30&seed=peanut');
  const form = page.getByTestId('choose-product');
  await expect(form).toContainText('Not checked yet');
  await expect(page.getByText('No supplier change affects this print job')).toHaveCount(0);
  await expect(form.getByRole('button', { name: 'Link and check this job' })).toBeDisabled();
  await axeClean(page);
  await page.screenshot({ path: 'test-results/screens/late-1-choose.png', fullPage: true });
  const option = await form.locator('option', { hasText: 'Harvest Crunch Cookies' }).getAttribute('value');
  await form.getByLabel('Product').selectOption(option!);
  await form.getByRole('button', { name: 'Link and check this job' }).click();
  await expect(page.getByTestId('hold-question').first()).toBeVisible();
  await expect(page.getByTestId('job-status')).toContainText(/On hold/i);
});

test('"Not affected" says whether later print jobs are covered too', async ({ page }) => {
  await page.goto('?mock=mc-answer&issue=LP-1&seed=peanut');
  await page.getByRole('button', { name: /Not affected/ }).first().click();
  const later = page.getByRole('checkbox', { name: /Same answer for later print jobs/ });
  await expect(later).not.toBeChecked();
  await page.getByLabel(/Why is this job not affected/).fill('The note is about another item');
  await later.check();
  await axeClean(page);
  await page.screenshot({ path: 'test-results/screens/late-2-not-affected.png', fullPage: true });
  await page.getByRole('button', { name: 'Mark not affected' }).click();
  await expect(page.getByText('also for later print jobs of this product').first()).toBeVisible();
});

test('take one imported item out: refused while a recipe needs it, then confirmed', async ({ page }) => {
  await page.goto('?mock=mc-app&route=/import&seed=own-data');
  const loaded = page.getByTestId('loaded-items');
  await expect(loaded.getByRole('row', { name: /Oat flour/ })).toContainText('Still in the recipe of Seeded Oat Bars');
  // An ingredient nobody uses
  await page.getByLabel(/Or paste the CSV/).fill('item_code,name,supplier,ingredient_statement\r\nNOR-999,Wrong item,Northfield Grain,SUGAR\r\n');
  await page.getByTestId('import-check').click();
  await page.getByTestId('import-run').click();
  await expect(page.getByTestId('import-done')).toBeVisible();
  await loaded.getByLabel(/Find by name/).fill('NOR-999');
  await loaded.getByRole('button', { name: 'Remove Wrong item' }).click();
  await axeClean(page);
  await page.screenshot({ path: 'test-results/screens/late-3-loaded.png', fullPage: true });
  await loaded.getByRole('button', { name: 'Yes, remove Wrong item' }).click();
  await expect(loaded).toContainText('Nothing matches.');
});
