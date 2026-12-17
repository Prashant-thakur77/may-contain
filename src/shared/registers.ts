// The coordinator's registers as pure functions of the site's master data (SiteData). The resolvers load
// SiteData from Forge SQL; the mock backend builds it from the Hartwell catalog. Every allergen decision
// comes from @may-contain/rules (checkLabel, analyze, evaluateProduct); nothing here guesses one.
import { ALLERGENS, allergensNamed, analyze, checkLabel, formatContainsLine, marketAllergens, parseContainsLine, withSpecies, type AllergenId, type AnalyzeOptions, type Hit, type LabelFinding, type Market } from '@may-contain/rules';
import { evaluateProduct } from '../pipeline/evaluate';
import { unprinted } from './jobStatus';
import type {
  CheckStatus,
  FindingView,
  LabelCheckRow,
  LabelCheckView,
  MatchedWord,
  MatrixCell,
  MatrixRow,
  MatrixView,
  PalRegisterView,
  PalRow,
  QuestionnaireRow,
  QuestionnaireView,
  SiteData,
  SiteIngredient,
  SiteLabel,
  SitePending,
  SiteProduct,
  StatementRow,
  StatementStatus,
  StatementView,
  WhatIfView,
  AuditView,
  ProofCheckItem,
  ProofView,
} from './registerTypes';

export const NOT_A_CLAIM =
  '"Not in recipe" means the rules found no such ingredient in today\'s recipe. It is not a "free-from" claim: cross-contact is covered only by the precautionary line and your own controls.';

export function allergenName(id: string, market: Market): string {
  const a = (ALLERGENS as Record<string, { names: Partial<Record<Market, string>> }>)[id];
  return a?.names?.[market] ?? a?.names?.US ?? Object.values(a?.names ?? {})[0] ?? id;
}

export function analyzeOptions(data: SiteData): AnalyzeOptions {
  return {
    market: data.market,
    declareRefinedOils: data.declareRefinedOils,
    separateItems: true, // recipes here are joined from the site's own ingredients
    customSynonyms: data.synonyms.filter((s) => (ALLERGENS as Record<string, unknown>)[s.allergen]).map((s) => ({ allergen: s.allergen as AllergenId, term: s.term })),
  };
}

const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));

/** The recipe as one ingredient list, with the character span of each recipe line. */
export function recipeOf(data: SiteData, p: SiteProduct, ings = byId(data.ingredients)) {
  const parts: { ing: SiteIngredient; start: number; end: number }[] = [];
  let text = 'INGREDIENTS: ';
  p.recipe.forEach((id, i) => {
    const ing = ings.get(id);
    if (!ing) return;
    if (i > 0 && parts.length) text += ', ';
    parts.push({ ing, start: text.length, end: text.length + ing.labelText.length });
    text += ing.labelText;
  });
  text += '.';
  return { text, parts, labels: parts.map((x) => x.ing.labelText) };
}

/**
 * The site's data with a product's announced supplier changes applied to its recipe: changes that were not on
 * its label when they came, and that no open hold asks about. Other products are untouched.
 */
export function withAnnounced(data: SiteData, productId: string): { data: SiteData; notes: SitePending[] } {
  const notes = (data.pending ?? []).filter((q) => q.productId === productId);
  if (!notes.length) return { data, notes };
  const after = new Map(notes.map((q) => [q.ingredientId, q.ingredientAfter]));
  return { data: { ...data, ingredients: data.ingredients.map((i) => (after.has(i.id) ? { ...i, labelText: after.get(i.id)! } : i)) }, notes };
}

const ingName = (i: SiteIngredient) => `${i.name} (${i.itemCode}${i.supplierName ? `, ${i.supplierName}` : ''})`;

function matchedWords(hits: Hit[], parts: { ing: SiteIngredient; start: number; end: number }[]): MatchedWord[] {
  const out: MatchedWord[] = [];
  for (const h of hits) {
    const at = parts.find((x) => h.span[0] >= x.start && h.span[0] < x.end);
    const m = { words: h.matched_text, ingredient: at ? ingName(at.ing) : '' };
    if (!out.some((o) => o.words.toUpperCase() === m.words.toUpperCase() && o.ingredient === m.ingredient)) out.push(m);
  }
  return out;
}

function findingView(f: LabelFinding, market: Market, parts: { ing: SiteIngredient; start: number; end: number }[], recipe: string): FindingView {
  const matched = matchedWords(f.hits, parts);
  if (!matched.length && f.term && f.kind === 'unknown') {
    const pos = recipe.toUpperCase().indexOf(f.term.toUpperCase());
    const at = parts.find((x) => pos >= x.start && pos < x.end);
    matched.push({ words: f.term, ingredient: at ? ingName(at.ing) : '' });
  }
  return {
    kind: f.kind,
    severity: f.severity,
    allergen: f.allergen,
    allergenLabel: f.allergen ? allergenName(f.allergen, market) : undefined,
    term: f.term,
    message: f.kind === 'unknown' && matched[0]?.ingredient ? `${f.message} It is in ${matched[0].ingredient}.` : f.message,
    ruleId: f.ruleId,
    citation: f.citation,
    matched,
  };
}

