import { defineConfig } from 'astro/config';

// Static site. Cross-document View Transitions are set in CSS, so every page is a plain document.
export default defineConfig({
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'directory' },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  vite: { server: { fs: { allow: ['..'] } } },
});
