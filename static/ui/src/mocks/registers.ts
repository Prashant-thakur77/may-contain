// Mock resolvers for the coordinator's registers. They run the same pure functions as the Forge
// resolvers (src/shared/registers.ts) on the Hartwell data the mock world holds.
import { analyze } from '@may-contain/rules';
import { PRODUCTS } from '@shared/catalog';
import { demoSiteData } from '@shared/demoSiteData';
import { AUDIT_NOTE, proofCheck, addDays, allergenMatrix, keepPal, labelCheck, palRegister, printedStyle, questionnaire, recipeOf, statementRegister, whatIf } from '@shared/registers';
import { inventory, removable } from '@shared/inventory';
import { IMPORT_ORDER, TEMPLATES, contextFrom, validateImport, type ImportOp } from '@shared/importCsv';
import type { AuditChangeRow, AuditOtherRow, AuditView, ImportKind, SiteData, SiteIngredient, SiteLabel, SitePal, SiteProduct, SiteStatement, SiteSupplier } from '@shared/registerTypes';
import type { AnswerRow, ChangePanel, HoldDetail } from '@shared/types';
import { params } from '../env';
import { allergenChoices, drillScenario, drillStats, markDrill, minutesBetween, suggestDrill, type DrillChoice, type DrillOption, type DrillRow } from '@shared/drill';
import { linePlan, runPlan } from '@shared/linePlan';
import { bagClaim, checkBag, codesIn } from '@shared/goodsIn';
import { analyzeOptions } from '@shared/registers';
import { SAMPLE_RECALLS } from './recalls';
import { SOURCE, WINDOW_DAYS, checkPasted, matchRecalls, recallAllergens, recallNote, recentAllergenRecalls } from '@shared/recallWatch';

export interface MockWorld {
  ready(): boolean;
  you(): { accountId: string; displayName: string };
  jobs(): { key: string; productId: string; status: string; labelVersion: number; contains: string; ingredients: string }[];
  holds(): HoldDetail[];
  answers(): AnswerRow[];
  changes(): { key: string; createdAt: number; processed: boolean }[];
  changePanel(key: string): ChangePanel;
  sendNote(text: string, supplier?: string): { requestKey: string; changeId: string };
  /** Who a question about this label goes to. */
  owner(productId: string): { accountId: string; displayName: string; reason: string; how: 'label_owner' | 'line_backup' };
  /** The Supplier changes and Label print projects exist (demo or own setup). */
  hasProjects(): boolean;
  fail(code: string, message: string): never;
}

interface RegState {
  v: 1;
  pal: Record<string, SitePal>;
  statements: Record<string, Partial<SiteStatement>>;
  fixes: { productId: string; labelId: string; issueKey: string; state: string; containsLine: string; at: string }[];
  labels: Record<string, SiteLabel>;
  ingredients: Record<string, SiteIngredient>;
  products: Record<string, SiteProduct>;
  suppliers: Record<string, SiteSupplier>;
  printJobs?: { key: string; productId: string; labelId: string; status: string }[];
  audit: AuditOtherRow[];
  bags?: { id: string; ingredientId: string; lot: string; verdict: string; text: string; name: string; at: string; request?: string }[];
  drills?: (DrillRow & { expected: DrillOption[] })[];
  seq: number;
}

const KEY = 'mc-mock-registers';
let reg: RegState | null = null;

function fresh(): RegState {
  return { v: 1, pal: {}, statements: {}, fixes: [], labels: {}, ingredients: {}, products: {}, suppliers: {}, audit: [], seq: 0 };
}

function R(): RegState {
  if (!reg) {
    try {
      const raw = window.sessionStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as RegState) : null;
      reg = parsed?.v === 1 ? parsed : fresh();
    } catch {
      reg = fresh();
    }
  }
  return reg;
}

function save() {
  try {
    if (reg) window.sessionStorage.setItem(KEY, JSON.stringify(reg));
  } catch {
    /* private mode */
  }
}

export function resetRegisters() {
  reg = fresh();
  save();
}