/** The Contains line the rules would print today, keeping the printed order and naming the species a market asks for. */
export function proposedLine(recipe: string, containsLine: string, opts: AnalyzeOptions): string {
  const market = opts.market ?? 'US';
  const a = analyze(recipe, opts);
  const declared = parseContainsLine(containsLine, market);
  const ordered = [...declared.filter((x) => a.allergens.includes(x)), ...a.allergens.filter((x) => !declared.includes(x))];
  const f = formatContainsLine(ordered, market);
  return f.line ? withSpecies(f.line, recipe, opts) : (f.note ?? '');
}

const RANK: Record<CheckStatus, number> = { red: 0, amber: 1, green: 2 };

/** Feature 1: every current label against today's recipe. */
export function labelCheck(data: SiteData, now = new Date()): Omit<LabelCheckView, 'canFix'> {
  const opts = analyzeOptions(data);
  const ings = byId(data.ingredients);
  const labels = new Map<string, SiteLabel>(data.labels.map((l) => [l.productId, l]));
  const pal = new Map(data.pal.map((p) => [p.productId, p]));
  const rows: LabelCheckRow[] = [];
  for (const p of data.products) {
    const label = labels.get(p.id);
    const ahead = withAnnounced(data, p.id);
    const r = recipeOf(ahead.data, p, ahead.notes.length ? undefined : ings);
    const reg = pal.get(p.id);
    const base = {
      productId: p.id,
      product: p.name,
      gtin: p.gtin,
      line: p.line,
      recipe: r.text,
      claims: reg?.claims ?? '',
      palReason: reg?.reason ?? '',
      palSource: reg?.source ?? '',
      openHolds: data.openHolds.filter((h) => h.productId === p.id).map((h) => ({ issueKey: h.issueKey, allergen: h.kind === 'unknown' ? '?' : h.allergen })),
      printJobs: data.printJobs.filter((j) => j.productId === p.id && unprinted(j.status)).map((j) => ({ issueKey: j.issueKey, status: j.status })),
    };
    if (!label) {
      rows.push({ ...base, labelId: '', labelVersion: 0, containsLine: '', palLine: '', status: 'amber', proposedContainsLine: proposedLine(r.text, '', opts), findings: [{ kind: 'no_label', severity: 'amber', message: 'No current label version is on file for this product.', ruleId: 'label.none', citation: { label: 'May Contain', url: '' }, matched: [] }] });
      continue;
    }
    const res = checkLabel({ recipe: r.text, containsLine: label.containsLine, printedIngredients: label.ingredientsText, precautionary: label.palLine, claims: reg?.claims ?? '', palReason: reg?.reason ?? '', checkPalReason: true }, opts);
    const fix = data.labelFixes.find((f) => f.labelId === label.id && f.state !== 'done');
    rows.push({
      ...base,
      labelId: label.id,
      labelVersion: label.version,
      containsLine: label.containsLine,
      palLine: label.palLine,
      status: res.status,
      findings: res.findings.map((f) => findingView(f, data.market, r.parts, r.text)),
      proposedContainsLine: proposedLine(r.text, label.containsLine, opts),
      labelFix: fix ? { issueKey: fix.issueKey, state: fix.state } : undefined,
      fromNotes: ahead.notes.length ? [...new Map(ahead.notes.map((q) => [q.requestKey, { requestKey: q.requestKey, summary: q.summary }])).values()] : undefined,
    });
  }
  rows.sort((a, b) => RANK[a.status] - RANK[b.status] || a.product.localeCompare(b.product));
  const counts = { red: 0, amber: 0, green: 0 } as Record<CheckStatus, number>;
  for (const r of rows) counts[r.status] += 1;
  return { market: data.market, checkedAt: now.toISOString(), counts, rows, empty: data.products.length === 0 };
}

const PAL_KINDS = new Set(['pal_only', 'pal_on_ingredient', 'pal_blanket', 'pal_no_reason', 'free_from_conflict', 'gluten_free_source', 'gluten_free_test']);

/** Feature 5: every precautionary line and claim, with its recorded reason and what the rules say about it. */
export function palRegister(data: SiteData, check = labelCheck(data)): PalRegisterView {
  const rows: PalRow[] = [];
  const withoutPal: string[] = [];
  for (const r of check.rows) {
    if (!r.palLine && !r.claims) {
      withoutPal.push(r.product);
      continue;
    }
    const findings = r.findings.filter((f) => PAL_KINDS.has(f.kind));
    const status: CheckStatus = findings.some((f) => f.severity === 'red') ? 'red' : findings.some((f) => f.severity === 'amber') ? 'amber' : 'green';
    const reg = data.pal.find((p) => p.productId === r.productId);
    rows.push({ productId: r.productId, product: r.product, line: r.line, labelVersion: r.labelVersion, palLine: r.palLine, claims: r.claims, reason: r.palReason, source: r.palSource, updatedBy: reg?.updatedBy, updatedAt: reg?.updatedAt, status, findings });
  }
  rows.sort((a, b) => RANK[a.status] - RANK[b.status] || a.product.localeCompare(b.product));
  return { rows, withoutPal: withoutPal.sort() };
}

/** The new printed Contains line in the label's style: "CONTAINS: WHEAT, EGG." */
export function printedStyle(line: string): string {
  return line.toUpperCase().replace(/^CONTAINS:?\s*/i, 'CONTAINS: ').replace(/\.?$/, '.');
}

/** A precautionary line that names an allergen now in the recipe is dropped (FDA Q&A D.14); others stay. */
export function keepPal(pal: string, recipeAllergens: string[], market: Market): string {
  if (!pal) return '';
  return allergensNamed(pal, market).some((a) => recipeAllergens.includes(a)) ? '' : pal;
}

