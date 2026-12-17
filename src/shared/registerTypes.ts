// Types for the coordinator's registers: label check, allergen matrix, questionnaire, what-if, PAL register,
// supplier statements, audit evidence and CSV import. Shared by src/ and static/ui; no runtime imports.
import type { Citation, Market } from './types';

// ---------- the site's master data, as the pure functions in registers.ts read it ----------

export interface SiteSupplier {
  id: string;
  name: string;
  code: string;
  qaEmail: string;
}

export interface SiteIngredient {
  id: string;
  name: string;
  itemCode: string;
  supplierId: string;
  supplierName: string;
  /** How the ingredient is written on the pack, sub-ingredients in brackets. The rules read this. */
  labelText: string;
  /** The supplier's own statement (spec sheet breakdown). */
  statement: string;
}

export interface SiteProduct {
  id: string;
  name: string;
  gtin: string;
  line: string;
  /** Ingredient ids in label order. */
  recipe: string[];
}

export interface SiteLabel {
  id: string;
  productId: string;
  version: number;
  ingredientsText: string;
  containsLine: string;
  palLine: string;
}

/** Register entry for a product's current label: why its precautionary line is there, and its claims. */
export interface SitePal {
  productId: string;
  reason: string;
  source: string;
  claims: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface SiteStatement {
  ingredientId: string;
  statementDate: string | null; // YYYY-MM-DD
  reviewBy: string | null; // YYYY-MM-DD
  requestKey: string | null;
  requestedAt: string | null;
  reconfirmedAt: string | null;
}

export interface SitePending {
  changeId: string;
  requestKey: string;
  productId: string;
  ingredientId: string;
  ingredientAfter: string;
  summary: string;
}

export interface SiteData {
  market: Market;
  declareRefinedOils: boolean;
  synonyms: { allergen: string; term: string }[];
  suppliers: SiteSupplier[];
  ingredients: SiteIngredient[];
  products: SiteProduct[];
  labels: SiteLabel[];
  pal: SitePal[];
  statements: SiteStatement[];
  openHolds: { productId: string; issueKey: string; allergen: string; kind: string; requestKey: string }[];
  printJobs: { productId: string; issueKey: string; status: string }[];
  /** Supplier changes the current label does not declare yet and no open hold asks about. */
  pending?: SitePending[];
  labelFixes: { productId: string; labelId: string; issueKey: string; state: string; containsLine: string }[];
}

// ---------- label check ----------

export type CheckStatus = 'red' | 'amber' | 'green';

export interface MatchedWord {
  words: string;
  ingredient: string; // the recipe ingredient the words sit in, e.g. "Whole eggs (TAR-370, Tarrow Dairy)"
}

export interface FindingView {
  kind: string;
  severity: 'red' | 'amber' | 'info';
  allergen?: string;
  allergenLabel?: string;
  term?: string;
  message: string;
  ruleId: string;
  citation: Citation;
  matched: MatchedWord[];
}

export interface LabelCheckRow {
  productId: string;
  product: string;
  gtin: string;
  line: string;
  labelId: string;
  labelVersion: number;
  containsLine: string;
  palLine: string;
  claims: string;
  palReason: string;
  palSource: string;
  recipe: string;
  status: CheckStatus;
  findings: FindingView[];
  /** The Contains line the rules would print today, keeping the printed order. */
  proposedContainsLine: string;
  openHolds: { issueKey: string; allergen: string }[];
  printJobs: { issueKey: string; status: string }[];
  labelFix?: { issueKey: string; state: string; url?: string };
  /** Supplier notes the recipe above already includes: announced, not on the label, and no print job is held. */
  fromNotes?: { requestKey: string; summary: string }[];
}

export interface LabelCheckView {
  market: Market;
  checkedAt: string;
  counts: Record<CheckStatus, number>;
  rows: LabelCheckRow[];
  /** True when the site has no products or labels yet. */
  empty: boolean;
  canFix: boolean;
}

// ---------- PAL register ----------

export interface PalRow {
  productId: string;
  product: string;
  line: string;
  labelVersion: number;
  palLine: string;
  claims: string;
  reason: string;
  source: string;
  updatedBy?: string;
  updatedAt?: string;
  status: CheckStatus;
  findings: FindingView[];
}

export interface PalRegisterView {
  rows: PalRow[];
  /** Products with no precautionary line and no claim, listed by name only. */
  withoutPal: string[];
}

// ---------- allergen matrix ----------

export type CellState = 'contains' | 'may_contain' | 'unknown' | 'none';

export interface MatrixCell {
  state: CellState;
  /** Why: the words, the ingredient, the rule. Empty for "none". */
  why: { words: string; ingredient?: string; ruleId: string; citation?: Citation }[];
  note?: string;
}

export interface MatrixRow {
  id: string;
  name: string;
  sub: string; // supplier and item code, or line and GTIN
  line?: string;
  supplier?: string;
  cells: Record<string, MatrixCell>;
}

export interface MatrixView {
  market: Market;
  allergens: { id: string; label: string }[];
  ingredients: MatrixRow[];
  products: MatrixRow[];
  filters: { lines: string[]; suppliers: string[] };
}

export interface QuestionnaireRow {
  allergen: string;
  allergenLabel: string;
  answer: 'Contains' | 'May contain' | 'Ask the supplier' | 'Not in recipe';
  evidence: string;
  ruleId?: string;
  source?: Citation;
}

export interface QuestionnaireView {
  product: string;
  gtin: string;
  line: string;
  labelVersion: number;
  market: Market;
  containsLine: string;
  palLine: string;
  palReason: string;
  recipe: string;
  rows: QuestionnaireRow[];
  generatedAt: string;
  note: string;
}

// ---------- what-if ----------

export interface WhatIfProduct {
  productId: string;
  product: string;
  line: string;
  labelVersion: number;
  containsLine: string;
  newAllergens: { id: string; label: string; matched: string[]; ruleIds: string[] }[];
  removedAllergens: { id: string; label: string }[];
  proposedContainsLine: string;
  changesLabel: boolean;
  printJobs: { issueKey: string; status: string }[];
}

export interface WhatIfView {
  ingredient: { id: string; name: string; itemCode: string; supplier: string; before: string; after: string };
  added: { id: string; label: string; matched: string[]; ruleIds: string[]; sources: Citation[] }[];
  removed: { id: string; label: string }[];
  unknowns: { term: string; ruleId: string; why: string }[];
  products: WhatIfProduct[];
  market: Market;
  summary: string;
  note: string;
}

// ---------- supplier statements ----------

export type StatementStatus = 'overdue' | 'due_soon' | 'current' | 'no_date' | 'requested';

export interface StatementRow {
  ingredientId: string;
  ingredient: string;
  itemCode: string;
  supplier: string;
  statement: string;
  statementDate: string | null;
  reviewBy: string | null;
  daysLeft: number | null;
  status: StatementStatus;
  usedIn: number;
  request?: { key: string; url?: string; at: string | null; changeStatus?: string };
  reconfirmedAt: string | null;
}

export interface StatementView {
  today: string;
  counts: Record<StatementStatus, number>;
  rows: StatementRow[];
  dueWithinDays: number;
  canRequest: boolean;
}

// ---------- audit evidence ----------

export interface AuditChangeRow {
  requestKey: string;
  requestUrl?: string;
  receivedAt: string;
  status: string;
  supplier: string;
  summary: string;
  fields: { label: string; value: string; quote: string }[];
  rules: { allergen: string; words: string; ruleId: string; source: string }[];
  holds: {
    issueKey: string;
    product: string;
    allergen: string;
    owner: string;
    openedAt: string;
    answers: { by: string; at: string; choice: string; reason: string; containsLine?: string }[];
    labelUpdate?: string;
    releasedAt?: string;
    state: string;
  }[];
  passReason?: string;
}

export interface AuditOtherRow {
  at: string;
  kind: string;
  by: string;
  detail: string;
}

export interface AuditView {
  from: string;
  to: string;
  generatedAt: string;
  changes: AuditChangeRow[];
  other: AuditOtherRow[];
  note: string;
  /** Set when the period holds more than one export carries: what is missing. */
  incomplete?: string;
}

// ---------- CSV import ----------

export type ImportKind = 'ingredients' | 'products' | 'recipes' | 'labels' | 'printjobs';

export interface ImportRowError {
  row: number; // 1-based data row (the header is row 0)
  column?: string;
  message: string;
}

export interface ImportPreview {
  kind: ImportKind;
  columns: string[];
  rows: number;
  valid: number;
  errors: ImportRowError[];
  warnings: string[];
  creates: number;
  updates: number;
  sample: Record<string, string>[];
}

export interface ImportResult extends ImportPreview {
  written: number;
}

// ---------- what is loaded ----------

export type InventoryKind = 'ingredient' | 'product';

export interface InventoryItem {
  kind: InventoryKind;
  id: string;
  name: string;
  /** Item code or GTIN. */
  code: string;
  detail: string;
  /** Why it cannot be removed now; null when it can. */
  blocked: string | null;
}

export interface InventoryView {
  items: InventoryItem[];
  canRemove: boolean;
}

// ---------- proof check ----------

export interface ProofCheckItem {
  id: 'ingredients' | 'contains' | 'precautionary';
  title: string;
  status: CheckStatus;
  approved: string;
  found: string | null;
  detail: string;
  missing?: string[];
  extra?: string[];
}

export interface ProofView {
  productId: string;
  product: string;
  labelVersion: number;
  status: CheckStatus;
  checks: ProofCheckItem[];
  findings: FindingView[];
  proofChars: number;
  note: string;
}

// ---------- goods-in check ----------

export interface GoodsInRecent {
  id: string;
  at: string;
  ingredient: string;
  itemCode: string;
  lot: string;
  verdict: string;
  by: string;
  request?: { key: string; url: string; status?: string };
}

export interface GoodsInView {
  /** Every ingredient, with the last bag of it that was checked. */
  ingredients: { id: string; name: string; itemCode: string; supplier: string; onFile: string; products: number; last?: { at: string; verdict: string; lot: string } }[];
  recent: GoodsInRecent[];
}
