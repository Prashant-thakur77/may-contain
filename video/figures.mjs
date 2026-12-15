// Writes video/figures.json: every published figure, read from scripts/numbers.mjs (the repo's results files).
// The film reads figures only from this file; nothing numeric is typed into a scene.
//   node video/figures.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { numbers } from '../scripts/numbers.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Only figures: model identifiers are not shown in the film.
export const SKIP = ['llm_model'];
const values = Object.fromEntries(Object.entries(await numbers(join(here, '..'))).filter(([k]) => !SKIP.includes(k)));
const out = { source: 'scripts/numbers.mjs (eval/ results files)', values };
writeFileSync(join(here, 'figures.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`figures.json: ${Object.keys(values).length} figures`);