// ---------- feature 2: allergen matrix and questionnaire ----------

function cellsFrom(hits: Hit[], unknowns: { term: string; rule_id: string }[], allergens: AllergenId[], attribute: (h: Hit) => string | undefined): Record<string, MatrixCell> {
  const cells: Record<string, MatrixCell> = {};
  for (const a of allergens) {
    const hs = hits.filter((h) => h.allergen === a);
    if (hs.length) {
      const why: MatrixCell['why'] = [];
      for (const h of hs) {
        const w = { words: h.matched_text, ingredient: attribute(h), ruleId: h.rule_id, citation: h.citation };
        if (!why.some((x) => x.words.toUpperCase() === w.words.toUpperCase() && x.ingredient === w.ingredient)) why.push(w);
      }
      cells[a] = { state: 'contains', why };
    } else if (unknowns.length) {
      cells[a] = { state: 'unknown', why: unknowns.map((u) => ({ words: u.term, ruleId: u.rule_id })), note: `Needs a breakdown: ${unknowns.map((u) => u.term).join(', ')}` };
    } else cells[a] = { state: 'none', why: [] };
  }
  return cells;
}

export function allergenMatrix(data: SiteData, filters: { line?: string; supplier?: string } = {}): MatrixView {
  const opts = analyzeOptions(data);
  const market = data.market;
  const allergens = marketAllergens(market);
  const ings = byId(data.ingredients);
  const labels = new Map(data.labels.map((l) => [l.productId, l]));
  const pal = new Map(data.pal.map((p) => [p.productId, p]));
  const supplierOk = (i: SiteIngredient) => !filters.supplier || i.supplierName === filters.supplier;
  const ingredientRows: MatrixRow[] = data.ingredients
    .filter(supplierOk)
    .filter((i) => !filters.line || data.products.some((p) => p.line === filters.line && p.recipe.includes(i.id)))
    .map((i) => {
      const a = analyze(i.labelText, opts);
      return { id: i.id, name: i.name, sub: `${i.itemCode} · ${i.supplierName}`, supplier: i.supplierName, cells: cellsFrom(a.hits, a.unknowns, allergens, () => undefined) };
    })
    .sort((x, y) => x.name.localeCompare(y.name));
  const productRows: MatrixRow[] = data.products
    .filter((p) => !filters.line || p.line === filters.line)
    .filter((p) => !filters.supplier || p.recipe.some((id) => ings.get(id)?.supplierName === filters.supplier))
    .map((p) => {
      const r = recipeOf(data, p, ings);
      const a = analyze(r.text, opts);
      const attribute = (h: Hit) => {
        const at = r.parts.find((x) => h.span[0] >= x.start && h.span[0] < x.end);
        return at ? ingName(at.ing) : undefined;
      };
      const cells = cellsFrom(a.hits, a.unknowns, allergens, attribute);
      const label = labels.get(p.id);
      if (label?.palLine) {
        const reg = pal.get(p.id);
        for (const x of allergensNamed(label.palLine, market)) {
          if (cells[x] && cells[x].state !== 'contains') cells[x] = { state: 'may_contain', why: [{ words: label.palLine, ruleId: 'pal.statement' }], note: reg?.reason ? `Reason on record: ${reg.reason}` : 'No reason on record' };
        }
      }
      return { id: p.id, name: p.name, sub: `${p.line} · ${p.gtin}`, line: p.line, cells };
    })
    .sort((x, y) => x.name.localeCompare(y.name));
  return {
    market,
    allergens: allergens.map((id) => ({ id, label: allergenName(id, market) })),
    ingredients: ingredientRows,
    products: productRows,
    filters: { lines: [...new Set(data.products.map((p) => p.line))].sort(), suppliers: [...new Set(data.ingredients.map((i) => i.supplierName).filter(Boolean))].sort() },
  };
}

export function questionnaire(data: SiteData, productId: string, now = new Date()): QuestionnaireView | null {
  const p = data.products.find((x) => x.id === productId);
  if (!p) return null;
  const market = data.market;
  const opts = analyzeOptions(data);
  const r = recipeOf(data, p);
  const a = analyze(r.text, opts);
  const label = data.labels.find((l) => l.productId === p.id);
  const reg = data.pal.find((x) => x.productId === p.id);
  const palSet = new Set(label?.palLine ? allergensNamed(label.palLine, market) : []);
  const rows: QuestionnaireRow[] = marketAllergens(market).map((id) => {
    const hs = a.hits.filter((h) => h.allergen === id);
    const allergenLabel = allergenName(id, market);
    if (hs.length) {
      const m = matchedWords(hs, r.parts);
      return { allergen: id, allergenLabel, answer: 'Contains', evidence: m.map((x) => `${x.words}${x.ingredient ? ` in ${x.ingredient}` : ''}`).join('; '), ruleId: hs[0]!.rule_id, source: hs[0]!.citation };
    }
    if (palSet.has(id)) return { allergen: id, allergenLabel, answer: 'May contain', evidence: `Precautionary line "${label!.palLine}"${reg?.reason ? `. Reason on record: ${reg.reason}` : '. No reason on record.'}`, ruleId: 'pal.statement' };
    if (a.unknowns.length) return { allergen: id, allergenLabel, answer: 'Ask the supplier', evidence: `Not found, but ${a.unknowns.map((u) => `"${u.term}"`).join(', ')} needs a breakdown from the supplier first.`, ruleId: a.unknowns[0]!.rule_id, source: a.unknowns[0]!.citation };
    return { allergen: id, allergenLabel, answer: 'Not in recipe', evidence: 'The rules found no ingredient that is or contains it in today\'s recipe.' };
  });
  return {
    product: p.name,
    gtin: p.gtin,
    line: p.line,
    labelVersion: label?.version ?? 0,
    market,
    containsLine: label?.containsLine ?? '',
    palLine: label?.palLine ?? '',
    palReason: reg?.reason ?? '',
    recipe: r.text,
    rows,
    generatedAt: now.toISOString(),
    note: NOT_A_CLAIM,
  };
}

