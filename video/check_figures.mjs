// Fails if figures.json is stale against scripts/numbers.mjs, or if any narration line's "figures" key is missing
// or its value does not appear in that line's caption.
//   node video/check_figures.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { numbers } from '../scripts/numbers.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const reg = JSON.parse(readFileSync(join(here, 'figures.json'), 'utf8')).values;
const live = await numbers(join(here, '..'));
const lines = JSON.parse(readFileSync(join(here, 'narration.json'), 'utf8'));
const errors = [];
for (const [k, v] of Object.entries(live)) if (k !== 'llm_model' && reg[k] !== v) errors.push(`stale: ${k} is "${reg[k]}" in figures.json, "${v}" now`);
let used = 0;
for (const ln of lines) {
  for (const k of ln.figures ?? []) {
    used++;
    if (!(k in reg)) errors.push(`${ln.id}: unknown figure key ${k}`);
    else if (!ln.caption.includes(reg[k])) errors.push(`${ln.id}: "${reg[k]}" (${k}) is not in the caption: ${ln.caption}`);
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`figures ok: ${used} narration figures match, registry current (${Object.keys(reg).length} keys)`);
