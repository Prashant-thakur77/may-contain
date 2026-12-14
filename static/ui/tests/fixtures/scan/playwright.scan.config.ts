// Runs only the packet-check specs (they start their own Vite server and Chromium):
//   npx playwright test -c tests/fixtures/scan/playwright.scan.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '../..',
  testMatch: /scan.*\.spec\.ts$/,
  outputDir: '../../../test-results/scan',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
});
