// Converts data/*.yaml into src/generated/table.ts so the runtime needs no YAML parser.
// Validates the table on the way: unknown citation keys, duplicate ids or terms, and rows that
// would end up without a citation all fail the build.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(here, '../data');
const outFile = resolve(here, '../src/generated/table.ts');

const MARKETS = ['US', 'EU', 'UK', 'CA', 'ANZ'];
const ALLERGENS = ['milk', 'egg', 'fish', 'crustacean', 'mollusc', 'tree_nut', 'peanut', 'wheat', 'gluten', 'soy', 'sesame', 'celery', 'mustard', 'lupin', 'sulphite'];
const ICONS = ['milk', 'egg', 'wheat', 'fish', 'shrimp', 'shell', 'nut', 'peanut', 'soy', 'sesame', 'celery', 'mustard', 'lupin', 'sulphite', 'grain'];

const errors = [];
const fail = (msg) => errors.push(msg);
const load = (name) => parse(readFileSync(resolve(dataDir, name), 'utf8'));

/** "natural flavo(u)r(s)" -> natural flavor, natural flavors, natural flavour, natural flavours */
function expand(term) {
  const m = /\(([^()]*)\)/.exec(term);
  if (!m) return [term];
  const before = term.slice(0, m.index);
  const after = term.slice(m.index + m[0].length);
  return [...expand(before + m[1] + after), ...expand(before + after)];
}

function expandTerms(list, where) {
  const out = [];
  for (const raw of list ?? []) {
    if (typeof raw !== 'string' || !raw.trim()) {
      fail(`${where}: empty or non-string term`);
      continue;
    }
    for (const t of expand(raw.trim().toLowerCase())) {
      if (/[.*+?^${}()|[\]\\]/.test(t)) fail(`${where}: term "${t}" has regex characters; use patterns instead`);
      const norm = t.replace(/[\s-]+/g, ' ');
      if (!out.includes(norm)) out.push(norm);
    }
  }
  return out;
}

function checkMarkets(list, where) {
  if (list == null) return null;
  for (const m of list) if (!MARKETS.includes(m)) fail(`${where}: unknown market ${m}`);
  return MARKETS.filter((m) => list.includes(m));
}