const today = () => new Date().toISOString().slice(0, 10);
const canEdit = () => params().get('admin') !== '0';
const SITE = 'https://hartwell-demo.atlassian.net';

function siteData(w: MockWorld): SiteData {
  const r = R();
  if (!w.ready()) {
    const statements = Object.entries(r.statements).map(([id, st]) => ({ ingredientId: id, statementDate: null, reviewBy: null, requestKey: null, requestedAt: null, reconfirmedAt: null, ...st }) as SiteStatement);
    return { market: 'US', declareRefinedOils: false, synonyms: [], suppliers: Object.values(r.suppliers), ingredients: Object.values(r.ingredients), products: Object.values(r.products), labels: Object.values(r.labels), pal: Object.values(r.pal), statements, openHolds: [], printJobs: (r.printJobs ?? []).map((j) => ({ productId: j.productId, issueKey: j.key, status: j.status })), labelFixes: [] };
  }
  const d = demoSiteData(today());
  // A finished label update changed the recipe: the job carries the recipe after the change.
  for (const j of w.jobs()) {
    const base = PRODUCTS.find((p) => p.id === j.productId);
    const label = d.labels.find((l) => l.productId === j.productId);
    if (!base || !label) continue;
    label.containsLine = j.contains;
    label.version = j.labelVersion;
    label.ingredientsText = j.ingredients;
    if (j.labelVersion > base.labelVersion) {
      const id = `mock-recipe-${j.productId}`;
      d.ingredients.push({ id, name: 'Recipe after the supplier change', itemCode: 'changed', supplierId: '', supplierName: '', labelText: j.ingredients.replace(/^INGREDIENTS:\s*/i, '').replace(/\.\s*$/, ''), statement: '' });
      d.products.find((p) => p.id === j.productId)!.recipe = [id];
    }
  }
  for (const s of Object.values(r.suppliers)) if (!d.suppliers.some((x) => x.id === s.id)) d.suppliers.push(s);
  for (const i of Object.values(r.ingredients)) d.ingredients = [...d.ingredients.filter((x) => x.id !== i.id), i];
  for (const p of Object.values(r.products)) d.products = [...d.products.filter((x) => x.id !== p.id), p];
  for (const l of Object.values(r.labels)) d.labels = [...d.labels.filter((x) => x.productId !== l.productId), l];
  for (const p of Object.values(r.pal)) d.pal = [...d.pal.filter((x) => x.productId !== p.productId), p];
  d.statements = [...new Set([...d.statements.map((s) => s.ingredientId), ...Object.keys(r.statements)])].map((id) => ({ ...(d.statements.find((s) => s.ingredientId === id) ?? { ingredientId: id, statementDate: null, reviewBy: null, requestKey: null, requestedAt: null, reconfirmedAt: null }), ...r.statements[id] }) as SiteStatement);
  d.openHolds = w.holds().filter((h) => h.state !== 'answered').map((h) => ({ productId: PRODUCTS.find((p) => p.gtin === h.gtin)?.id ?? '', issueKey: h.issueKey, allergen: h.allergen, kind: h.kind, requestKey: h.requestKey }));
  d.printJobs = w.jobs().map((j) => ({ productId: j.productId, issueKey: j.key, status: j.status === 'Scheduled' ? 'Ready' : j.status }));
  d.labelFixes = r.fixes.map((f) => ({ productId: f.productId, labelId: f.labelId, issueKey: f.issueKey, state: f.state, containsLine: f.containsLine }));
  return d;
}

function importContext(w: MockWorld) {
  const d = siteData(w);
  return { ...contextFrom(d), printJobs: d.printJobs.map((j) => ({ issueKey: j.issueKey, productId: j.productId })), labelPrintKey: w.hasProjects() ? 'LP' : null };
}

/** Counts for the getting-started checklist. */
export function mockCounts(w: MockWorld) {
  const d = siteData(w);
  return {
    ingredients: d.ingredients.length,
    products: d.products.length,
    recipes: d.products.filter((p) => p.recipe.length).length,
    labels: d.labels.length,
    printJobs: d.printJobs.filter((j) => ['Draft', 'Ready', 'On hold'].includes(j.status)).length,
  };
}

