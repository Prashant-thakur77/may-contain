// CSV import of a food maker's own master data: ingredients (with supplier statements), products, recipes
// and current labels. Everything is validated row by row before anything is written; the writes go to the
// same Forge SQL tables the demo builder fills. Pure: parsing and validation only.
import { parseContainsLine, splitLabel } from '@may-contain/rules';
import type { ImportKind, ImportPreview, ImportRowError, SiteData } from './registerTypes';

export interface TemplateColumn {
  name: string;
  required: boolean;
  help: string;
}

export interface ImportTemplate {
  kind: ImportKind;
  title: string;
  purpose: string;
  columns: TemplateColumn[];
  sample: string;
}

export const IMPORT_ORDER: ImportKind[] = ['ingredients', 'products', 'recipes', 'labels', 'printjobs'];

export const TEMPLATES: Record<ImportKind, ImportTemplate> = {
  ingredients: {
    kind: 'ingredients',
    title: 'Ingredients and supplier statements',
    purpose: 'One row per supplier item. The rules read "ingredient_statement" exactly as it is printed in your ingredient list, sub-ingredients in brackets.',
    columns: [
      { name: 'item_code', required: true, help: "The supplier's item code, e.g. CAL-441. A code already in May Contain is updated." },
      { name: 'name', required: true, help: 'Your name for the item, e.g. Roasted soy nuts.' },
      { name: 'supplier', required: true, help: 'Supplier name. A new name adds a supplier.' },
      { name: 'ingredient_statement', required: true, help: 'As printed: ROASTED SOY NUTS (SOYBEANS, SALT).' },
      { name: 'supplier_statement', required: false, help: "The supplier's own breakdown from the spec sheet." },
      { name: 'statement_date', required: false, help: 'Date of the supplier statement, YYYY-MM-DD.' },
      { name: 'review_by', required: false, help: 'When to ask the supplier again, YYYY-MM-DD.' },
    ],
    sample:
      'item_code,name,supplier,ingredient_statement,supplier_statement,statement_date,review_by\r\n' +
      'NOR-100,Oat flour,Northfield Grain,OAT FLOUR,OAT FLOUR,2026-06-01,2027-06-01\r\n' +
      'NOR-210,Seed mix,Northfield Grain,"SEED MIX (SUNFLOWER SEEDS, PUMPKIN SEEDS, SESAME SEEDS)","SUNFLOWER SEEDS, PUMPKIN SEEDS, SESAME SEEDS",2026-03-10,2027-03-10\r\n' +
      'DRY-300,Skim milk powder,Dale Dairy,SKIM MILK POWDER,SKIMMED MILK POWDER,2025-11-20,2026-11-20\r\n',
  },
  products: {
    kind: 'products',
    title: 'Products',
    purpose: 'One row per finished product. A GTIN already in May Contain is updated.',
    columns: [
      { name: 'gtin', required: true, help: 'Barcode number, 8 to 14 digits.' },
      { name: 'name', required: true, help: 'Product name.' },
      { name: 'line', required: true, help: 'Product line, e.g. Bars. Filters and backup owners use it.' },
    ],
    sample: 'gtin,name,line\r\n2004011009991,Seeded Oat Bars,Bars\r\n',
  },
  recipes: {
    kind: 'recipes',
    title: 'Recipes',
    purpose: "One row per recipe line, in label order. A product's lines replace its current recipe. Products and items must already be in May Contain (import them first).",
    columns: [
      { name: 'gtin', required: true, help: 'The product.' },
      { name: 'position', required: true, help: '1, 2, 3… in the order the label lists them.' },
      { name: 'item_code', required: true, help: 'The supplier item at this position.' },
    ],
    sample: 'gtin,position,item_code\r\n2004011009991,1,NOR-100\r\n2004011009991,2,NOR-210\r\n2004011009991,3,DRY-300\r\n',
  },
  labels: {
    kind: 'labels',
    title: 'Current labels',
    purpose: 'One row per product: the label version on the shelf now. It becomes the current version; an older current version is retired.',
    columns: [
      { name: 'gtin', required: true, help: 'The product.' },
      { name: 'version', required: true, help: 'Label version number.' },
      { name: 'printed_ingredients', required: true, help: 'The printed ingredient list.' },
      { name: 'contains_line', required: false, help: 'The printed Contains statement, e.g. CONTAINS: MILK, SESAME.' },
      { name: 'precautionary_line', required: false, help: 'The printed "may contain" statement, if any.' },
      { name: 'pal_reason', required: false, help: 'Why the precautionary line is there (shared line, cross-contact source).' },
      { name: 'pal_source', required: false, help: 'Where the cross-contact comes from, e.g. Line 2 (Maple Pecan Bars).' },
      { name: 'claims', required: false, help: 'Printed claims, e.g. Gluten-free.' },
    ],
    sample:
      'gtin,version,printed_ingredients,contains_line,precautionary_line,pal_reason,pal_source,claims\r\n' +
      '2004011009991,1,"INGREDIENTS: OAT FLOUR, SEED MIX (SUNFLOWER SEEDS, PUMPKIN SEEDS, SESAME SEEDS), SKIM MILK POWDER.","CONTAINS: MILK.",,,,\r\n',
  },
  printjobs: {
    kind: 'printjobs',
    title: 'Print jobs',
    purpose: `One row per upcoming print run. Only print jobs can be held, so a product with none is checked but never held. Each row creates a Print job in the Label print project for the product's current label, or links one that is already there. At most 25 rows per file, because each row is a Jira work item.`,
    columns: [
      { name: 'gtin', required: true, help: 'The product. Its current label must be imported first.' },
      { name: 'issue_key', required: false, help: 'A Print job already in the Label print project to link instead of creating one, e.g. LP-12.' },
      { name: 'summary', required: false, help: 'Title for a new print job. Default: Print run: <product> (label v<version>).' },
    ],
    sample: 'gtin,issue_key,summary\r\n2004011009991,,Seeded Oat Bars: March run\r\n',
  },
};

