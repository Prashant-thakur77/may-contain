// The demo path in the README, end to end against the mock backend.
import { expect, test } from '@playwright/test';

const shot = (name: string) => ({ path: `test-results/screens/demo-${name}.png`, fullPage: true });

test('build, send peanut, answer with the refusal, release; harmless change passes', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('?mock=mc-app&seed=none');

  // 1. Build the demo: the progress list fills in and ends in Ready.
  await page.getByRole('button', { name: 'Build the Hartwell Bakehouse demo' }).click();
  await expect(page.locator('.mc-step[data-state="doing"]').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot(shot('1-building'));
  await expect(page.locator('.mc-ready')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.mc-step[data-state="todo"]')).toHaveCount(0);

  // 2. Send the peanut note, then watch Labels on hold receive the holds live.
  await expect(page.getByRole('button', { name: /Peanut swap/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Send this note' }).click();
  await page.getByRole('link', { name: 'Labels on hold' }).first().click();
  await expect(page.getByTestId('hold-row')).toHaveCount(2, { timeout: 10_000 });
  await expect(page.getByTestId('holds-live')).toContainText('Harvest Crunch Cookies on hold: peanut');
  const harvest = page.getByTestId('hold-row').filter({ hasText: 'Harvest Crunch Cookies' });
  await expect(harvest).toContainText('replacing roasted soy nuts with roasted peanuts');
  await expect(harvest).toContainText('Jordan Reyes');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot(shot('2-holds'));

  // 3. Open the answer panel and try to fix the label with "may contain" only.
  await harvest.getByRole('link', { name: 'Answer on LP-1' }).click();
  await expect(page.getByTestId('answer-panel')).toBeVisible();
  await expect(page.getByTestId('job-status')).toContainText(/on hold/i);
  await page.getByRole('button', { name: /Change the label/ }).first().click();
  await page.getByLabel('New Contains line').fill('CONTAINS: WHEAT, MILK, SOY.');
  await page.getByLabel(/Precautionary line/).fill('MAY CONTAIN PEANUTS.');
  await page.getByRole('button', { name: 'Change the label', exact: true }).click();
  const refusal = page.getByTestId('refusal');
  await expect(refusal).toContainText('Peanut is in the recipe but only covered by precautionary');
  await expect(refusal.getByRole('link')).toContainText('FDA');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot(shot('3-refused'));

  // 4. Accept the proposed line: a Label update opens and the job stays held until it is done.
  await refusal.getByRole('button', { name: /Use the proposed line/ }).click();
  await expect(page.getByLabel('New Contains line')).toHaveValue('Contains: Wheat, Milk, Soy, Peanut');
  await page.getByRole('button', { name: 'Change the label', exact: true }).click();
  await expect(page.getByTestId('label-update')).toBeVisible();
  await expect(page.getByTestId('job-status')).toContainText(/on hold/i);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot(shot('4-label-update'));
  await page.getByRole('button', { name: 'Mark label update done' }).click();
  await expect(page.getByText('No open questions')).toBeVisible();
  await expect(page.getByTestId('job-status')).toContainText(/ready to print/i);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot(shot('5-released'));

  // 5. A harmless change passes with a reason.
  await page.goto('?mock=mc-app');
  await page.getByRole('button', { name: 'Send a harmless change' }).click();
  const result = page.getByTestId('send-result').first();
  await expect(result).toContainText('Passed', { timeout: 10_000 });
  await expect(result).toContainText('No allergen change: cane sugar → cane sugar');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot(shot('6-harmless'));

  // 6. The same note again is not checked twice: the second request points at the first.
  await page.getByRole('button', { name: 'Send a harmless change' }).click();
  await expect(page.getByTestId('send-repeat')).toContainText('so it was not checked twice', { timeout: 10_000 });
  await page.screenshot(shot('7-repeat'));

  await page.getByRole('link', { name: 'Labels on hold' }).first().click();
  await expect(page.getByTestId('hold-row')).toHaveCount(1);
  await expect(page.getByText('No allergen change: cane sugar → cane sugar')).toBeVisible();
});