export function mockLines(w: MockWorld) {
  return [...new Set(siteData(w).products.map((p) => p.line).filter(Boolean))].sort();
}

/** Imported rows and print jobs in the mock world (Remove demo is refused while any exist). */
export function mockImported(): { rows: number; printJobs: number } {
  const r = R();
  const ids = [...Object.keys(r.suppliers), ...Object.keys(r.ingredients), ...Object.keys(r.products), ...Object.values(r.labels).map((l) => l.id)];
  return { rows: ids.filter((id) => id.includes('-imp-')).length, printJobs: (r.printJobs ?? []).length };
}

/** The "own-data" seed: a small bakery's own files, imported through the same validator as the Import page. */
export function seedOwnData() {
  const ctx = () => ({ ...contextFrom(siteData(OWN_WORLD)), printJobs: [], labelPrintKey: 'LP' });
  for (const k of IMPORT_ORDER) {
    const v = validateImport(k, TEMPLATES[k].sample, ctx());
    applyOps(v.ops, OWN_WORLD);
  }
}
const OWN_WORLD = { ready: () => false } as unknown as MockWorld;

function note(kind: string, detail: string, w: MockWorld) {
  R().audit.push({ at: new Date().toISOString(), kind, by: w.you().displayName, detail });
}

function recallView(w: MockWorld) {
  const data = siteData(w);
  return {
    source: SOURCE,
    fetchedAt: new Date().toISOString(),
    windowDays: WINDOW_DAYS,
    recallsChecked: SAMPLE_RECALLS.length,
    allergenRecalls: SAMPLE_RECALLS.filter((r) => recallAllergens(r, data.market).length > 0).length,
    matches: matchRecalls(SAMPLE_RECALLS, data),
    recent: recentAllergenRecalls(SAMPLE_RECALLS, data.market),
    canRequest: canEdit(),
  };
}

const drillProducts = (d: SiteData): DrillOption[] => d.products.filter((p) => p.recipe.length).map((p) => ({ id: p.id, label: p.name })).sort((a, b) => a.label.localeCompare(b.label));

function statementsView(w: MockWorld) {
  return { ...statementRegister(siteData(w), today()), canRequest: canEdit() };
}

function applyOps(ops: ImportOp[], w: MockWorld) {
  const r = R();
  const d = siteData(w);
  for (const op of ops) {
    if (op.kind === 'supplier') r.suppliers[op.id] = { id: op.id, name: op.name, code: op.code, qaEmail: '' };
    else if (op.kind === 'ingredient') {
      const sup = r.suppliers[op.supplierId] ?? d.suppliers.find((s) => s.id === op.supplierId);
      r.ingredients[op.id] = { id: op.id, name: op.name, itemCode: op.itemCode, supplierId: op.supplierId, supplierName: sup?.name ?? '', labelText: op.labelText, statement: op.statement };
      if (op.statementDate || op.reviewBy) r.statements[op.id] = { ingredientId: op.id, statementDate: op.statementDate, reviewBy: op.reviewBy };
    } else if (op.kind === 'product') {
      const existing = r.products[op.id] ?? d.products.find((p) => p.id === op.id);
      r.products[op.id] = { id: op.id, name: op.name, gtin: op.gtin, line: op.line, recipe: existing?.recipe ?? [] };
    } else if (op.kind === 'recipe') {
      const p = r.products[op.productId] ?? d.products.find((x) => x.id === op.productId);
      if (p) r.products[op.productId] = { ...p, recipe: op.ingredientIds };
    } else if (op.kind === 'printjob') {
      const list = (r.printJobs ??= []);
      const key = op.issueKey ?? `LP-${100 + list.length + 1}`;
      r.printJobs = [...list.filter((j) => j.key !== key), { key, productId: op.productId, labelId: op.labelId, status: 'Ready' }];
    } else if (op.kind === 'label') {
      r.labels[op.productId] = { id: op.id, productId: op.productId, version: op.version, ingredientsText: op.ingredientsText, containsLine: op.containsLine, palLine: op.palLine };
      if (op.palReason || op.palSource || op.claims) r.pal[op.productId] = { productId: op.productId, reason: op.palReason, source: op.palSource, claims: op.claims };
    }
  }
}

