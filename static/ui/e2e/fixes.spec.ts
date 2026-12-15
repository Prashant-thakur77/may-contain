// End-to-end flows for the EU/UK label fix, a hold with no owner, a change with an unlabelled product and
// Remove demo on a demo site with imported data, against the mock backend. Each screen is checked with axe.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function axeClean(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
}

for (const market of ['eu', 'uk'] as const) {
  test(`${market.toUpperCase()}: the label fix is the emphasised ingredient list, and it goes through`, async ({ page }) => {
    await page.goto(`?mock=mc-answer&issue=LP-1&seed=${market}-peanut`);
    await page.getByRole('button', { name: /Change the label/ }).first().click();
    const list = page.getByLabel('New ingredient list, allergens emphasised');
    await expect(list).toHaveValue(/\*\*PEANUTS\*\*/);
    await expect(page.getByLabel('New Contains line')).toHaveCount(0);
    await expect(page.getByTestId('emphasis-preview').locator('strong').first()).toBeVisible();
    await axeClean(page);
    await page.screenshot({ path: `test-results/screens/fix-${market}-1-form.png`, fullPage: true });

    // "May contain" for the new allergen is refused
    const plain = (await list.inputValue()).replace(/\*\*PEANUTS\*\*/g, 'PEANUTS');
    await list.fill(plain);
    await page.getByLabel(/Precautionary line/).fill('May contain peanuts');
    await page.getByRole('button', { name: 'Change the label', exact: true }).click();
    await expect(page.getByTestId('refusal')).toContainText('precautionary');
    await axeClean(page);

    await page.getByRole('button', { name: 'Use the proposed list' }).click();
    await expect(list).toHaveValue(/\*\*PEANUTS\*\*/);
    await page.getByRole('button', { name: 'Change the label', exact: true }).click();
    await expect(page.getByTestId('label-update')).toBeVisible();
    await page.screenshot({ path: `test-results/screens/fix-${market}-2-label-update.png`, fullPage: true });
    await page.getByRole('button', { name: 'Mark label update done' }).click();
    await expect(page.getByText('No open questions')).toBeVisible();
    await expect(page.getByTestId('job-status')).toContainText(/Ready to print/i);
  });
}

test('US keeps the Contains line form', async ({ page }) => {
  await page.goto('?mock=mc-answer&issue=LP-1&seed=peanut');
  await page.getByRole('button', { name: /Change the label/ }).first().click();
  await expect(page.getByLabel('New Contains line')).toHaveValue('Contains: Wheat, Milk, Soy, Peanut');
  await expect(page.getByLabel('New ingredient list, allergens emphasised')).toHaveCount(0);
});

test('no owner found: the panel and Labels on hold say so, with a link to Settings', async ({ page }) => {
  await page.goto('?mock=mc-answer&issue=LP-1&seed=no-owner');
  const note = page.getByTestId('no-owner').first();
  await expect(note).toContainText('No owner found: set a backup in Settings');
  await expect(note.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', /mc-setup/);
  await axeClean(page);
  await page.goto('?mock=mc-app&route=/holds');
  await expect(page.getByTestId('hold-row').first().getByTestId('no-owner')).toContainText('No owner found: set a backup in Settings');
  await axeClean(page);
  await page.screenshot({ path: 'test-results/screens/no-owner-holds.png', fullPage: true });
});

test('a product with no current label is listed as not checked on the change panel', async ({ page }) => {
  await page.goto('?mock=mc-change&issue=SC-1&seed=no-label');
  await expect(page.getByTestId('unlabelled')).toContainText('Honey Oat Bars has no current label on file: import or set its label to check it.');
  await expect(page.getByTestId('change-status')).not.toContainText('Passed');
  await axeClean(page);
});

test('Remove demo is refused on a demo site with imported data; Keep the projects still works', async ({ page }) => {
  await page.goto('?mock=mc-app&seed=demo-imported');
  await page.getByRole('button', { name: 'Remove demo' }).click();
  await page.getByRole('button', { name: 'Remove demo', exact: true }).last().click();
  const alert = page.getByRole('alert').filter({ hasText: 'Keep the projects, remove the demo data' });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('imported rows');
  await axeClean(page);
  await page.screenshot({ path: 'test-results/screens/remove-demo-refused.png', fullPage: true });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Keep the projects, remove the demo data' }).click();
  await page.getByRole('button', { name: 'Remove the demo data' }).click();
  await expect(page.getByTestId('getting-started')).toBeVisible({ timeout: 15_000 });
});