// ---------- feature 4: what-if substitution ----------

function headOf(text: string): string {
  const i = text.indexOf('(');
  return (i > 0 ? text.slice(0, i) : text).trim();
}

/** The ingredient as it would read with the alternate supplier's statement as its breakdown. */
export function ingredientWithStatement(ing: SiteIngredient, statement: string, printedName?: string): string {
  const s = statement.replace(/\s+/g, ' ').trim().replace(/^ingredients?\s*:\s*/i, '').replace(/[.\s]+$/, '');
  if (!s) return ing.labelText;
  const head = (printedName?.trim() || headOf(ing.labelText)).toUpperCase();
  const up = s.toUpperCase();
  if (up === head || up.startsWith(`${head} (`)) return up;
  return `${head} (${up})`;
}

export function whatIf(data: SiteData, ingredientId: string, statement: string, printedName?: string): WhatIfView | null {
  const ing = data.ingredients.find((i) => i.id === ingredientId);
  if (!ing) return null;
  const opts = analyzeOptions(data);
  const market = data.market;
  const after = ingredientWithStatement(ing, statement, printedName);
  const before = ing.labelText;
  const b = analyze(before, opts);
  const a = analyze(after, opts);
  const added = a.allergens.filter((x) => !b.allergens.includes(x));
  const removed = b.allergens.filter((x) => !a.allergens.includes(x));
  const known = new Set(b.unknowns.map((u) => u.term.toLowerCase()));
  const labels = new Map(data.labels.map((l) => [l.productId, l]));
  const products = data.products
    .filter((p) => p.recipe.includes(ing.id))
    .map((p) => {
      const r = recipeOf(data, p);
      const idx = r.parts.findIndex((x) => x.ing.id === ing.id);
      const label = labels.get(p.id);
      const v = evaluateProduct(r.labels, idx, { before, after, summary: '', quote: '', stated: after }, { ingredients_text: label?.ingredientsText ?? '', contains_line: label?.containsLine ?? '', version: label?.version ?? 0 }, opts);
      const newAllergens = v.newAllergens.map((id) => ({ id, label: allergenName(id, market), matched: [...new Set((v.hitsByAllergen[id] ?? []).map((h) => h.matched_text))], ruleIds: [...new Set((v.hitsByAllergen[id] ?? []).map((h) => h.rule_id))] }));
      return {
        productId: p.id,
        product: p.name,
        line: p.line,
        labelVersion: label?.version ?? 0,
        containsLine: label?.containsLine ?? '',
        newAllergens,
        removedAllergens: v.removedAllergens.map((id) => ({ id, label: allergenName(id, market) })),
        proposedContainsLine: v.proposedContainsLine,
        changesLabel: newAllergens.length > 0 || v.removedAllergens.length > 0,
        printJobs: data.printJobs.filter((j) => j.productId === p.id && unprinted(j.status)).map((j) => ({ issueKey: j.issueKey, status: j.status })),
      };
    })
    .sort((x, y) => Number(y.changesLabel) - Number(x.changesLabel) || x.product.localeCompare(y.product));
  const unknowns = a.unknowns.filter((u) => !known.has(u.term.toLowerCase())).map((u) => ({ term: u.term, ruleId: u.rule_id, why: `Ask ${ing.supplierName || 'the supplier'} for the sub-ingredients of "${u.term}".` }));
  const changing = products.filter((p) => p.changesLabel).length;
  // The recipe on file can already have this ingredient while a printed label still lacks it
  const gaps = products.filter((p) => p.newAllergens.length);
  const missing = [...new Set(gaps.flatMap((p) => p.newAllergens.map((x) => x.label.toLowerCase())))].join(', ');
  const summary = added.length
    ? `This statement adds ${added.map((x) => allergenName(x, market).toLowerCase()).join(', ')} to ${ing.name}: ${changing} of the ${products.length} product label${products.length === 1 ? '' : 's'} using it would need a new Contains line${changing < products.length ? ' (the others already declare it)' : ''}.`
    : gaps.length
      ? `The recipe on file already has ${missing} from ${ing.name}, but ${gaps.length} of the ${products.length} product label${products.length === 1 ? '' : 's'} using it ${gaps.length === 1 ? 'does' : 'do'} not declare it.`
    : unknowns.length
      ? `No new allergen found, but ${unknowns.length} part${unknowns.length === 1 ? '' : 's'} need a breakdown before you can switch.`
      : `No allergen difference for the ${products.length} product${products.length === 1 ? '' : 's'} that use it.`;
  return {
    ingredient: { id: ing.id, name: ing.name, itemCode: ing.itemCode, supplier: ing.supplierName, before, after },
    added: added.map((id) => {
      const hs = a.hits.filter((h) => h.allergen === id);
      return { id, label: allergenName(id, market), matched: [...new Set(hs.map((h) => h.matched_text))], ruleIds: [...new Set(hs.map((h) => h.rule_id))], sources: hs.map((h) => h.citation).filter((c, i, all) => all.findIndex((x) => x.url === c.url) === i) };
    }),
    removed: removed.map((id) => ({ id, label: allergenName(id, market) })),
    unknowns,
    products,
    market,
    summary,
    note: 'A preview only: nothing is held, no issue is created and no data changes.',
  };
}

