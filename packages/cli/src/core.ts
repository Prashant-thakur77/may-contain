// The May Contain rules as plain functions with plain JSON results. The command line tool and the MCP server
// both call these, so they always give the same answer. Nothing here reads files or the network.
import {
  ALLERGENS,
  MARKET_IDS,
  analyze,
  bestOrder,
  checkLabel,
  checkPanel,
  diff,
  formatContainsLine,
  marketAllergens,
  parseContainsLine,
  runPlan,
  speciesIn,
  speciesLabel,
  withSpecies,
  type AllergenId,
  type AnalyzeOptions,
  type Hit,
  type Market,
  type Trace,
} from '@may-contain/rules';

export type MarketCode = 'US' | 'EU' | 'UK' | 'CA' | 'ANZ';
export const MARKETS: readonly MarketCode[] = MARKET_IDS as readonly MarketCode[];

export interface Options {
  /** US (default), EU, UK, CA or ANZ. */
  market?: MarketCode;
  /** Count highly refined soybean and peanut oil, which US, EU and UK law exempt. Off by default. */
  declareRefinedOils?: boolean;
}

export interface Finding {
  allergen: string;
  /** The words in the text that matched. */
  matched: string;
  rule: string;
  source: string;
  sourceUrl: string;
  note?: string;
}

export interface Vague {
  words: string;
  rule: string;
  /** What to do about it. */
  ask: string;
}

export interface IngredientCheck {
  market: MarketCode;
  allergens: string[];
  findings: Finding[];
  /** Parts that could hide an allergen, such as "spices" or "natural flavour". */
  vague: Vague[];
  /** Exempt ingredients the rules saw and did not count, with why. */
  notCounted: { allergen: string; matched: string; why: string }[];
  /** Present only when the text has a Contains line. */
  containsLine?: { printed: string; declares: string[]; missing: string[] };
  /** Present only when the text has a "may contain" sentence. */
  mayContain?: { printed: string; names: string[] };
  caution: string;
}

export interface ChangeCheck {
  market: MarketCode;
  verdict: 'hold' | 'ask_supplier' | 'pass';
  summary: string;
  added: { allergen: string; findings: Finding[]; declared: boolean }[];
  removed: string[];
  vagueAdded: Vague[];
  /**
   * The label's Contains line with what the change adds, when a Contains line was given. An allergen the change
   * removes stays: other ingredients of the product may still have it.
   */
  proposedContainsLine?: string;
}

export interface LabelCheck {
  market: MarketCode;
  status: 'red' | 'amber' | 'green';
  recipeAllergens: string[];
  declared: string[];
  findings: { severity: 'red' | 'amber' | 'info'; kind: string; allergen?: string; message: string; rule: string; source: string; sourceUrl: string; matched: string[] }[];
  proposedContainsLine: string;
}

export interface LineProductInput {
  name: string;
  ingredients: string;
}

export interface LinePlan {
  market: MarketCode;
  products: { name: string; leaves: string[] }[];
  fewestCleans: number;
  cleansInGivenOrder: number;
  runOrder: { product: string; cleanFirst: boolean; stillOnTheLine: string[] }[];
  note: string;
}

export const CAUTION = 'This lists what the rules find in the words given. It does not say that a product is safe for a person with an allergy, and it knows nothing about cross-contact in a factory.';

const PLAN_NOTE = 'The order is worked out from the ingredient lists given. A full clean means the allergen clean in your own procedure. Dust, rework and shared tools are yours to judge.';