function checkPatterns(list, where) {
  for (const p of list ?? []) {
    if (/(^|[^\\])\((?!\?)/.test(p)) fail(`${where}: pattern ${p} has a capturing group; use (?:...)`);
    try {
      new RegExp(p, 'iu');
    } catch (e) {
      fail(`${where}: bad pattern ${p}: ${e.message}`);
    }
  }
  return list ?? [];
}

const sources = load('_sources.yaml');
for (const [k, v] of Object.entries(sources)) {
  if (!v?.label || !/^https:\/\//.test(v?.url ?? '')) fail(`_sources.yaml: ${k} needs label and https url`);
}
const cite = (key, where) => {
  if (key == null) return null;
  if (!sources[key]) fail(`${where}: unknown citation key ${key}`);
  return key;
};

const marketsYaml = load('_markets.yaml');
const markets = {};
for (const m of MARKETS) {
  const v = marketsYaml[m];
  if (!v) {
    fail(`_markets.yaml: missing ${m}`);
    continue;
  }
  markets[m] = {
    label: v.label,
    law: cite(v.law, `_markets.${m}.law`),
    declaration: v.declaration,
    precautionary: cite(v.precautionary, `_markets.${m}.precautionary`),
  };
}

const files = readdirSync(dataDir).filter((f) => f.endsWith('.yaml') && !f.startsWith('_'));
const allergens = {};
for (const file of files) {
  const y = load(file);
  const where = file;
  if (!ALLERGENS.includes(y.id)) fail(`${where}: unknown allergen id ${y.id}`);
  if (`${y.id}.yaml` !== file) fail(`${where}: file name must be <id>.yaml`);
  if (!ICONS.includes(y.icon)) fail(`${where}: unknown icon ${y.icon}`);
  const names = y.names ?? {};
  const aMarkets = MARKETS.filter((m) => names[m]);
  for (const m of Object.keys(names)) if (!MARKETS.includes(m)) fail(`${where}: unknown market ${m}`);
  if (aMarkets.length === 0) fail(`${where}: no markets`);
  const law = Object.fromEntries(aMarkets.map((m) => [m, markets[m]?.law]));

  const ids = new Set();
  const termOwner = new Map();
  const claim = (terms, rowWhere) => {
    for (const t of terms) {
      if (termOwner.has(t)) fail(`${rowWhere}: term "${t}" already used by ${termOwner.get(t)}`);
      termOwner.set(t, rowWhere);
    }
  };

  const rules = (y.rules ?? []).map((r, i) => {
    const rw = `${where} rules[${i}] ${r.id}`;
    if (!r.id || ids.has(r.id)) fail(`${rw}: missing or duplicate id`);
    ids.add(r.id);
    const kind = r.kind ?? 'derived';
    if (kind !== 'name' && kind !== 'derived') fail(`${rw}: kind must be name or derived`);
    const terms = expandTerms(r.terms, rw);
    claim(terms, rw);
    const patterns = checkPatterns(r.patterns, rw);
    if (terms.length === 0 && patterns.length === 0) fail(`${rw}: needs terms or patterns`);
    const rowMarkets = checkMarkets(r.markets, rw);
    for (const m of rowMarkets ?? []) if (!aMarkets.includes(m)) fail(`${rw}: market ${m} not in the allergen's markets`);
    if (r.parent) checkPatterns([r.parent], rw);
    return {
      id: r.id,
      rule_id: `${y.id}.${kind}.${r.id}`,
      kind,
      terms,
      patterns,
      markets: rowMarkets,
      cite: cite(r.cite, rw),
      node_only: Boolean(r.node_only),
      compound: Boolean(r.compound),
      parent: r.parent ?? null,
    };
  });

  const exceptions = (y.exceptions ?? []).map((x, i) => {
    const xw = `${where} exceptions[${i}] ${x.id}`;
    if (!x.id || ids.has(`exception.${x.id}`)) fail(`${xw}: missing or duplicate id`);
    ids.add(`exception.${x.id}`);
    if (!x.why) fail(`${xw}: needs a why`);
    const terms = expandTerms(x.terms, xw);
    claim(terms, xw);
    return {
      id: x.id,
      rule_id: `${y.id}.exception.${x.id}`,
      terms,
      markets: checkMarkets(x.markets, xw),
      cite: cite(x.cite, xw),
      why: x.why ?? '',
    };
  });

  const notIn = {};
  for (const [m, v] of Object.entries(y.not_in ?? {})) {
    if (!MARKETS.includes(m)) fail(`${where}: not_in unknown market ${m}`);
    notIn[m] = { cite: cite(v.cite, `${where} not_in.${m}`), why: v.why };
  }

  allergens[y.id] = {
    id: y.id,
    icon: y.icon,
    names: Object.fromEntries(aMarkets.map((m) => [m, names[m]])),
    markets: aMarkets,
    law,
    sources: (y.sources ?? []).map((s) => cite(s, `${where} sources`)),
    includes: y.includes ?? [],
    reason: y.reason ?? {},
    not_in: notIn,
    rules,
    exceptions,
  };
}
for (const a of ALLERGENS) if (!allergens[a]) fail(`missing data/${a}.yaml`);
for (const a of Object.values(allergens)) {
  for (const inc of a.includes) if (!allergens[inc]) fail(`${a.id}: includes unknown allergen ${inc}`);
  // Every row needs a citation in every market it applies to.
  for (const r of a.rules) {
    for (const m of r.markets ?? a.markets) if (!r.cite && !a.law[m]) fail(`${a.id}.${r.id}: no citation for ${m}`);
  }
}

const unk = load('_unknowns.yaml');
const unknownIds = new Set();
const unknowns = (unk.rows ?? []).map((r, i) => {
  const w = `_unknowns.yaml rows[${i}] ${r.id}`;
  if (!r.id || unknownIds.has(r.id)) fail(`${w}: missing or duplicate id`);
  unknownIds.add(r.id);
  const terms = expandTerms(r.terms, w);
  const patterns = checkPatterns(r.patterns, w);
  if (terms.length === 0 && patterns.length === 0) fail(`${w}: needs terms or patterns`);
  if (!r.cite) fail(`${w}: needs cite`);
  return {
    id: r.id,
    rule_id: `unknown.${r.id}`,
    terms,
    patterns,
    qualifiers: expandTerms(r.qualifiers, w),
    cite: cite(r.cite, w),
    why: r.why ?? '',
  };
});

const oils = load('_refined_oils.yaml');
const exempt = {};
for (const [m, v] of Object.entries(oils.exempt ?? {})) {
  if (!MARKETS.includes(m)) fail(`_refined_oils.yaml: unknown market ${m}`);
  for (const a of v.allergens) if (!ALLERGENS.includes(a)) fail(`_refined_oils.yaml: unknown allergen ${a}`);
  exempt[m] = { allergens: v.allergens, cite: cite(v.cite, `_refined_oils.${m}`), why: v.why };
}
const refinedOils = {
  exempt,
  neverExempt: {
    terms: expandTerms(oils.never_exempt?.terms, '_refined_oils.never_exempt'),
    cite: cite(oils.never_exempt?.cite, '_refined_oils.never_exempt'),
    why: oils.never_exempt?.why ?? '',
  },
  oilWords: (oils.oil_words ?? []).map((w) => String(w).toLowerCase()),
  vocabulary: (oils.vocabulary ?? []).map((w) => String(w).toLowerCase()),
};

if (errors.length) {
  console.error(`gen-table: ${errors.length} problem(s) in data/:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}

const table = {
  sources,
  markets,
  allergens: Object.fromEntries(ALLERGENS.map((a) => [a, allergens[a]])),
  unknowns,
  refinedOils,
};
const json = JSON.stringify(table);
const version = createHash('sha1').update(json).digest('hex').slice(0, 8);
const body =
  `// Built from data/*.yaml by scripts/gen-table.mjs. Edit the YAML, then run \`npm run gen\`.\n` +
  `import type { RuleTable } from '../types.js';\n\n` +
  `export const RULES_VERSION = '${version}';\n\n` +
  `export const TABLE: RuleTable = ${JSON.stringify(table, null, 1)};\n`;
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, body);
const rows = Object.values(allergens).reduce((n, a) => n + a.rules.length + a.exceptions.length, 0);
console.log(`gen-table: ${Object.keys(allergens).length} allergens, ${rows} rows, ${unknowns.length} unknown rows, version ${version}`);