// ---------- feature 7: supplier statement register ----------

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`)) / 86400000);
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

export function statementRegister(data: SiteData, today: string, dueWithinDays = 30): Omit<StatementView, 'canRequest'> {
  const st = new Map(data.statements.map((s) => [s.ingredientId, s]));
  const rows: StatementRow[] = data.ingredients.map((i) => {
    const s = st.get(i.id);
    const daysLeft = s?.reviewBy ? daysBetween(today, s.reviewBy) : null;
    const requested = !!s?.requestKey && (!s.reconfirmedAt || (s.requestedAt ?? '') > s.reconfirmedAt);
    let status: StatementStatus = daysLeft === null ? 'no_date' : daysLeft < 0 ? 'overdue' : daysLeft <= dueWithinDays ? 'due_soon' : 'current';
    if (requested) status = 'requested';
    return {
      ingredientId: i.id,
      ingredient: i.name,
      itemCode: i.itemCode,
      supplier: i.supplierName,
      statement: i.statement || i.labelText,
      statementDate: s?.statementDate ?? null,
      reviewBy: s?.reviewBy ?? null,
      daysLeft,
      status,
      usedIn: data.products.filter((p) => p.recipe.includes(i.id)).length,
      request: s?.requestKey ? { key: s.requestKey, at: s.requestedAt } : undefined,
      reconfirmedAt: s?.reconfirmedAt ?? null,
    };
  });
  const order: Record<StatementStatus, number> = { overdue: 0, requested: 1, due_soon: 2, no_date: 3, current: 4 };
  rows.sort((a, b) => order[a.status] - order[b.status] || (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9) || a.ingredient.localeCompare(b.ingredient));
  const counts = { overdue: 0, due_soon: 0, current: 0, no_date: 0, requested: 0 } as Record<StatementStatus, number>;
  for (const r of rows) counts[r.status] += 1;
  return { today, counts, rows, dueWithinDays };
}

/** The text of a reconfirmation request: the statement on file and what to send back. */
export function reconfirmationText(ing: SiteIngredient, row: { statementDate: string | null }): { summary: string; body: string[] } {
  return {
    summary: `Please reconfirm the allergen statement for ${ing.itemCode} ${ing.name}`,
    body: [
      `Hello ${ing.supplierName || 'there'}. We keep a record of each supplier's ingredient statement and ask for it again before it is due for review.`,
      `Item: ${ing.itemCode} ${ing.name}${row.statementDate ? ` (statement on file from ${row.statementDate})` : ''}.`,
      `Statement on file: ${ing.statement || ing.labelText}`,
      'Please reply to this request with either "No change: the statement above is current", or the current full ingredient statement, including the sub-ingredients of any compound ingredient and any change to allergens.',
    ],
  };
}

// ---------- CSV ----------

export function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  // Cells that a spreadsheet would run as a formula are prefixed with a quote.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function labelCheckCsv(v: Pick<LabelCheckView, 'rows'>): string {
  const rows: unknown[][] = [];
  for (const r of v.rows) {
    const fs = r.findings.length ? r.findings : [null];
    for (const f of fs) rows.push([r.product, r.gtin, r.line, r.labelVersion, r.status, r.containsLine, r.palLine, f?.severity ?? '', f?.message ?? 'Nothing found', f?.matched.map((m) => `${m.words}${m.ingredient ? ` (${m.ingredient})` : ''}`).join('; ') ?? '', f?.ruleId ?? '', f?.citation.label ?? '', r.status === 'green' ? '' : r.proposedContainsLine]);
  }
  return toCsv(['Product', 'GTIN', 'Line', 'Label version', 'Status', 'Printed Contains line', 'Precautionary line', 'Finding', 'What the rules found', 'Matched words (ingredient)', 'Rule', 'Source', 'Contains line from today\'s recipe'], rows);
}

const CELL_TEXT: Record<string, string> = { contains: 'Contains', may_contain: 'May contain', unknown: '?', none: '' };

export function matrixCsv(v: MatrixView, which: 'products' | 'ingredients'): string {
  const rows = (which === 'products' ? v.products : v.ingredients).map((r) => [r.name, r.sub, ...v.allergens.map((a) => {
    const c = r.cells[a.id];
    if (!c || c.state === 'none') return '';
    const why = c.why.map((w) => `${w.words}${w.ingredient ? ` in ${w.ingredient}` : ''} [${w.ruleId}]`).join('; ');
    return `${CELL_TEXT[c.state]}: ${why}${c.note && c.state !== 'unknown' ? ` (${c.note})` : ''}`;
  })]);
  return toCsv([which === 'products' ? 'Product' : 'Raw material', which === 'products' ? 'Line · GTIN' : 'Item code · Supplier', ...v.allergens.map((a) => a.label)], rows);
}

