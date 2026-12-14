import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// The workspace root hoists a newer react-dom for other packages; tests must use this app's React 18.
const local = (p: string) => fileURLToPath(new URL(`./node_modules/${p}`, import.meta.url));

export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      alias: [
        { find: /^@testing-library\/react$/, replacement: fileURLToPath(new URL('../../node_modules/@testing-library/react/dist/@testing-library/react.esm.js', import.meta.url)) },
        { find: /^react-dom$/, replacement: local('react-dom') },
        { find: /^react-dom\/(.*)$/, replacement: local('react-dom/$1') },
      ],
      dedupe: ['react', 'react-dom'],
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/__tests__/setup.ts'],
      server: { deps: { inline: ['@testing-library/react'] } },
    },
  }),
);