const marketOf = (o: Options): Market => {
  const m = String(o.market ?? 'US').toUpperCase();
  if (!(MARKETS as readonly string[]).includes(m)) throw new Error(`Unknown market "${o.market}". Use one of: ${MARKETS.join(', ')}.`);
  return m as Market;
};
const opts = (o: Options): AnalyzeOptions => ({ market: marketOf(o), declareRefinedOils: !!o.declareRefinedOils });
const nameOf = (id: string, m: Market): string => {
  const a = (ALLERGENS as Record<string, { names: Partial<Record<Market, string>> }>)[id];
  return a?.names[m] ?? a?.names.US ?? id;
};
const need = (text: unknown, what: string): string => {
  const t = String(text ?? '').trim();
  if (t.length < 2) throw new Error(`Give ${what}.`);
  if (t.length > 40_000) throw new Error(`${what[0]!.toUpperCase()}${what.slice(1)} is over 40,000 characters.`);
  return t;
};

function findings(hits: readonly Hit[], m: Market): Finding[] {
  const out: Finding[] = [];
  for (const h of hits) {
    if (out.some((x) => x.rule === h.rule_id && x.matched.toUpperCase() === h.matched_text.toUpperCase())) continue;
    out.push({ allergen: nameOf(h.allergen, m), matched: h.matched_text, rule: h.rule_id, source: h.citation.label, sourceUrl: h.citation.url, ...(h.reason ? { note: h.reason } : {}) });
  }
  return out;
}

const vagueOf = (us: readonly { term: string; rule_id: string }[]): Vague[] =>
  [...new Map(us.map((u) => [u.term.toLowerCase(), { words: u.term, rule: u.rule_id, ask: 'Ask the supplier for the sub-ingredients. Vague is not the same as allergen-free.' }])).values()];

/** Check an ingredient list, or a whole printed panel with its Contains and "may contain" lines. */
export function checkIngredients(text: string, o: Options = {}): IngredientCheck {
  const m = marketOf(o);
  const panel = checkPanel(need(text, 'an ingredient list'), opts(o));
  const a = panel.analysis;
  return {
    market: m as MarketCode,
    allergens: a.allergens.map((id) => nameOf(id, m)),
    findings: findings(a.hits, m),
    vague: vagueOf(a.unknowns),
    notCounted: a.notes.map((n) => ({ allergen: nameOf(n.allergen, m), matched: n.matched_text, why: n.reason })),
    ...(panel.containsLine ? { containsLine: { printed: panel.containsLine, declares: panel.declared.map((id) => nameOf(id, m)), missing: panel.undeclared.map((id) => nameOf(id, m)) } } : {}),
    ...(panel.precautionary ? { mayContain: { printed: panel.precautionary, names: panel.mayContain.map((id) => nameOf(id, m)) } } : {}),
    caution: CAUTION,
  };
}

function proposed(recipe: string, containsLine: string, o: AnalyzeOptions): string {
  const m = o.market ?? 'US';
  const found = analyze(recipe, o).allergens;
  const declared = parseContainsLine(containsLine, m);
  const ordered = [...declared.filter((x) => found.includes(x)), ...found.filter((x) => !declared.includes(x))];
  const f = formatContainsLine(ordered, m);
  return f.line ? withSpecies(f.line, recipe, o) : (f.note ?? '');
}

function lineWith(declared: AllergenId[], added: AllergenId[], after: string, o: AnalyzeOptions): string {
  const f = formatContainsLine([...declared, ...added.filter((x) => !declared.includes(x))], o.market ?? 'US');
  return f.line ? withSpecies(f.line, after, o) : (f.note ?? '');
}

/**
 * A supplier change: the ingredient as it was, as it is now, and optionally the printed Contains line of a label
 * that uses it. "hold" means an allergen is new and the label does not declare it.
 */
