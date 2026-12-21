// Writes docs/submission/DEVPOST.md: docs/submission.md with the number markers removed and the pictures linked
// to the public repo, ready to paste into Devpost. Run after node scripts/readme-numbers.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = 'https://raw.githubusercontent.com/Prashant-thakur77/may-contain/main/docs/submission/';
const src = readFileSync(join(root, 'docs/submission.md'), 'utf8');
const out = src
  .replace(/<!-- n:[a-z0-9_]+ -->([\s\S]*?)<!-- \/n -->/g, '$1')
  .replace(/\]\(submission\//g, `](${RAW}`)
  .replace(/^# Submission text\n[\s\S]*?\n## /, '# May Contain: Devpost text\n\nPaste each section into the field of the same name. "About the project" is Inspiration through The website.\n\n## ');
writeFileSync(join(root, 'docs/submission/DEVPOST.md'), out);
console.log('wrote docs/submission/DEVPOST.md');
