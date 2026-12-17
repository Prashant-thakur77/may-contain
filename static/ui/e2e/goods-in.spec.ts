// A photo of a delivered bag, read in the browser, to the held print job and its owner's question.
import { expect, test } from '@playwright/test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BAG = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sample-bag.png');

test('a photo of a bag holds the label that does not declare what the bag lists', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('?mock=mc-app&route=/goods-in&seed=ready');
  await page.getByTestId('bag-photo').setInputFiles(BAG);
  await expect(page.getByLabel(/What was read/)).toHaveValue(/SOY SAUCE POWDER/, { timeout: 150_000 });
  await expect(page.getByLabel('Ingredient')).toHaveValue('ing-seasoning44');
  await expect(page.getByLabel('Lot (optional)')).toHaveValue('24-1187');
  await page.getByTestId('bag-check').click();
  await expect(page.getByTestId('bag-result')).toHaveAttribute('data-verdict', 'new_allergen');
  await page.screenshot({ path: 'test-results/screens/goods-in-photo.png', fullPage: true });
  await page.getByTestId('bag-open').click();
  await page.getByRole('button', { name: 'See labels on hold' }).click();
  await expect(page.getByTestId('hold-row').first()).toContainText('Sea Salt Crackers', { timeout: 15_000 });
  await expect(page.getByTestId('hold-row')).toHaveCount(1);
});