export function checkChange(before: string, after: string, containsLine = '', o: Options = {}): ChangeCheck {
  const m = marketOf(o);
  const op = opts(o);
  const d = diff(need(before, 'the ingredient as it was'), need(after, 'the ingredient as it is now'), op);
  const declared = containsLine ? parseContainsLine(containsLine, m) : [];
  const added = d.added.map((e) => ({ allergen: nameOf(e.allergen, m), findings: findings(e.hits, m), declared: declared.includes(e.allergen) }));
  const vagueAdded = vagueOf(d.unknownAdded);
  const undeclared = added.filter((a) => !a.declared);
  const verdict: ChangeCheck['verdict'] = undeclared.length ? 'hold' : vagueAdded.length ? 'ask_supplier' : 'pass';
  const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const summary =
    verdict === 'hold'
      ? `The change adds ${list(undeclared.map((a) => a.allergen.toLowerCase()))}${containsLine ? ', and the Contains line does not declare it' : ''}. Hold the label until someone who owns it decides.`
      : verdict === 'ask_supplier'
        ? `No named allergen is added, but ${list(vagueAdded.map((v) => `"${v.words}"`))} could hide one. Ask the supplier for a breakdown before printing.`
        : added.length
          ? `The change adds ${list(added.map((a) => a.allergen.toLowerCase()))}, which the Contains line declares already.`
          : 'The change adds no allergen the rules know of.';
  return {
    market: m as MarketCode,
    verdict,
    summary,
    added,
    removed: d.removed.map((e) => nameOf(e.allergen, m)),
    vagueAdded,
    ...(containsLine ? { proposedContainsLine: lineWith(declared, d.added.map((e) => e.allergen), after, op) } : {}),
  };
}

/** A printed label against today's recipe: Contains line, "may contain" line and free-from claims. */
export function checkLabelAgainstRecipe(input: { recipe: string; containsLine?: string; mayContain?: string; claims?: string }, o: Options = {}): LabelCheck {
  const m = marketOf(o);
  const op = opts(o);
  const recipe = need(input.recipe, "today's recipe");
  const r = checkLabel({ recipe, containsLine: input.containsLine ?? '', precautionary: input.mayContain ?? '', claims: input.claims ?? '' }, op);
  return {
    market: m as MarketCode,
    status: r.status,
    recipeAllergens: r.recipeAllergens.map((id) => nameOf(id, m)),
    declared: r.declared.map((id) => nameOf(id, m)),
    findings: r.findings.map((f) => ({
      severity: f.severity,
      kind: f.kind,
      ...(f.allergen ? { allergen: nameOf(f.allergen, m) } : {}),
      message: f.message,
      rule: f.ruleId,
      source: f.citation.label,
      sourceUrl: f.citation.url,
      matched: [...new Set(f.hits.map((h) => h.matched_text))],
    })),
    proposedContainsLine: proposed(recipe, input.containsLine ?? '', op),
  };
}

/** The Contains line the rules would print for a recipe (in the EU and UK: how to declare instead). */
export function proposeContainsLine(recipe: string, o: Options = {}): { market: MarketCode; line: string; allergens: string[] } {
  const m = marketOf(o);
  const op = opts(o);
  const text = need(recipe, 'a recipe');
  return { market: m as MarketCode, line: proposed(text, '', op), allergens: analyze(text, op).allergens.map((id: AllergenId) => nameOf(id, m)) };
}

function tracesOf(text: string, o: AnalyzeOptions): Trace[] {
  const m = o.market ?? 'US';
  const a = analyze(text, o);
  const species = speciesIn(text, o);
  return [
    ...a.allergens.flatMap((id) => {
      const named = [...(species.get(id) ?? [])].sort();
      return named.length ? named.map((sp) => ({ key: `${id}:${sp}`, label: `${nameOf(id, m)} (${speciesLabel(sp)})` })) : [{ key: id, label: nameOf(id, m) }];
    }),
    ...[...new Set(a.unknowns.map((u) => u.term.toLowerCase()))].map((t) => ({ key: `?:${t}`, label: `"${t}", not broken down`, vague: true })),
  ];
}

