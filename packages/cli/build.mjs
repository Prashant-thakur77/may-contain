// Bundles the rules package into the CLI and the MCP server, so the published package has no private dependency.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, readFileSync, writeFileSync } from 'node:fs';

const common = { bundle: true, platform: 'node', format: 'esm', target: 'node18', external: ['@modelcontextprotocol/sdk', 'zod'], legalComments: 'none' };
await build({ ...common, entryPoints: { core: 'src/core.ts' }, outdir: 'dist' });
for (const name of ['cli', 'mcp']) {
  await build({ ...common, entryPoints: { [name]: `src/${name}.ts` }, outdir: 'dist', banner: { js: '#!/usr/bin/env node' } });
  chmodSync(`dist/${name}.js`, 0o755);
}
// Types for the library entry: the core's own declarations, with the rules package's types inlined by tsc.
execFileSync('npx', ['tsc', '-p', 'tsconfig.types.json'], { stdio: 'inherit' });
cpSync('../../LICENSE', 'LICENSE');
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
writeFileSync('dist/version.json', JSON.stringify({ version: pkg.version }));
