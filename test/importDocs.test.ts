// The import format doc and the template files in docs/ say what the app's validator does.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IMPORT_ORDER, TEMPLATES } from '../src/shared/importCsv';

const doc = readFileSync(new URL('../docs/import-formats.md', import.meta.url), 'utf8');
const file = (name: string) => readFileSync(new URL(`../docs/import-templates/${name}`, import.meta.url), 'utf8');

describe('docs/import-formats.md', () => {
  it('lists every column with the help text the app shows', () => {
    for (const k of IMPORT_ORDER) {
      const t = TEMPLATES[k];
      expect(doc).toContain(t.purpose);
      for (const c of t.columns) expect(doc).toContain(`| \`${c.name}\` | ${c.required ? 'Yes' : 'No'} | ${c.help} |`);
    }
  });

  it('ships a template and a sample for each file that match the app', () => {
    IMPORT_ORDER.forEach((k, i) => {
      expect(file(`${i + 1}-${k}-template.csv`)).toBe(`${TEMPLATES[k].columns.map((c) => c.name).join(',')}\r\n`);
      expect(file(`${i + 1}-${k}-sample.csv`)).toBe(TEMPLATES[k].sample);
    });
  });
});