/** The run order on one shared line with the fewest full allergen cleans. Exact, not a guess. */
export function planLine(products: readonly LineProductInput[], o: Options = {}): LinePlan {
  const m = marketOf(o);
  const op = { ...opts(o), separateItems: false };
  if (!Array.isArray(products) || products.length < 2) throw new Error('Give at least two products, each with a name and its ingredients.');
  if (products.length > 60) throw new Error('Give at most 60 products.');
  const items = products.map((p, i) => ({ id: String(i), name: String(p.name ?? '').trim() || `Product ${i + 1}`, traces: tracesOf(need(p.ingredients, `the ingredients of ${p.name || `product ${i + 1}`}`), op) }));
  const best = runPlan(bestOrder(items));
  return {
    market: m as MarketCode,
    products: items.map((p) => ({ name: p.name, leaves: p.traces.map((t) => t.label) })),
    fewestCleans: best.cleans,
    cleansInGivenOrder: runPlan(items).cleans,
    runOrder: best.steps.map((s) => ({ product: s.name, cleanFirst: s.clean, stillOnTheLine: s.left.map((t) => t.label) })),
    note: PLAN_NOTE,
  };
}

export interface AllergenMatrix {
  market: MarketCode;
  /** The market's allergens, in its own order: the columns. */
  allergens: string[];
  rows: { product: string; contains: string[]; askTheSupplier: string[] }[];
  /** How many products contain each allergen. */
  counts: Record<string, number>;
  caution: string;
}

/** Product × allergen, from each product's ingredient list. A blank cell is "not found in the words", never "free from". */
export function allergenMatrix(products: readonly LineProductInput[], o: Options = {}): AllergenMatrix {
  const m = marketOf(o);
  if (!Array.isArray(products) || products.length < 1) throw new Error('Give at least one product, with a name and its ingredients.');
  if (products.length > 1000) throw new Error('Give at most 1,000 products.');
  const allergens = marketAllergens(m).map((id) => nameOf(id, m));
  const rows = products.map((p, i) => {
    const product = String(p.name ?? '').trim() || `Product ${i + 1}`;
    const c = checkIngredients(need(p.ingredients, `the ingredients of ${product}`), o);
    return { product, contains: allergens.filter((a) => c.allergens.includes(a)), askTheSupplier: [...new Set(c.vague.map((v) => v.words))] };
  });
  const counts = Object.fromEntries(allergens.map((a) => [a, rows.filter((r) => r.contains.includes(a)).length]));
  return { market: m as MarketCode, allergens, rows, counts, caution: CAUTION };
}

/** The matrix as CSV: one column per allergen ("x" when found), then what to ask the supplier. */
export function matrixCsv(mx: AllergenMatrix): string {
  const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const head = ['Product', ...mx.allergens, 'Ask the supplier'].map(cell).join(',');
  return [head, ...mx.rows.map((r) => [r.product, ...mx.allergens.map((a) => (r.contains.includes(a) ? 'x' : '')), r.askTheSupplier.join('; ')].map(cell).join(','))].join('\n');
}

/** Every allergen the rules know for a market, with its printed name. */
export function allergensFor(o: Options = {}): { market: MarketCode; allergens: { id: string; name: string }[] } {
  const m = marketOf(o);
  return { market: m as MarketCode, allergens: marketAllergens(m).map((id) => ({ id, name: nameOf(id, m) })) };
}

/** Read a line plan file: CSV with "name" and "ingredients" columns, or JSON [{name, ingredients}]. */
export function readProducts(text: string): LineProductInput[] {
  const t = text.replace(/^\uFEFF/, '').trim();
  if (t.startsWith('[')) return JSON.parse(t) as LineProductInput[];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i]!;
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  row.push(cell);
  rows.push(row);
  const head = rows.shift()!.map((h) => h.trim().toLowerCase());
  const n = head.indexOf('name');
  const ing = head.findIndex((h) => h === 'ingredients' || h === 'ingredient list' || h === 'recipe');
  if (n < 0 || ing < 0) throw new Error('The file needs a "name" column and an "ingredients" column.');
  return rows.filter((r) => r.some((c) => c.trim())).map((r) => ({ name: (r[n] ?? '').trim(), ingredients: (r[ing] ?? '').trim() }));
}
