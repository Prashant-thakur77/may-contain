// A first-time user with their own data, against the mock backend: set up the projects only, import
// each file in order from the getting-started checklist, choose a backup owner by name; and a demo site
// switched over to its own data. Each screen is checked with axe.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function axeClean(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
}

test('set up with my own data, then import every file from the checklist', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('?mock=mc-app&seed=none');
  await expect(page.getByTestId('choose-own')).toBeVisible();
  await axeClean(page);
  await page.screenshot({ path: 'test-results/screens/own-1-choose.png', fullPage: true });

  await page.getByRole('button', { name: 'Set up with my own data' }).click();
  const checklist = page.getByTestId('getting-started');
  await expect(checklist).toBeVisible({ timeout: 15_000 });
  await expect(checklist).toContainText('Supplier changes (SC) and Label print (LP)');
  await expect(checklist).toContainText('1 of 6 done');
  // No demo bakery: no sample notes, only a box for a real note
  await expect(page.getByRole('group', { name: 'Sample supplier notes' })).toHaveCount(0);
  await expect(page.getByLabel('Paste a supplier note')).toBeVisible();
  await axeClean(page);
  await page.screenshot({ path: 'test-results/screens/own-2-checklist.png', fullPage: true });

  const steps = [
    ['Import ingredients', 'Ingredients and supplier statements'],
    ['Import products', 'Products'],
    ['Import recipes', 'Recipes'],
    ['Import labels', 'Current labels'],
    ['Import print jobs', 'Print jobs'],
  ] as const;
  for (const [button, title] of steps) {
    await page.getByRole('button', { name: button }).click();
    await expect(page.getByRole('button', { name: new RegExp(title) })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Use the sample' }).click();
    await page.getByTestId('import-check').click();
    await expect(page.getByTestId('import-preview')).toBeVisible();
    await expect(page.getByText('This is the sample file')).toBeVisible();
    await page.getByTestId('import-run').click();
    await expect(page.getByTestId('import-done')).toBeVisible();
    await page.getByRole('link', { name: 'Start' }).click();
  }
  await expect(checklist).toContainText('Your data is in');
  await expect(page.getByTestId('try-demo-here')).toHaveCount(0);
  await expect(checklist).toContainText('1 waiting to print');
  await page.screenshot({ path: 'test-results/screens/own-3-done.png', fullPage: true });

  // The label check runs on the imported labels
  await page.getByRole('button', { name: /Run the label check/ }).click();
  await page.getByTestId('run-label-check').click();
  await expect(page.locator('[data-testid=check-row]').filter({ hasText: 'Seeded Oat Bars' })).toBeVisible();

  // Removing the demo is not offered on a site with its own data
  await page.getByRole('link', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: /Remove demo/ })).toHaveCount(0);
});

test('a print job import is refused before the Label print project exists', async ({ page }) => {
  await page.goto('?mock=mc-app&route=/import?kind=printjobs&seed=none');
  await page.getByRole('button', { name: 'Use the sample' }).click();
  await page.getByTestId('import-check').click();
  await expect(page.getByTestId('import-errors')).toContainText('There is no Label print project yet');
  await expect(page.getByTestId('import-run')).toBeDisabled();
});

test('a demo site keeps its projects and drops the demo data', async ({ page }) => {
  await page.goto('?mock=mc-app&seed=ready');
  await page.getByRole('button', { name: 'Keep the projects, remove the demo data' }).click();
  await expect(page.getByText('Remove the demo data and keep the projects?')).toBeVisible();
  await axeClean(page);
  await page.getByRole('button', { name: 'Remove the demo data' }).click();
  const checklist = page.getByTestId('getting-started');
  await expect(checklist).toBeVisible({ timeout: 10_000 });
  await expect(checklist).toContainText('Ingredients and supplier statements');
  await expect(checklist).toContainText('None yet');
  // Nothing imported yet, so the demo can be built again in the same two projects
  const tryDemo = page.getByTestId('try-demo-here');
  await expect(tryDemo).toBeVisible();
  await axeClean(page);
  await tryDemo.getByRole('button', { name: 'Build the Hartwell Bakehouse demo' }).click();
  await expect(page.getByRole('group', { name: 'Sample supplier notes' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('getting-started')).toHaveCount(0);
});

test('settings: lines come from the products, and a backup is chosen by name', async ({ page }) => {
  await page.goto('?mock=mc-setup&seed=own-data');
  await expect(page.getByText('Backup owner: Bars', { exact: true })).toBeVisible();
  await expect(page.getByText('Backup owner: Cookies', { exact: true })).toHaveCount(0);
  const bars = page.getByRole('group', { name: 'Backup owner: Bars' });
  await bars.getByRole('textbox').fill('dana');
  await bars.getByRole('button', { name: 'Find' }).click();
  await bars.getByRole('button', { name: 'Choose Dana Whitfield' }).click();
  await expect(bars).toContainText('Dana Whitfield');
  await axeClean(page);
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved.')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/own-4-settings.png', fullPage: true });
});