export function questionnaireCsv(q: QuestionnaireView): string {
  return toCsv(['Product', 'GTIN', 'Allergen', 'Answer', 'Evidence', 'Rule', 'Source'], [...q.rows.map((r) => [q.product, q.gtin, r.allergenLabel, r.answer, r.evidence, r.ruleId ?? '', r.source?.label ?? '']), [q.product, q.gtin, 'Note', '', q.note, '', '']]);
}

export function statementCsv(v: Pick<StatementView, 'rows'>): string {
  return toCsv(['Ingredient', 'Item code', 'Supplier', 'Statement', 'Statement date', 'Review by', 'Days left', 'Status', 'Products using it', 'Last request'], v.rows.map((r) => [r.ingredient, r.itemCode, r.supplier, r.statement, r.statementDate ?? '', r.reviewBy ?? '', r.daysLeft ?? '', r.status, r.usedIn, r.request?.key ?? '']));
}

// ---------- audit evidence ----------

export const AUDIT_NOTE = 'A record of each change and decision for your auditor. It covers allergen declarations only, not the rest of the label.';

const ANSWER_TEXT: Record<string, string> = { change_label: 'Change the label', reject: 'Reject the ingredient', not_affected: 'Not affected', override: 'Override by a Jira admin' };
export const answerText = (choice: string) => ANSWER_TEXT[choice] ?? choice;

const AUDIT_KIND: Record<string, string> = {
  refused_fix: 'Proposed label refused',
  fix_field: 'Read field corrected',
  confirm_extraction: 'Read fields confirmed',
  settings: 'Settings changed',
  synonym_add: 'Custom synonym added',
  synonym_remove: 'Custom synonym removed',
  pal_register: 'Precautionary line reason recorded',
  label_fix_opened: 'Label update opened from the label check',
  label_fix_done: 'Label update from the label check done',
  label_fix_outdated: 'Label update outgrown by the recipe',
  add_note_text: 'Text added to a supplier change',
  checked_by_hand: 'Supplier change checked by hand',
  gate_restored: 'Print gate put back',
  statement_dates: 'Statement dates changed',
  reconfirm_requested: 'Supplier asked to reconfirm',
  reconfirm_reply: 'Supplier reply checked',
  reconfirmed: 'Statement reconfirmed',
  import: 'Master data imported',
  remove_item: 'Master data removed',
  job_deleted: 'Held print job deleted in Jira',
  job_linked: 'Print job linked to a product',
  goods_in: 'Delivered bag checked',
  line_plan: 'Line plan recorded',
  drill_started: 'Hold drill started',
  drill_answered: 'Hold drill answered',
  drill_missed: 'Hold drill closed without an answer',
};
export const auditKindLabel = (kind: string) => AUDIT_KIND[kind] ?? kind.replace(/_/g, ' ');

/** One readable line for an audit row's payload. */
export function auditDetail(kind: string, p: any): string {
  if (!p || typeof p !== 'object') return String(p ?? '');
  const t = (v: unknown) => String(v ?? '').trim();
  switch (kind) {
    case 'refused_fix':
      return `Contains "${t(p.contains)}"${p.precautionary ? `, precautionary "${t(p.precautionary)}"` : ''}: ${t(p.reason)}`;
    case 'fix_field':
      return `${t(p.path)} set to "${t(p.value)}"${p.requestKey ? ` on ${t(p.requestKey)}` : ''}`;
    case 'pal_register':
      return `${t(p.product)}: reason "${t(p.reason) || '(none)'}"${p.source ? `, source ${t(p.source)}` : ''}${p.claims ? `, claims ${t(p.claims)}` : ''}`;
    case 'label_fix_opened':
      return `${t(p.issueKey)} for ${t(p.product)}: ${t(p.proposed)}${Array.isArray(p.findings) && p.findings.length ? ` (${p.findings.join('; ')})` : ''}`;
    case 'label_fix_done':
      return `${t(p.issueKey)}: new Contains line ${t(p.containsLine)}`;
    case 'statement_dates':
      return `${t(p.ingredient || p.ingredientId)}: statement ${t(p.statementDate) || '-'}, review by ${t(p.reviewBy) || '-'}`;
    case 'reconfirm_requested':
      return `${t(p.requestKey)}: ${t(p.supplier)} asked to reconfirm ${t(p.ingredient)}`;
    case 'reconfirm_reply':
      return `${t(p.requestKey)}: reply checked${p.changeKey ? ` as ${t(p.changeKey)}` : ''}`;
    case 'reconfirmed':
      return `${t(p.ingredient || p.ingredientId)}: reconfirmed, review by ${t(p.reviewBy)}`;
    case 'import':
      return `${t(p.kind)}: ${t(p.rows)} rows (${t(p.creates)} new, ${t(p.updates)} updated)`;
    case 'remove_item':
      return `${t(p.kind)} ${t(p.name)} (${t(p.code)})`;
    case 'job_deleted':
      return `${t(p.issueKey)} for ${t(p.product)}: ${t(p.questions)} open question${Number(p.questions) === 1 ? '' : 's'} closed with it`;
    case 'drill_started':
      return `${t(p.issueKey)} (practice): ${t(p.ingredient)} and ${t(p.allergen)}. Asked ${t(p.owner)} about ${t(p.product)}`;
    case 'drill_answered':
      return `${t(p.issueKey)} (practice): answered in ${t(p.minutes)} minutes, ${t(p.found)} of ${t(p.expected)} labels found${Number(p.extra) ? `, ${t(p.extra)} ticked in error` : ''}${p.stopped === false ? ', label not stopped' : ''}`;
    case 'drill_missed':
      return `${t(p.issueKey)} (practice): no answer from ${t(p.owner)} after ${t(p.minutes)} minutes`;
    case 'line_plan':
      return `${t(p.line)}, ${t(p.cleans)} full clean${Number(p.cleans) === 1 ? '' : 's'}: ${(Array.isArray(p.steps) ? p.steps : []).map((s: any) => `${Array.isArray(s?.cleanFirst) ? `[clean: ${s.cleanFirst.join(', ')}] ` : ''}${t(s?.product)}`).join(' > ')}`;
    case 'goods_in':
      return `${t(p.ingredient)}${p.lot ? `, lot ${t(p.lot)}` : ''}: ${t(p.headline)}${p.requestKey ? ` Opened ${t(p.requestKey)}.` : ''}`;
    case 'job_linked':
      return `${t(p.issueKey)} prints ${t(p.product)}`;
    case 'label_fix_outdated':
      return `${t(p.issueKey)} for ${t(p.product)}: ${t(p.reason)}`;
    case 'add_note_text':
      return `${t(p.requestKey)}: "${t(p.text).slice(0, 200)}"`;
    case 'checked_by_hand':
      return `${t(p.requestKey)}: ${t(p.reason)}${Array.isArray(p.gaps) && p.gaps.length ? ` (could not be checked: ${p.gaps.join(' ')})` : ''}`;
    case 'gate_restored':
      return `${t(p.issueKey)}: the hold property said ${p.was ?? 'nothing'} open, the record has ${t(p.now)}`;
    case 'synonym_add':
      return `"${t(p.term)}" means ${t(p.allergen)}`;
    default: {
      const s = JSON.stringify(p);
      return s.length > 300 ? `${s.slice(0, 300)}...` : s;
    }
  }
}