export const MAX_PRINT_JOB_ROWS = 25;

/** True for an id the import wrote: imported rows carry "-imp-" in their ids; demo and film rows never do. */
export const isImportedId = (id: string | null | undefined): boolean => !!id && id.includes('-imp-');

/**
 * Print jobs that Remove demo would delete with the projects but that the demo did not create: imported jobs
 * (for an imported product or label) and jobs whose issue is not one the demo recorded.
 */
export function importedPrintJobs(jobs: { issue_key: string; product_id: string | null; label_version_id: string | null }[], demoIssues: readonly string[]): string[] {
  const demo = new Set(demoIssues);
  return jobs.filter((j) => isImportedId(j.product_id) || isImportedId(j.label_version_id) || !demo.has(j.issue_key)).map((j) => j.issue_key);
}

/**
 * Remove demo deletes the two projects and every print job in them. On a demo site that also holds imported
 * data it is refused, with the way that keeps the data; null when nothing imported is there.
 */
export function removeDemoRefusal(found: { rows: number; printJobs: number }): string | null {
  if (!found.rows && !found.printJobs) return null;
  const what = [found.rows ? `${found.rows} imported row${found.rows === 1 ? '' : 's'}` : '', found.printJobs ? `${found.printJobs} print job${found.printJobs === 1 ? '' : 's'} the demo did not create` : ''].filter(Boolean).join(' and ');
  return `This site has ${what}. Remove demo deletes both projects and every print job in them, so it is refused. Use "Keep the projects, remove the demo data" instead: it removes only the demo and keeps what you imported.`;
}

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
      continue;
    }
    if (c === '"' && cell === '') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s: string) => DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
export const MAX_IMPORT_ROWS = 2000;

export type ImportOp =
  | { kind: 'supplier'; id: string; name: string; code: string }
  | { kind: 'ingredient'; id: string; supplierId: string; name: string; itemCode: string; labelText: string; statement: string; statementDate: string | null; reviewBy: string | null; create: boolean }
  | { kind: 'product'; id: string; name: string; gtin: string; line: string; recipeId: string; create: boolean }
  | { kind: 'recipe'; productId: string; recipeId: string; productName: string; ingredientIds: string[] }
  | { kind: 'label'; id: string; productId: string; version: number; ingredientsText: string; containsLine: string; palLine: string; palReason: string; palSource: string; claims: string; retire: string | null; create: boolean }
  | { kind: 'printjob'; row: number; productId: string; productName: string; gtin: string; labelId: string; labelVersion: number; issueKey: string | null; summary: string };

export interface Validated {
  preview: ImportPreview;
  ops: ImportOp[];
}

