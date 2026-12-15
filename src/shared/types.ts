// Types shared by the Forge functions (src/) and the Custom UI (static/ui).
// Keep this file free of runtime imports so both bundlers can use it.

export type Market = 'US' | 'EU' | 'UK' | 'CA' | 'ANZ';

export type Result<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface Person {
  accountId: string;
  displayName: string;
  avatarUrl?: string;
}

export interface Citation {
  label: string;
  url: string;
}

export interface RuleHit {
  allergen: string;
  allergenLabel: string;
  ruleId: string;
  matchedText: string;
  span: [number, number];
  citation: Citation;
  custom?: boolean;
}

export interface Evidence {
  quote: string; // the exact words from the supplier note
  oldIngredient?: string;
  newIngredient?: string;
  supplier?: string;
  requestKey: string;
  hits: RuleHit[];
  /** The market the hold was checked for; a non-US market shows its own law next to each source. */
  market?: string;
}

/** closed: the print job was deleted in Jira before anyone answered. */
export type HoldState = 'open' | 'awaiting_label' | 'answered' | 'escalated' | 'closed';
export type HoldKind = 'allergen' | 'unknown';
export type AnswerChoice = 'change_label' | 'reject' | 'not_affected';

export interface HoldRow {
  id: string;
  issueKey: string;
  issueUrl: string;
  product: string;
  gtin: string;
  line: string;
  supplier: string;
  allergen: string;
  allergenLabel: string;
  kind: HoldKind;
  state: HoldState;
  openedAt: string;
  ageMinutes: number;
  owner: Person;
  ownerReason: string;
  /** No rule found an owner (no label owner, approver, contributor or backup): the panel asks for a backup in Settings. */
  noOwner?: boolean;
  backup?: Person;
  escalated: boolean;
  evidence: Evidence;
  requestKey: string;
  requestUrl: string;
}

export interface PassRow {
  changeId: string;
  requestKey: string;
  requestUrl: string;
  at: string;
  reason: string;
}

export interface HoldList {
  holds: HoldRow[];
  passes: PassRow[];
  /** Supplier changes a person has to finish. */
  waiting: WaitingRow[];
  filters: { lines: string[]; suppliers: string[]; allergens: string[] };
  enforced: boolean;
  /** Where a backup owner is set (Settings), for holds with no owner. */
  settingsUrl?: string;
}

export interface AnswerRow {
  id: string;
  holdId: string;
  account: Person;
  choice: AnswerChoice | 'reopen' | 'override';
  reason: string;
  newContainsLine?: string;
  /** EU and UK: the new ingredient list with each allergen emphasised as **WORD**. */
  newIngredients?: string;
  createdAt: string;
}

export interface HoldDetail extends HoldRow {
  question: string;
  ruleHits: RuleHit[];
  beforeIngredients: string;
  afterIngredients: string;
  proposedContainsLine: string;
  /** The ingredient list to print; in the EU and UK every allergen word is marked as **WORD**. */
  proposedIngredients: string;
  /** Other open questions on this job that the same label has to answer. */
  alsoDeclares?: string[];
  /** How the fix is declared: a Contains line (US, CA, ANZ) or emphasis in the ingredient list (EU, UK). */
  fixForm: 'contains_line' | 'emphasis';
  /** The market's note on the declaration form, if any (shown next to the field). */
  fixNote?: string;
  labelUpdate?: { issueKey: string; url: string; done: boolean };
}

export interface AnswerPanel {
  job: { issueKey: string; status: string; product: string; gtin: string; labelVersion: number };
  label: { ingredients: string; containsLine: string; palLine: string };
  holds: HoldDetail[];
  history: AnswerRow[];
  scanUrl: string;
  canAnswer: boolean;
  enforced: boolean;
  /** A print job May Contain does not know: the products to choose from. Absent when the job is linked. */
  choose?: { id: string; name: string; gtin: string }[];
  /** Not a print job at all (a Label update, say): there is nothing to check here. */
  notPrintJob?: boolean;
  /** Where a backup owner is set (Settings), for holds with no owner. */
  settingsUrl?: string;
}

export interface AnswerResult {
  refused?: { reason: string; citation: Citation };
  hold?: HoldDetail;
}

export interface ClaimField {
  path: string; // e.g. "supplier", "changes.0.new_ingredient"
  label: string;
  value: string;
  quote: string;
  span: [number, number] | null;
  edited?: { by: string; at: string };
}

export interface ImpactRow {
  product: string;
  gtin: string;
  line: string;
  labelVersion: number;
  containsLine: string;
  printJobs: { issueKey: string; url: string; status: string; outcome: 'held' | 'passed' | 'already_declared' | 'answered' | 'failed' }[];
}

/** A supplier change that waits for a person: not fully read or checked, or stopped by an error. */
export interface WaitingRow {
  changeId: string;
  requestKey: string;
  requestUrl: string;
  at: string;
  status: 'needs_input' | 'error';
  reason: string;
}