/** One CSV row per decision: each hold answer, each pass, then each other recorded decision. */
export function auditCsv(v: AuditView): string {
  const rows: unknown[][] = [];
  for (const c of v.changes) {
    const fields = c.fields.map((f) => `${f.label}: ${f.value} [quote: "${f.quote}"]`).join('; ');
    const rules = c.rules.map((r) => `${r.allergen}: "${r.words}" ${r.ruleId} (${r.source})`).join('; ');
    const base = ['Supplier change', c.requestKey, c.receivedAt, c.supplier, c.summary, c.status, fields, rules];
    if (!c.holds.length) rows.push([...base, '', '', '', '', '', '', '', '', c.passReason ?? '', '', '', '']);
    for (const h of c.holds) {
      const as = h.answers.length ? h.answers : [null];
      for (const a of as) rows.push([...base, h.issueKey, h.product, h.allergen, h.owner, h.openedAt, a?.by ?? '', a?.at ?? '', a ? answerText(a.choice) : h.state === 'closed' ? 'Closed: the print job was deleted' : `Open (${h.state})`, a?.reason ?? '', a?.containsLine ?? '', h.labelUpdate ?? '', h.releasedAt ?? '']);
    }
  }
  for (const o of v.other) rows.push(['Decision', '', o.at, '', auditKindLabel(o.kind), '', '', '', '', '', '', '', '', o.by, o.at, '', o.detail, '', '', '']);
  return toCsv(['Record', 'Request', 'Received / at', 'Supplier', 'Change', 'Status', 'Fields read (with quotes)', 'Rule hits (words, rule, source)', 'Print job', 'Product', 'Allergen', 'Owner', 'Hold opened', 'Answered by', 'Answered at', 'Answer', 'Reason', 'New Contains line', 'Label update', 'Released at'], [...rows, ['Note', '', v.generatedAt, '', v.note, '', '', '', '', '', '', '', '', '', '', '', `Range ${v.from} to ${v.to}`, '', '', '']]);
}

// ---------- proof check ----------

const squash = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim();
const tokens = (s: string) => squash(s).split(/[^A-Z0-9%]+/).filter(Boolean);

/** The ingredient list, Contains line and precautionary line as printed on a proof (plain text from a PDF or pasted). */
export function readProof(text: string): { ingredients: string | null; contains: string | null; pal: string | null } {
  const t = squash(text);
  const stop = '(?=\\b(?:(?<!MAY )CONTAINS?\\b\\s*:|MAY CONTAIN|MADE (?:ON|IN)\\b|PRODUCED (?:ON|IN)\\b|PACKED (?:ON|IN)\\b|NET (?:WT|WEIGHT)|NUTRITION|BEST (?:BEFORE|BY)|STORE\\b|DISTRIBUTED)|$)';
  const ing = t.match(new RegExp(`\\bINGREDIENTS?\\s*:\\s*(.+?)${stop}`));
  const rest = ing ? t.replace(ing[0], ' ') : t;
  const con = rest.match(/(?<!MAY )\bCONTAINS(?:\s*:\s*|\s+(?!\d|LESS\b|ONE OR MORE\b))([^.]*[A-Z][^.]*)\.?/);
  const pal = rest.match(/\b((?:MAY CONTAIN|MADE (?:ON|IN)|PRODUCED (?:ON|IN)|PACKED (?:ON|IN))\b[^.]*)\.?/);
  return {
    ingredients: ing ? `INGREDIENTS: ${ing[1]!.trim().replace(/\.$/, '')}.` : null,
    contains: con ? `CONTAINS: ${con[1]!.trim()}.` : null,
    pal: pal ? `${pal[1]!.trim()}.` : null,
  };
}