/** Existing master data the import checks references against (ids by code and GTIN, current labels). */
export interface ImportContext {
  suppliers: { id: string; name: string }[];
  ingredients: { id: string; itemCode: string }[];
  products: { id: string; gtin: string; name: string; recipeId: string }[];
  labels: { id: string; productId: string; version: number }[];
  /** Print jobs on file. */
  printJobs?: { issueKey: string; productId: string }[];
  /** The Label print project's key; null when May Contain has not set it up yet. Undefined: not checked. */
  labelPrintKey?: string | null;
}

export function contextFrom(d: SiteData, recipeIds: Record<string, string> = {}): ImportContext {
  return {
    suppliers: d.suppliers.map((s) => ({ id: s.id, name: s.name })),
    ingredients: d.ingredients.map((i) => ({ id: i.id, itemCode: i.itemCode })),
    products: d.products.map((p) => ({ id: p.id, gtin: p.gtin, name: p.name, recipeId: recipeIds[p.id] ?? `rcp-${p.id.replace(/^prd-/, '')}` })),
    labels: d.labels.map((l) => ({ id: l.id, productId: l.productId, version: l.version })),
  };
}

export function validateImport(kind: ImportKind, text: string, ctx: ImportContext): Validated {
  const t = TEMPLATES[kind];
  const errors: ImportRowError[] = [];
  const warnings: string[] = [];
  const ops: ImportOp[] = [];
  const table = parseCsv(text);
  const header = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const body = table.slice(1);
  const preview = (valid: number, creates: number, updates: number): ImportPreview => ({
    kind,
    columns: header,
    rows: body.length,
    valid,
    errors,
    warnings,
    creates,
    updates,
    sample: body.slice(0, 5).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? '']))),
  });
  if (!table.length) {
    errors.push({ row: 0, message: 'The file is empty. Download the sample to see the columns.' });
    return { preview: preview(0, 0, 0), ops };
  }
  for (const c of t.columns.filter((c) => c.required)) if (!header.includes(c.name)) errors.push({ row: 0, column: c.name, message: `Missing column "${c.name}".` });
  const unknown = header.filter((h) => h && !t.columns.some((c) => c.name === h));
  if (unknown.length) warnings.push(`Columns not in the template are ignored: ${unknown.join(', ')}.`);
  const maxRows = kind === 'printjobs' ? MAX_PRINT_JOB_ROWS : MAX_IMPORT_ROWS;
  if (body.length > maxRows) errors.push({ row: 0, message: `At most ${maxRows} rows per file; this one has ${body.length}. Split it into smaller files.` });
  if (kind === 'printjobs' && ctx.labelPrintKey === null) errors.push({ row: 0, message: 'There is no Label print project yet. On the Start page, click "Set up with my own data" (or build the demo) first.' });
  if (errors.length) return { preview: preview(0, 0, 0), ops };
  if (!body.length) {
    errors.push({ row: 0, message: 'There are no data rows under the header.' });
    return { preview: preview(0, 0, 0), ops };
  }

  const get = (r: string[], name: string) => (r[header.indexOf(name)] ?? '').trim();
  const rowErrors = (n: number, list: [string, string][]) => {
    for (const [column, message] of list) errors.push({ row: n, column, message });
    return list.length === 0;
  };
  const required = (r: string[]) => t.columns.filter((c) => c.required && !get(r, c.name)).map((c) => [c.name, `"${c.name}" is required.`] as [string, string]);
  const codes = new Map(ctx.ingredients.map((i) => [i.itemCode.toUpperCase(), i.id]));
  const gtins = new Map(ctx.products.map((p) => [p.gtin, p]));
  let creates = 0;
  let updates = 0;
  let valid = 0;

  if (kind === 'ingredients') {
    const seen = new Set<string>();
    const sup = new Map(ctx.suppliers.map((s) => [s.name.toLowerCase(), s.id]));
    body.forEach((r, i) => {
      const n = i + 1;
      const e = required(r);
      const code = get(r, 'item_code').toUpperCase();
      if (code && seen.has(code)) e.push(['item_code', `${code} appears twice in this file.`]);
      if (code.length > 64) e.push(['item_code', 'At most 64 characters.']);
      for (const d of ['statement_date', 'review_by']) if (get(r, d) && !validDate(get(r, d))) e.push([d, `"${get(r, d)}" is not a date in the form YYYY-MM-DD.`]);
      if (get(r, 'ingredient_statement').length > 4000) e.push(['ingredient_statement', 'At most 4,000 characters.']);
      if (get(r, 'statement_date') && get(r, 'review_by') && validDate(get(r, 'statement_date')) && validDate(get(r, 'review_by')) && get(r, 'review_by') < get(r, 'statement_date')) e.push(['review_by', 'The review date is before the statement date.']);
      seen.add(code);
      if (!rowErrors(n, e)) return;
      valid++;
      const sname = get(r, 'supplier');
      let supplierId = sup.get(sname.toLowerCase());
      if (!supplierId) {
        supplierId = `sup-imp-${slug(sname)}`;
        sup.set(sname.toLowerCase(), supplierId);
        ops.push({ kind: 'supplier', id: supplierId, name: sname, code: slug(sname).slice(0, 8).toUpperCase() });
      }
      const existing = codes.get(code);
      if (existing) updates++;
      else creates++;
      ops.push({ kind: 'ingredient', id: existing ?? `ing-imp-${slug(code)}`, supplierId, name: get(r, 'name'), itemCode: code, labelText: get(r, 'ingredient_statement').toUpperCase(), statement: get(r, 'supplier_statement') || get(r, 'ingredient_statement'), statementDate: get(r, 'statement_date') || null, reviewBy: get(r, 'review_by') || null, create: !existing });
    });
  } else if (kind === 'products') {
    const seen = new Set<string>();
    body.forEach((r, i) => {
      const n = i + 1;
      const e = required(r);
      const gtin = get(r, 'gtin');
      if (gtin && !/^\d{8,14}$/.test(gtin)) e.push(['gtin', `"${gtin}" is not 8 to 14 digits.`]);
      if (gtin && seen.has(gtin)) e.push(['gtin', `${gtin} appears twice in this file.`]);
      seen.add(gtin);
      if (!rowErrors(n, e)) return;
      valid++;
      const ex = gtins.get(gtin);
      if (ex) updates++;
      else creates++;
      ops.push({ kind: 'product', id: ex?.id ?? `prd-imp-${gtin}`, name: get(r, 'name'), gtin, line: get(r, 'line'), recipeId: ex?.recipeId ?? `rcp-imp-${gtin}`, create: !ex });
    });
  } else if (kind === 'recipes') {
    const lines = new Map<string, { pos: number; id: string; n: number }[]>();
    body.forEach((r, i) => {
      const n = i + 1;
      const e = required(r);
      const gtin = get(r, 'gtin');
      const pos = Number(get(r, 'position'));
      const code = get(r, 'item_code').toUpperCase();
      if (gtin && !gtins.has(gtin)) e.push(['gtin', `No product with GTIN ${gtin}. Import products first.`]);
      if (get(r, 'position') && (!Number.isInteger(pos) || pos < 1)) e.push(['position', 'Use a whole number from 1.']);
      if (code && !codes.has(code)) e.push(['item_code', `No ingredient with item code ${code}. Import ingredients first.`]);
      const list = lines.get(gtin) ?? [];
      if (code && codes.has(code) && list.some((x) => x.id === codes.get(code))) e.push(['item_code', `${code} is on the recipe of ${gtin} twice. Put it on one row.`]);
      if (Number.isInteger(pos) && list.some((x) => x.pos === pos)) e.push(['position', `Position ${pos} is used twice for ${gtin}.`]);
      if (!rowErrors(n, e)) return;
      valid++;
      list.push({ pos, id: codes.get(code)!, n });
      lines.set(gtin, list);
    });
    for (const [gtin, list] of lines) {
      const p = gtins.get(gtin)!;
      updates++;
      ops.push({ kind: 'recipe', productId: p.id, recipeId: p.recipeId, productName: p.name, ingredientIds: list.sort((a, b) => a.pos - b.pos).map((x) => x.id) });
    }
  } else if (kind === 'printjobs') {
    const seenKeys = new Set<string>();
    const linked = new Map((ctx.printJobs ?? []).map((j) => [j.issueKey.toUpperCase(), j.productId]));
    body.forEach((r, i) => {
      const n = i + 1;
      const e = required(r);
      const gtin = get(r, 'gtin');
      const key = get(r, 'issue_key').toUpperCase();
      const p = gtins.get(gtin);
      if (gtin && !p) e.push(['gtin', `No product with GTIN ${gtin}. Import products first.`]);
      const label = p ? ctx.labels.find((l) => l.productId === p.id) : undefined;
      if (p && !label) e.push(['gtin', `${p.name} has no current label. Import its label first: a print job prints a label.`]);
      if (key && !/^[A-Z][A-Z0-9_]*-\d+$/.test(key)) e.push(['issue_key', `"${get(r, 'issue_key')}" is not a work item key like LP-12.`]);
      else if (key && ctx.labelPrintKey && !key.startsWith(`${ctx.labelPrintKey}-`)) e.push(['issue_key', `${key} is not in the Label print project (${ctx.labelPrintKey}). Only print jobs there can be held.`]);
      if (key && seenKeys.has(key)) e.push(['issue_key', `${key} appears twice in this file.`]);
      if (key) seenKeys.add(key);
      if (get(r, 'summary').length > 250) e.push(['summary', 'At most 250 characters.']);
      if (!rowErrors(n, e)) return;
      valid++;
      if (key && linked.has(key)) updates++;
      else creates++;
      ops.push({ kind: 'printjob', row: n, productId: p!.id, productName: p!.name, gtin, labelId: label!.id, labelVersion: label!.version, issueKey: key || null, summary: get(r, 'summary') });
    });
  } else {
    const seen = new Set<string>();
    let wholePanels = 0;
    body.forEach((r, i) => {
      const n = i + 1;
      const e = required(r);
      const gtin = get(r, 'gtin');
      const version = Number(get(r, 'version'));
      const p = gtins.get(gtin);
      if (gtin && !p) e.push(['gtin', `No product with GTIN ${gtin}. Import products first.`]);
      if (get(r, 'version') && (!Number.isInteger(version) || version < 1)) e.push(['version', 'Use a whole number from 1.']);
      if (gtin && seen.has(gtin)) e.push(['gtin', `${gtin} has two current labels in this file; keep one.`]);
      seen.add(gtin);
      // Many exports keep the whole panel in one column: take its Contains line and may-contain sentence from there.
      const printed = get(r, 'printed_ingredients');
      const panel = splitLabel(printed);
      const whole = !!(panel.containsLine || panel.precautionary);
      const containsLine = get(r, 'contains_line') || (panel.containsLine ?? '');
      const palLine = get(r, 'precautionary_line') || (panel.precautionary ?? '');
      if (panel.containsLine && get(r, 'contains_line')) {
        const [a, b] = [panel.containsLine, containsLine].map((l) => parseContainsLine(l).sort().join());
        if (a !== b) e.push(['contains_line', `printed_ingredients also has a Contains line, and it names other allergens: "${panel.containsLine}". Keep the one that is printed.`]);
      }
      for (const [c, v] of [['contains_line', containsLine], ['precautionary_line', palLine], ['claims', get(r, 'claims')]] as const) if (v.length > 500) e.push([c, 'At most 500 characters.']);
      const onFile = p ? ctx.labels.find((l) => l.productId === p.id) : undefined;
      if (onFile && Number.isInteger(version) && version < onFile.version) e.push(['version', `Version ${version} is older than the current label (v${onFile.version}).`]);
      if (!rowErrors(n, e)) return;
      valid++;
      const current = ctx.labels.find((l) => l.productId === p!.id);
      const id = `lbl-${p!.id.replace(/^prd-/, '')}-v${version}`;
      if (current && current.id === id) updates++;
      else creates++;
      if (whole) wholePanels++;
      ops.push({ kind: 'label', id, productId: p!.id, version, ingredientsText: whole ? panel.ingredients : printed, containsLine, palLine, palReason: get(r, 'pal_reason'), palSource: get(r, 'pal_source'), claims: get(r, 'claims'), retire: current && current.id !== id ? current.id : null, create: !(current && current.id === id) });
    });
    if (wholePanels) warnings.push(`${wholePanels} label${wholePanels === 1 ? ' has' : 's have'} the Contains line or a "may contain" sentence inside printed_ingredients. Each part is read from there.`);
  }
  if (kind === 'ingredients' && updates) warnings.push(`${updates} ingredient${updates === 1 ? ' is' : 's are'} already on file and will be overwritten. An import does not hold print jobs: send a supplier's change through the Supplier changes project so it is checked.`);
  if (kind === 'labels' && ops.some((o) => o.kind === 'label' && o.retire)) warnings.push('Each new label version becomes current and the one before it is retired.');
  return { preview: preview(valid, creates, updates), ops };
}
