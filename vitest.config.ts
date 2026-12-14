import { defineConfig } from 'vitest/config';

// Backend tests only; the rules package and the UI run their own suites (npm test runs all three).
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