/** Words in `a` and not in `b` (and the reverse), in order, grouped into phrases, from a longest common subsequence. */
export function wordDiff(a: string, b: string): { missing: string[]; extra: string[] } {
  const x = tokens(a);
  const y = tokens(b);
  const n = x.length;
  const m = y.length;
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i]![j] = x[i] === y[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  const missing: string[] = [];
  const extra: string[] = [];
  let i = 0;
  let j = 0;
  let mi: string[] = [];
  let ej: string[] = [];
  const flush = () => {
    if (mi.length) missing.push(mi.join(' '));
    if (ej.length) extra.push(ej.join(' '));
    mi = [];
    ej = [];
  };
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) {
      flush();
      i++;
      j++;
    } else if (j < m && (i >= n || L[i]![j + 1]! >= L[i + 1]![j]!)) ej.push(y[j++]!);
    else mi.push(x[i++]!);
  }
  flush();
  return { missing, extra };
}

/** A printer's proof against the approved (current) label and today's recipe. Allergen findings come from checkLabel. */
export function proofCheck(data: SiteData, productId: string, proofText: string): ProofView | null {
  const p = data.products.find((x) => x.id === productId);
  if (!p) return null;
  const label = data.labels.find((l) => l.productId === p.id);
  const reg = data.pal.find((x) => x.productId === p.id);
  const opts = analyzeOptions(data);
  const market = data.market;
  const r = recipeOf(data, p);
  const found = readProof(proofText);
  const checks: ProofCheckItem[] = [];
  const approvedIng = label?.ingredientsText ?? '';
  if (!found.ingredients) checks.push({ id: 'ingredients', title: 'Ingredient list', status: 'red', approved: approvedIng, found: null, detail: 'No ingredient list found on the proof (looked for "Ingredients:").' });
  else {
    const d = wordDiff(approvedIng, found.ingredients);
    const same = !d.missing.length && !d.extra.length;
    checks.push({ id: 'ingredients', title: 'Ingredient list', status: same ? 'green' : 'amber', approved: approvedIng, found: found.ingredients, detail: same ? 'Same words as the approved label.' : 'The words differ from the approved label.', missing: d.missing, extra: d.extra });
  }
  const approvedCon = label?.containsLine ?? '';
  const a = parseContainsLine(approvedCon, market);
  const f = parseContainsLine(found.contains ?? '', market);
  const lost = a.filter((x) => !f.includes(x)).map((x) => allergenName(x, market));
  const added = f.filter((x) => !a.includes(x)).map((x) => allergenName(x, market));
  if (!found.contains && !approvedCon) checks.push({ id: 'contains', title: 'Contains line', status: 'green', approved: '', found: null, detail: 'Neither the approved label nor the proof has a Contains line.' });
  else if (!found.contains) checks.push({ id: 'contains', title: 'Contains line', status: 'red', approved: approvedCon, found: null, detail: 'The approved label has a Contains line; the proof does not.' });
  else if (lost.length || added.length) checks.push({ id: 'contains', title: 'Contains line', status: 'red', approved: approvedCon, found: found.contains, detail: [lost.length ? `Missing from the proof: ${lost.join(', ')}.` : '', added.length ? `On the proof but not the approved label: ${added.join(', ')}.` : ''].filter(Boolean).join(' ') });
  else checks.push({ id: 'contains', title: 'Contains line', status: 'green', approved: approvedCon, found: found.contains, detail: squash(approvedCon).replace(/\.$/, '') === squash(found.contains).replace(/\.$/, '') ? 'Same as the approved label.' : 'Same allergens as the approved label, worded differently.' });
  const approvedPal = label?.palLine ?? '';
  const samePal = squash(approvedPal).replace(/\.$/, '') === squash(found.pal ?? '').replace(/\.$/, '');
  checks.push({ id: 'precautionary', title: 'Precautionary line', status: samePal ? 'green' : 'amber', approved: approvedPal, found: found.pal, detail: samePal ? (approvedPal ? 'Same as the approved label.' : 'None on either.') : !found.pal ? 'The approved label has a precautionary line; the proof does not.' : !approvedPal ? 'The proof has a precautionary line the approved label does not.' : 'Worded differently from the approved label.' });
  const res = checkLabel({ recipe: r.text, containsLine: found.contains ?? '', printedIngredients: found.ingredients, precautionary: found.pal ?? '', claims: reg?.claims ?? '', palReason: reg?.reason ?? '', checkPalReason: false }, opts);
  const findings = res.findings.filter((x) => x.severity !== 'info').map((x) => findingView(x, market, r.parts, r.text));
  const worst = [...checks.map((c) => c.status), res.status].reduce<CheckStatus>((w, s) => (RANK[s] < RANK[w] ? s : w), 'green');
  return {
    productId: p.id,
    product: p.name,
    labelVersion: label?.version ?? 0,
    status: worst,
    checks,
    findings,
    proofChars: proofText.length,
    note: 'Compares the ingredient list, Contains line and precautionary line on the proof with the approved label, and the proof with today\'s recipe. It does not check the rest of the artwork or the rest of labelling law.',
  };
}
