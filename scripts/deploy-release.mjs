// Deploys to staging or production without the development web trigger (mc-dev), which is only for
// smoke tests and evaluations on the development environment. The manifest is restored afterwards,
// whatever happens.
//
//   node scripts/deploy-release.mjs staging
//   node scripts/deploy-release.mjs production
//   node scripts/deploy-release.mjs --print      # show the release manifest and exit
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, 'manifest.yml');

export function releaseManifest(text) {
  let out = text.replace(/^  webtrigger:\n    - key: mc-dev\n      function: devTools\n/m, '');
  out = out.replace(/^    - key: devTools\n      handler: index\.devTools\n/m, '');
  if (out.includes('mc-dev') || out.includes('devTools')) throw new Error('development trigger still in the release manifest');
  if (out === text) throw new Error('manifest layout changed: nothing removed');
  return out;
}

const arg = process.argv[2];
const original = readFileSync(path, 'utf8');
const release = releaseManifest(original);

if (arg === '--print') {
  process.stdout.write(release);
  process.exit(0);
}
if (!['staging', 'production'].includes(arg)) {
  console.error('usage: node scripts/deploy-release.mjs staging|production|--print');
  process.exit(2);
}

const run = (args) => spawnSync('npx', ['forge', ...args], { cwd: root, stdio: 'inherit' }).status ?? 1;
let status = 1;
writeFileSync(path, release);
try {
  status = run(['lint']);
  if (status === 0) status = run(['deploy', '-e', arg, '--non-interactive']);
  if (status === 0) run(['eligibility', '-e', arg]);
} finally {
  writeFileSync(path, original);
}
process.exit(status);