export interface ChangePanel {
  changeId: string | null;
  requestKey: string;
  status: 'queued' | 'running' | 'held' | 'passed' | 'needs_input' | 'error' | 'none';
  stage?: string;
  note: string;
  fields: ClaimField[];
  dropped: { path: string; value: string; quote: string; why: string }[];
  unclear: string[];
  diff: {
    added: { allergen: string; allergenLabel: string; hits: RuleHit[] }[];
    removed: { allergen: string; allergenLabel: string }[];
    unknown: { term: string; reason: string }[];
  };
  impact: ImpactRow[];
  events: { stage: string; at: string; summary: string }[];
  llm?: { model: string; ms: number; fallback?: boolean };
  confirmed?: { by: string; at: string };
  /** What the check could not cover. A person finishes these; until then the change is not a pass. */
  gaps?: { code: string; text: string }[];
  handChecked?: { by: string; at: string; reason: string };
  /** This request sent the same note as an earlier one; everything here is about that one. */
  repeats?: { requestKey: string; url: string };
  /** Why nothing was held, e.g. "No allergen change: cane sugar → cane sugar". */
  passReason?: string;
  unscheduled?: { product: string; allergens: string[]; atPrinter?: string[] }[];
  /** Products that use the changed ingredient but have no current label on file, so they were not checked. */
  unlabelled?: { product: string; printJobs: string[]; message: string }[];
  /** The note's sender, when the settings list trusted supplier domains. */
  sender?: { address: string; verified: boolean };
}

export type DemoStepState = 'todo' | 'doing' | 'done' | 'skipped' | 'error';

export interface DemoState {
  status: 'none' | 'building' | 'ready' | 'removing' | 'error';
  steps: { id: string; label: string; state: DemoStepState; detail?: string }[];
  links: { label: string; url: string }[];
  error?: string;
  leftovers?: string[];
}

/** The film seed (a busier demo for screenshots and video). */
export interface FilmState {
  status: 'none' | 'building' | 'ready' | 'error';
  detail: string;
  products?: number;
  holds?: number;
  owners?: number;
  error?: string;
}

export interface SampleNote {
  id: string;
  title: string;
  from: string;
  text: string;
  expect: string;
}

/** What is on file for the getting-started checklist. */
export interface SetupCounts {
  ingredients: number;
  products: number;
  recipes: number;
  labels: number;
  printJobs: number;
}

export interface StartView {
  demo: DemoState;
  /** none: nothing set up; demo: the Hartwell Bakehouse demo; own: the Jira projects only, for the site's own data. */
  mode: 'none' | 'demo' | 'own';
  canAdmin: boolean;
  user: Person;
  samples: SampleNote[];
  masterData: 'assets' | 'sql';
  siteUrl: string;
  appUrls: { holds: string; scan: string; results: string; settings: string };
  counts: SetupCounts;
  /** The Jira projects May Contain uses, once they exist. */
  projects?: { sup: string; lp: string; supUrl: string; lpUrl: string };
}

export interface GlanceView {
  status: 'held' | 'clear' | 'none';
  text: string;
  scanUrl: string;
}

export interface GtinLookup {
  product: string;
  gtin: string;
  line: string;
  labelVersion: number;
  printedIngredients: string;
  printedContains: string;
  recipeText: string; // the recipe as it will be, with open changes applied
  declared: string[];
  openChanges: { allergen: string; requestKey: string; issueKey: string }[];
}

export interface Settings {
  market: Market;
  declareRefinedOils: boolean;
  escalationMinutes: number;
  backupOwners: Record<string, string>;
  defaultBackup: string;
  trustedSupplierDomains: string[];
  // Display names for the account ids above, when the backend knows them (read-only).
  names?: Record<string, string>;
  // The product lines on file, so each can have a backup owner (read-only).
  lines?: string[];
}

/** A person found by name, for choosing owners in Settings. */
export interface PersonMatch {
  accountId: string;
  displayName: string;
}

export interface Synonym {
  id: string;
  allergen: string;
  term: string;
  addedBy: string;
  addedAt: string;
}

export interface SelfTest {
  checks: { id: string; label: string; state: 'ok' | 'warn' | 'fail'; detail: string }[];
}

// Results page (getResults / rerunOnSite). Each metrics object is shaped exactly like eval/score.py output.
export interface ScoreMetrics {
  products: number;
  declared: number;
  found: number;
  missed: number;
  recall: number;
  extra_flags: number;
  extra_per_100: number;
  hard_declared: number;
  hard_found: number;
  missed_by_allergen: Record<string, number>;
}

export interface SwapMetrics {
  trials: number;
  caught: number;
  catch_rate: number;
  other_allergens_reported: number;
  hard_trials: number;
  hard_caught: number;
}

export interface ResultsView {
  rulesVersion: string;
  legacySha1: string;
  generatedAt?: string;
  files: {
    results_test: Record<string, ScoreMetrics>;
    results_dev?: Record<string, ScoreMetrics>;
    swap_seed7: Record<string, SwapMetrics>;
    swap_seed11: Record<string, SwapMetrics>;
    swap_seed23: Record<string, SwapMetrics>;
    results_v2_dev?: Record<string, ScoreMetrics>;
    /** The tables the app runs, scored once on the test half. */
    results_v2_test?: Record<string, ScoreMetrics>;
    llm_baseline?: unknown;
    extraction?: unknown;
    replay?: unknown;
    packet?: unknown;
    soak?: unknown;
    ablation?: unknown;
  };
}

export interface SiteScoreView {
  keyword_baseline: ScoreMetrics;
  may_contain_rules: ScoreMetrics;
  labels?: number;
  skipped?: number;
}
