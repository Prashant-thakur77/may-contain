// Vite config for the eval scripts run with vite-node:
//   npx vite-node -c eval/vite.eval.config.ts eval/<script>.ts
// The pure pipeline imports src/llm/extract.ts, which imports @forge/llm; that package needs the
// Forge runtime at import time. The evals only use the pattern reader, so the model client is
// replaced by a stub that always fails (the same stand-in the backend tests use).
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@forge/llm': fileURLToPath(new URL('./stubs/forge-llm.ts', import.meta.url)),
    },
  },
});