function audit(w: MockWorld, from: string, to: string): AuditView {
  const lo = Date.parse(`${from}T00:00:00Z`);
  const hi = Date.parse(`${to}T00:00:00Z`) + 86400000;
  const holds = w.holds();
  const answers = w.answers();
  const changes: AuditChangeRow[] = w
    .changes()
    .filter((c) => c.processed && c.createdAt >= lo && c.createdAt < hi)
    .map((c) => {
      const p = w.changePanel(c.key);
      const hs = holds.filter((h) => h.requestKey === c.key);
      return {
        requestKey: c.key,
        requestUrl: `${SITE}/browse/${c.key}`,
        receivedAt: new Date(c.createdAt).toISOString(),
        status: p.status,
        supplier: p.fields.find((f) => f.path === 'supplier')?.value ?? '',
        summary: p.passReason ?? (p.diff.added.length ? `Adds ${p.diff.added.map((a) => a.allergenLabel.toLowerCase()).join(', ')}` : p.diff.unknown.length ? 'Needs a breakdown' : p.status),
        fields: p.fields.map((f) => ({ label: f.label, value: f.value, quote: f.quote })),
        rules: [...p.diff.added.flatMap((a) => a.hits.map((h) => ({ allergen: a.allergenLabel, words: h.matchedText, ruleId: h.ruleId, source: h.citation.label }))), ...p.diff.unknown.map((u) => ({ allergen: 'Unknown', words: u.term, ruleId: 'unknown', source: u.reason }))],
        holds: hs.map((h) => {
          const as = answers.filter((a) => a.holdId === h.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          return {
            issueKey: h.issueKey,
            product: h.product,
            allergen: h.allergenLabel,
            owner: (h.backup ?? h.owner).displayName,
            openedAt: h.openedAt,
            answers: as.map((a) => ({ by: a.account.displayName, at: a.createdAt, choice: a.choice, reason: a.reason, containsLine: a.newContainsLine })),
            labelUpdate: h.labelUpdate?.issueKey,
            releasedAt: h.state === 'answered' ? as[as.length - 1]?.createdAt : undefined,
            state: h.state,
          };
        }),
        passReason: p.passReason,
      };
    });
  const other = R().audit.filter((a) => Date.parse(a.at) >= lo && Date.parse(a.at) < hi);
  return { from, to, generatedAt: new Date().toISOString(), changes, other, note: AUDIT_NOTE };
}

type Handler = (p: Record<string, unknown>) => unknown;

export function registerHandlers(w: MockWorld): Record<string, Handler> {
  const done = <T>(v: T) => {
    save();
    return v;
  };
  return {
    getLabelCheck: () => {
      const v = labelCheck(siteData(w));
      for (const r of v.rows) if (r.labelFix) r.labelFix.url = `${SITE}/browse/${r.labelFix.issueKey}`;
      return { ...v, canFix: canEdit() };
    },
    openLabelFix: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can open a Label update.');
      const row = labelCheck(siteData(w)).rows.find((r) => r.productId === p.productId);
      if (!row) w.fail('not_found', 'That product has no current label to update.');
      if (row!.status === 'green') w.fail('nothing_to_fix', 'The rules found nothing to change on this label.');
      if (row!.labelFix) return { issueKey: row!.labelFix.issueKey, url: `${SITE}/browse/${row!.labelFix.issueKey}`, existing: true };
      const r = R();
      r.seq += 1;
      const issueKey = `LP-${200 + r.seq}`;
      r.fixes.push({ productId: row!.productId, labelId: row!.labelId, issueKey, state: 'open', containsLine: row!.proposedContainsLine, at: new Date().toISOString() });
      note('label_fix_opened', `${issueKey} for ${row!.product}: ${row!.proposedContainsLine}`, w);
      return done({ issueKey, url: `${SITE}/browse/${issueKey}`, existing: false });
    },
    completeLabelFix: (p) => {
      const r = R();
      const fix = r.fixes.find((f) => f.issueKey === p.issueKey && f.state !== 'done');
      if (!fix) w.fail('not_open', 'That Label update is not open.');
      const d = siteData(w);
      const prod = d.products.find((x) => x.id === fix!.productId)!;
      const old = d.labels.find((l) => l.productId === fix!.productId)!;
      const recipe = recipeOf(d, prod).text;
      const allergens = analyze(recipe, { market: d.market }).allergens;
      r.labels[prod.id] = { id: `${old.id.replace(/-v\d+$/, '')}-v${old.version + 1}`, productId: prod.id, version: old.version + 1, ingredientsText: recipe, containsLine: printedStyle(fix!.containsLine), palLine: keepPal(old.palLine, allergens, d.market) };
      fix!.state = 'done';
      note('label_fix_done', `${fix!.issueKey}: ${prod.name} label v${old.version + 1} is current`, w);
      return done({ ok: true });
    },
    getPalRegister: () => palRegister(siteData(w)),
    savePalEntry: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can record a precautionary label reason.');
      const id = String(p.productId);
      const prod = siteData(w).products.find((x) => x.id === id);
      if (!prod) w.fail('not_found', 'That product is not in May Contain.');
      R().pal[id] = { productId: id, reason: String(p.reason ?? '').trim(), source: String(p.source ?? '').trim(), claims: String(p.claims ?? '').trim(), updatedBy: w.you().displayName, updatedAt: new Date().toISOString() };
      note('pal_register', `${prod!.name}: ${String(p.reason ?? '').trim() || '(no reason)'}`, w);
      return done(palRegister(siteData(w)));
    },
    getMatrix: (p) => allergenMatrix(siteData(w), { line: (p.line as string) || undefined, supplier: (p.supplier as string) || undefined }),
    getQuestionnaire: (p) => questionnaire(siteData(w), String(p.productId)) ?? w.fail('not_found', 'That product is not in May Contain.'),
    checkProof: (p) => {
      if (!String(p.text ?? '').trim() && p.pdfBase64) w.fail('pdf_unreadable', 'The preview reads pasted text only; in Jira a PDF with text works too.');
      const text = String(p.text ?? '').trim();
      if (text.length < 10) w.fail('empty', "Add the printer's proof: a PDF with text, or paste its text.");
      return proofCheck(siteData(w), String(p.productId ?? ''), text) ?? w.fail('not_found', 'That product is not in May Contain.');
    },
    getAudit: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can export the audit record.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.from)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.to))) w.fail('bad_date', 'Use dates in the form YYYY-MM-DD.');
      if (String(p.to) < String(p.from)) w.fail('bad_range', 'The end date is before the start date.');
      return audit(w, String(p.from), String(p.to));
    },
    whatIf: (p) => {
      const statement = String(p.statement ?? '').trim();
      if (statement.length < 2) w.fail('empty', "Paste the alternate supplier's ingredient statement first.");
      return whatIf(siteData(w), String(p.ingredientId), statement, (p.printedName as string) || undefined) ?? w.fail('not_found', 'That ingredient is not in May Contain.');
    },
    getDrills: () => {
      const d = siteData(w);
      const rows = (R().drills ?? []).map(({ expected: _e, ...x }) => (x.state === 'open' ? { ...x, minutes: minutesBetween(x.startedAt, new Date().toISOString()) } : x));
      return {
        open: rows.filter((x) => x.state === 'open'),
        history: rows.filter((x) => x.state !== 'open'),
        stats: drillStats(rows),
        targetMinutes: 240,
        products: drillProducts(d),
        ingredients: d.ingredients.filter((i) => d.products.some((p) => p.recipe.includes(i.id))).map((i) => ({ id: i.id, label: `${i.name} (${i.itemCode}, ${i.supplierName})` })).sort((a, b) => a.label.localeCompare(b.label)),
        allergens: allergenChoices(d.market),
        suggestion: suggestDrill(d),
        ready: w.ready() ? d.products.map((p) => ({ productId: p.id, product: p.name, line: p.line, who: w.owner(p.id).displayName, how: w.owner(p.id).how, ownerGone: false })) : [],
      };
    },
    startDrill: (p) => {
      const s = drillScenario(siteData(w), String(p.ingredientId), String(p.allergen));
      if (!s) return w.fail('no_scenario', 'Every label that uses this ingredient has that allergen already, so there is nothing to practise. Pick another allergen.');
      const r = R();
      if (r.drills?.some((x) => x.state === 'open')) w.fail('already_open', 'A drill is running already. Wait for its answer, or close it as missed, before starting another.');
      r.seq += 1;
      const key = `LP-${400 + r.seq}`;
      const o = w.owner(s.productId);
      r.drills = [{ id: `drl-${r.seq}`, issue: { key, url: `${SITE}/browse/${key}` }, ingredient: s.ingredient, supplier: s.supplier, allergenLabel: s.allergenLabel, product: s.product, owner: o.displayName, ownerReason: o.reason, yours: o.accountId === w.you().accountId, state: 'open', startedAt: new Date().toISOString(), startedBy: w.you().displayName, expected: s.affected }, ...(r.drills ?? [])];
      note('drill_started', `${key} (practice): ${s.ingredient} and ${s.allergenLabel}. Asked ${o.displayName} about ${s.product}`, w);
      return done({ issueKey: key, url: `${SITE}/browse/${key}`, owner: o.displayName });
    },
    answerDrill: (p) => {
      const d = R().drills?.find((x) => x.id === p.id && x.state === 'open');
      if (!d) return w.fail('closed', 'That drill is closed.');
      const result = markDrill(d.expected, p.choice as DrillChoice, p.products as string[], drillProducts(siteData(w)));
      const minutes = minutesBetween(d.startedAt, new Date().toISOString());
      Object.assign(d, { state: 'answered', minutes, result });
      note('drill_answered', `${d.issue.key} (practice): answered in ${minutes} minutes, ${result.found.length} of ${d.expected.length} labels found`, w);
      return done({ ...result, minutes });
    },
    missDrill: (p) => {
      const d = R().drills?.find((x) => x.id === p.id && x.state === 'open');
      if (!d) return w.fail('closed', 'That drill is closed.');
      Object.assign(d, { state: 'missed', minutes: minutesBetween(d.startedAt, new Date().toISOString()) });
      note('drill_missed', `${d.issue.key} (practice): no answer from ${d.owner}`, w);
      return done({ ok: true });
    },
    getLinePlan: () => linePlan(siteData(w)),
    saveLinePlan: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can record a line plan.');
      const line = linePlan(siteData(w)).lines.find((l) => l.line === p.line);
      if (!line) return w.fail('not_found', 'That line is not in May Contain.');
      const plan = runPlan((p.order as string[]).map((id) => line.products.find((x) => x.id === id)!));
      note('line_plan', `${line.line}, ${plan.cleans} full cleans: ${plan.steps.map((s) => s.name).join(' > ')}`, w);
      return done({ cleans: plan.cleans });
    },
    getGoodsIn: () => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can see goods-in checks.');
      const d = siteData(w);
      const bags = (R().bags ?? []).filter((b) => d.ingredients.some((i) => i.id === b.ingredientId));
      return {
        ingredients: d.ingredients
          .map((i) => {
            const last = bags.find((b) => b.ingredientId === i.id && b.verdict !== 'unread');
            return { id: i.id, name: i.name, itemCode: i.itemCode, supplier: i.supplierName, onFile: i.labelText, products: d.products.filter((p) => p.recipe.includes(i.id)).length, ...(last ? { last: { at: last.at, verdict: last.verdict, lot: last.lot } } : {}) };
          })
          .sort((a, b) => a.supplier.localeCompare(b.supplier) || a.itemCode.localeCompare(b.itemCode)),
        recent: bags.slice(0, 12).map((b) => {
          const i = d.ingredients.find((x) => x.id === b.ingredientId)!;
          return { id: b.id, at: b.at, ingredient: i.name, itemCode: i.itemCode, lot: b.lot, verdict: b.verdict, by: w.you().displayName, ...(b.request ? { request: { key: b.request, url: `${SITE}/browse/${b.request}` } } : {}) };
        }),
      };
    },
    checkDeliveredBag: (p) => {
      const text = String(p.text ?? '').trim();
      if (text.length < 3) w.fail('empty', 'Photograph the label on the bag, or type its ingredient list, first.');
      const d = siteData(w);
      let id = String(p.ingredientId ?? '');
      if (!id) {
        const hits = codesIn(text, d.ingredients);
        if (hits.length !== 1) return { pick: hits.map((h) => h.id) };
        id = hits[0]!.id;
      }
      const check = checkBag(d, id, text, String(p.printedName ?? ''));
      if (!check) return w.fail('not_found', 'That ingredient is not in May Contain.');
      const r = R();
      r.seq += 1;
      const row = { id: `gi-${r.seq}`, ingredientId: id, lot: String(p.lot ?? ''), verdict: check.verdict, text, name: String(p.printedName ?? ''), at: new Date().toISOString() };
      r.bags = [row, ...(r.bags ?? [])];
      note('goods_in', `${check.ingredient.itemCode} ${check.ingredient.name}${row.lot ? `, lot ${row.lot}` : ''}: ${check.headline}`, w);
      return done({ id: row.id, check });
    },
    openFromBag: (p) => {
      const row = R().bags?.find((b) => b.id === p.checkId);
      if (!row) return w.fail('not_found', 'That goods-in check is not on file. Check the bag again.');
      if (!w.hasProjects()) w.fail('no_project', 'There is no Supplier changes project yet. On the Start page, click "Set up with my own data" (or build the demo) first.');
      const same = R().bags?.find((b) => b.request && b.ingredientId === row.ingredientId && b.text === row.text && b.name === row.name);
      if (same) {
        row.request = same.request;
        return done({ requestKey: same.request, url: `${SITE}/browse/${same.request}`, changeId: '', duplicate: true });
      }
      const d = siteData(w);
      const c = bagClaim(d.ingredients.find((i) => i.id === row.ingredientId)!, row.text, row.name, analyzeOptions(d));
      const sent = w.sendNote(c.note);
      row.request = sent.requestKey;
      return done({ requestKey: sent.requestKey, url: `${SITE}/browse/${sent.requestKey}`, changeId: sent.changeId, duplicate: false });
    },
    getStatements: () => statementsView(w),
    getRecallWatch: () => recallView(w),
    checkRecallNotice: (p) => {
      const t = String(p.text ?? '').trim();
      if (t.length < 15) w.fail('empty', 'Paste the recall notice: the product and why it was recalled.');
      return checkPasted(t, siteData(w));
    },
    requestFromRecall: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can ask a supplier to reconfirm.');
      const pool = String(p.recallNumber) === 'pasted' ? checkPasted(String(p.text ?? ''), siteData(w)).matches : recallView(w).matches;
      const m = pool.find((x) => x.ingredient.id === String(p.ingredientId) && x.recall.recallNumber === String(p.recallNumber));
      if (!m) w.fail('not_found', 'That recall does not match this ingredient.');
      const r = R();
      r.seq += 1;
      const key = `SUP-${300 + r.seq}`;
      r.statements[m!.ingredient.id] = { ...r.statements[m!.ingredient.id], ingredientId: m!.ingredient.id, requestKey: key, requestedAt: new Date().toISOString() };
      note('recall_watch_request', `${key}: ${recallNote(m!)}`, w);
      return done({ requestKey: key, url: `${SITE}/browse/${key}` });
    },
    saveStatementDates: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can change statement dates.');
      const id = String(p.ingredientId);
      for (const k of ['statementDate', 'reviewBy'] as const) if (p[k] && !/^\d{4}-\d{2}-\d{2}$/.test(String(p[k]))) w.fail('bad_date', 'Use dates in the form YYYY-MM-DD.');
      R().statements[id] = { ...R().statements[id], ingredientId: id, statementDate: (p.statementDate as string) || null, reviewBy: (p.reviewBy as string) || null };
      note('statement_dates', `${id}: statement ${p.statementDate || '-'}, review by ${p.reviewBy || '-'}`, w);
      return done(statementsView(w));
    },
    requestReconfirmation: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can ask a supplier to reconfirm.');
      const id = String(p.ingredientId);
      const ing = siteData(w).ingredients.find((i) => i.id === id);
      if (!ing) w.fail('not_found', 'That ingredient is not in May Contain.');
      const r = R();
      r.seq += 1;
      const key = `SUP-${300 + r.seq}`;
      r.statements[id] = { ...r.statements[id], ingredientId: id, requestKey: key, requestedAt: new Date().toISOString() };
      note('reconfirm_requested', `${key}: ${ing!.supplierName} asked to reconfirm ${ing!.itemCode} ${ing!.name}`, w);
      return done({ requestKey: key, url: `${SITE}/browse/${key}` });
    },
    checkReconfirmationReply: (p) => {
      const id = String(p.ingredientId);
      const st = siteData(w).statements.find((s) => s.ingredientId === id);
      if (!st?.requestKey) w.fail('no_request', 'Ask the supplier to reconfirm first.');
      const text = String(p.text ?? '').trim();
      if (text.length < 10) w.fail('no_reply', 'Paste the supplier\'s reply (the mock has no Jira comments to read).');
      const ing = siteData(w).ingredients.find((i) => i.id === id)!;
      const sent = w.sendNote(`${text}\n\nItem ${ing.itemCode} ${ing.name}`, ing.supplierName);
      note('reconfirm_reply', `${st!.requestKey}: reply checked as ${sent.requestKey}`, w);
      return done({ requestKey: sent.requestKey, changeId: sent.changeId, source: 'pasted' });
    },
    markReconfirmed: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin or someone who can see the Label print project can record a reconfirmation.');
      const id = String(p.ingredientId);
      const months = Math.max(1, Math.min(36, Number(p.months ?? 12)));
      const t = today();
      R().statements[id] = { ...R().statements[id], ingredientId: id, statementDate: t, reviewBy: addDays(t, Math.round(months * 30.4)), reconfirmedAt: new Date().toISOString() };
      note('reconfirmed', `${id}: reconfirmed, review again in ${months} months`, w);
      return done(statementsView(w));
    },
    previewImport: (p) => validateImport(p.kind as ImportKind, String(p.csv ?? ''), importContext(w)).preview,
    getInventory: () => ({ items: inventory(siteData(w)), canRemove: canEdit() }),
    removeItem: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin can remove master data.');
      const x = removable(siteData(w), p.kind, p.id);
      if ('refusal' in x) return w.fail('in_use', x.refusal);
      const r = R();
      if (x.item.kind === 'ingredient') delete r.ingredients[x.item.id];
      else {
        delete r.products[x.item.id];
        delete r.labels[x.item.id];
        delete r.pal[x.item.id];
      }
      note('remove_item', `${x.item.kind} ${x.item.name} (${x.item.code})`, w);
      return done({ items: inventory(siteData(w)), canRemove: true });
    },
    runImport: (p) => {
      if (!canEdit()) w.fail('forbidden', 'Only a Jira admin can import master data.');
      const v = validateImport(p.kind as ImportKind, String(p.csv ?? ''), importContext(w));
      if (v.preview.errors.length) w.fail('invalid', `Nothing was written: fix the ${v.preview.errors.length} problem${v.preview.errors.length === 1 ? '' : 's'} first.`);
      applyOps(v.ops, w);
      note('import', `${p.kind}: ${v.preview.valid} rows (${v.preview.creates} new, ${v.preview.updates} updated)`, w);
      return done({ ...v.preview, written: v.preview.valid });
    },
  };
}
