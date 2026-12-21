// In-memory mock of every resolver in docs/api.md, built from the Hartwell Bakehouse catalog.
// Used by `vite dev`, Playwright and unit tests. State lives in sessionStorage so that moving
// between mock surfaces in one tab (holds page -> answer panel) keeps the same world.
// URL params: ?seed=none|ready|peanut|busy|unknown|passes|answered-change|answered-not|error|advisory|eu-peanut|uk-peanut|no-owner|no-label|unread|demo-imported  ?admin=0

import { INGREDIENTS, PRODUCTS, SAMPLE_NOTES, SUPPLIERS, printedIngredients } from '@shared/catalog';
import { analyze, checkProposedLabelFix, declaresByEmphasis, emphasizeAllergens, formatContainsLine, parseContainsLine, parseEmphasis, type AllergenId } from '@may-contain/rules';
import type {
  AnswerChoice,
  AnswerPanel,
  AnswerRow,
  ChangePanel,
  ClaimField,
  DemoState,
  GlanceView,
  GtinLookup,
  HoldDetail,
  HoldList,
  PassRow,
  Person,
  Result,
  RuleHit,
  Settings,
  StartView,
  Synonym,
} from '@shared/types';
import { mockUrl, params, type Surface } from '../env';
import { CITE, DECLARED_BY, ING_ALLERGENS, SAMPLE_SPECS, allergenLabel, impactFor, mentions, readFreeText, spanOf, type ChangeSpec } from './scenario';
import { mockResults, mockRerun } from './results';
import { registerHandlers, resetRegisters, mockCounts, mockLines, mockImported, seedOwnData, type MockWorld } from './registers';
import { removeDemoRefusal } from '@shared/importCsv';

export const YOU: Person = { accountId: '557058:mock-you', displayName: 'Jordan Reyes' };
const DANA: Person = { accountId: '557058:dana', displayName: 'Dana Whitfield' };
const MARCO: Person = { accountId: '557058:marco', displayName: 'Marco Ruiz' };
const PRIYA: Person = { accountId: '557058:priya', displayName: 'Priya Nair' };
const SAM: Person = { accountId: '557058:sam', displayName: 'Sam Okafor' };
const PEOPLE = [YOU, DANA, MARCO, PRIYA, SAM];
const SITE = 'https://hartwell-demo.atlassian.net';
const MIN = 60_000;

interface Job {
  key: string;
  productId: string;
  status: string;
  labelVersion: number;
  contains: string;
  ingredients: string;
}

interface Change {
  id: string;
  key: string;
  note: string;
  createdAt: number;
  processAt: number;
  processed: boolean;
  spec: ChangeSpec;
  fieldEdits: Record<string, { value: string; by: string; at: string }>;
  /** This request repeated the note of an earlier one, which holds the result. */
  repeats?: string;
  confirmed?: { by: string; at: string };
  handChecked?: { by: string; at: string; reason: string };
  /** Attachments that could not be read (seed unread). */
  unread?: string[];
  error?: boolean;
  outcome?: { held: string[]; passed: string[]; already: string[] };
  /** Products with no current label on file: not checked (seed no-label). */
  unlabelled?: { product: string; printJobs: string[]; message: string }[];
}

interface State {
  v: 3;
  demoStatus: DemoState['status'];
  /** own: set up for the site's own data (projects only); missing means the demo or nothing. */
  mode?: 'own';
  buildStartedAt?: number;
  removeStartedAt?: number;
  jobs: Job[];
  changes: Change[];
  holds: HoldDetail[];
  answers: AnswerRow[];
  passes: PassRow[];
  settings: Settings;
  synonyms: Synonym[];
  seq: number;
  enforced: boolean;
  ownerOverride: Record<string, string>; // productId -> accountId (film seed)
}

// ---------------------------------------------------------------- event bus

type Listener = (e: { type: 'hold-opened' | 'hold-answered' | 'pass' | 'demo'; ids: string[] }) => void;
const listeners = new Set<Listener>();
export const mockBus = {
  subscribe(fn: Listener) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit(type: Parameters<Listener>[0]['type'], ids: string[] = []) {
    for (const l of [...listeners]) l({ type, ids });
  },
};

// ---------------------------------------------------------------- config

export const mockConfig = { latency: 140, buildStepMs: 280, processMs: 1600 };
export function setMockLatency(ms: number) {
  mockConfig.latency = ms;
}

// ---------------------------------------------------------------- state

const KEY = 'mc-mock-state';
let state: State | null = null;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function defaultSettings(): Settings {
  return {
    market: 'US',
    declareRefinedOils: false,
    escalationMinutes: 240,
    backupOwners: { Cookies: YOU.accountId, Crackers: YOU.accountId, Bars: YOU.accountId },
    defaultBackup: YOU.accountId,
    trustedSupplierDomains: SUPPLIERS.map((s) => s.qaEmail.split('@')[1]),
    names: Object.fromEntries(PEOPLE.map((p) => [p.accountId, p.displayName])),
  };
}

function freshState(): State {
  return {
    v: 3,
    demoStatus: 'none',
    jobs: [],
    changes: [],
    holds: [],
    answers: [],
    passes: [],
    settings: defaultSettings(),
    synonyms: [
      { id: 'syn-1', allergen: 'tree_nut', term: 'gianduja', addedBy: DANA.displayName, addedAt: new Date(Date.now() - 6 * 24 * 60 * MIN).toISOString() },
    ],
    seq: 0,
    enforced: true,
    ownerOverride: {},
  };
}

function makeJobs(): Job[] {
  return PRODUCTS.filter((p) => p.printJob).map((p, i) => ({
    key: `LP-${i + 1}`,
    productId: p.id,
    status: 'Scheduled',
    labelVersion: p.labelVersion,
    contains: p.contains,
    ingredients: printedIngredients(p),
  }));
}

function save() {
  const s = storage();
  if (s && state) s.setItem(KEY, JSON.stringify(state));
}

/** Reset the mock world (tests and the ?seed= param use this). */
export function resetMock(seed: string = 'none') {
  state = freshState();
  resetRegisters();
  applySeed(seed);
  save();
}

function defaultSeedFor(surface: string): string {
  if (surface === 'mc-setup') return 'ready';
  if (surface === 'mc-app') {
    const route = params().get('route') ?? '/';
    if (route.startsWith('/holds') || route.startsWith('/scan')) return 'peanut';
    if (route.startsWith('/results')) return 'ready';
    return 'none';
  }
  if (surface === 'mc-start') return 'none';
  return 'peanut';
}

let seededThisLoad = false;
function S(): State {
  if (!state) {
    const p = params();
    const seed = p.get('seed');
    const raw = storage()?.getItem(KEY);
    if (seed && !seededThisLoad) {
      seededThisLoad = true;
      resetMock(seed);
    } else if (raw) {
      try {
        const parsed = JSON.parse(raw) as State;
        state = parsed.v === 3 ? parsed : null;
      } catch {
        state = null;
      }
      if (!state) resetMock(defaultSeedFor(p.get('mock') ?? 'mc-app'));
    } else {
      resetMock(defaultSeedFor(p.get('mock') ?? 'mc-app'));
    }
  }
  return state!;
}

function personById(id: string | undefined): Person {
  return PEOPLE.find((p) => p.accountId === id) ?? { accountId: id ?? 'unknown', displayName: id ?? 'Unknown' };
}

// ---------------------------------------------------------------- demo build

const productsCount = PRODUCTS.length;
const jobsCount = PRODUCTS.filter((p) => p.printJob).length;
const lines = [...new Set(PRODUCTS.map((p) => p.line))];

const OWN_STEPS: { id: string; label: string; detail?: string; skipped?: boolean }[] = [
  { id: 'jsm', label: 'Service project “Supplier changes”' },
  { id: 'reqtype', label: 'Request type “Supplier change”' },
  { id: 'lp', label: 'Print-job project “Label print” with its workflow' },
  { id: 'validator', label: '“Send to print” guard' },
  { id: 'owner', label: 'You as the default backup owner' },
];

const STEPS: { id: string; label: string; detail?: string; skipped?: boolean }[] = [
  { id: 'jsm', label: 'Service project “Supplier changes”' },
  { id: 'reqtype', label: 'Request type “Supplier change”' },
  { id: 'master', label: 'Master data in Assets (schema “May Contain”)' },
  { id: 'suppliers', label: `${SUPPLIERS.length} suppliers` },
  { id: 'ingredients', label: `${INGREDIENTS.length} ingredients` },
  { id: 'recipes', label: `${productsCount} recipes` },
  { id: 'products', label: `${productsCount} products` },
  { id: 'labels', label: `${productsCount} label versions` },
  { id: 'lp', label: 'Print-job project “Label print” with its workflow and Send to print validator' },
  { id: 'jobs', label: `${jobsCount} print jobs this week` },
  { id: 'graph', label: 'Teamwork Graph seed', detail: 'Skipped: no Confluence on this site', skipped: true },
  { id: 'owner', label: `You as backup owner for ${lines.join(', ')}` },
];

let filmStartedAt = 0;
function filmState() {
  if (!filmStartedAt) return { status: 'none', detail: '' };
  if (Date.now() - filmStartedAt < 1500) return { status: 'building', detail: 'Waiting for holds (3 of 9)', holds: 3 };
  return { status: 'ready', detail: '9 holds across 1 owner', products: 40, holds: 9, owners: 1 };
}

function demoState(): DemoState {
  const s = S();
  const now = Date.now();
  const list = s.mode === 'own' ? OWN_STEPS : STEPS;
  const steps = list.map((st, i) => {
    let stepState: DemoState['steps'][number]['state'] = 'todo';
    if (s.demoStatus === 'ready' || s.demoStatus === 'removing') stepState = st.skipped ? 'skipped' : 'done';
    else if (s.demoStatus === 'building' && s.buildStartedAt) {
      const k = Math.floor((now - s.buildStartedAt) / mockConfig.buildStepMs);
      stepState = i < k ? (st.skipped ? 'skipped' : 'done') : i === k ? 'doing' : 'todo';
    }
    return { id: st.id, label: st.label, state: stepState, detail: stepState === 'skipped' ? st.detail : undefined };
  });
  return {
    status: s.demoStatus,
    steps,
    links:
      s.demoStatus === 'ready' && s.mode === 'own'
        ? [
            { label: 'Label print board', url: `${SITE}/jira/software/c/projects/LP/boards/1` },
            { label: 'Supplier changes queue', url: `${SITE}/jira/servicedesk/projects/SC/queues` },
          ]
        : s.demoStatus === 'ready'
        ? [
            { label: 'Labels on hold', url: mockUrl('mc-app', { route: '/holds' }) },
            { label: 'Supplier changes queue', url: `${SITE}/jira/servicedesk/projects/SC/queues` },
            { label: 'Label print board', url: `${SITE}/jira/software/c/projects/LP/boards/1` },
            { label: 'Settings', url: mockUrl('mc-setup') },
          ]
        : [],
    leftovers: params().get('leftovers') && s.demoStatus === 'none' ? ['Project “Label print” (LP): its workflow was edited, so it was kept'] : [],
  };
}

function advanceDemo() {
  const s = S();
  const now = Date.now();
  if (s.demoStatus === 'building' && s.buildStartedAt && now - s.buildStartedAt >= (s.mode === 'own' ? OWN_STEPS : STEPS).length * mockConfig.buildStepMs) {
    s.demoStatus = 'ready';
    s.jobs = s.mode === 'own' ? [] : makeJobs();
    save();
    mockBus.emit('demo');
  }
  if (s.demoStatus === 'removing' && s.removeStartedAt && now - s.removeStartedAt >= 1200) {
    const keep = { settings: s.settings, synonyms: s.synonyms };
    state = { ...freshState(), ...keep };
    save();
    mockBus.emit('demo');
  }
}

function makeReady() {
  const s = S();
  s.demoStatus = 'ready';
  s.jobs = makeJobs();
}

// ---------------------------------------------------------------- changes and holds

function supplierName(id: string | null): string {
  return SUPPLIERS.find((x) => x.id === id)?.name ?? 'Unknown supplier';
}

function newChange(note: string, spec: ChangeSpec, createdAt = Date.now()): Change {
  const s = S();
  const n = s.changes.length + 1;
  const c: Change = {
    id: `chg-${n}`,
    key: `SC-${n}`,
    note,
    createdAt,
    processAt: createdAt + mockConfig.processMs,
    processed: false,
    spec,
    fieldEdits: {},
  };
  s.changes.push(c);
  return c;
}

function ownerFor(productId: string, line: string, labelVersion: number): { owner: Person; reason: string } {
  const s = S();
  const over = s.ownerOverride[productId];
  if (over) {
    const p = personById(over);
    return { owner: p, reason: `Asking ${p.displayName}: last approved label v${labelVersion} (from the label's history).` };
  }
  const product = PRODUCTS.find((p) => p.id === productId)!;
  if (product.ownerIsUser) {
    return { owner: YOU, reason: `Asking ${YOU.displayName}: owner of label v${labelVersion} (set on the label version).` };
  }
  const backup = personById(s.settings.backupOwners[line] ?? s.settings.defaultBackup);
  return {
    owner: backup,
    reason: `Asking ${backup.displayName}: backup owner for the ${line} line (no label owner, approver or recent contributor found).`,
  };
}

function processChange(c: Change) {
  const s = S();
  c.processed = true;
  const spec = c.spec;
  c.outcome = { held: [], passed: [], already: [] };
  if (c.error || !spec.ingredientId) {
    if (!c.error && spec.passReason) {
      s.passes.unshift({ changeId: c.id, requestKey: c.key, requestUrl: mockUrl('mc-change', { issue: c.key }), at: new Date(c.processAt).toISOString(), reason: spec.passReason });
      mockBus.emit('pass', [c.id]);
    }
    return;
  }
  const affected = PRODUCTS.filter((p) => p.recipe.includes(spec.ingredientId!));
  const opened: string[] = [];
  for (const p of affected) {
    const job = s.jobs.find((j) => j.productId === p.id);
    if (!job) continue;
    const imp = impactFor(spec, p, job.contains);
    const kinds: { allergen: string; kind: 'allergen' | 'unknown' }[] = imp.unknown
      ? [{ allergen: '?', kind: 'unknown' }]
      : imp.added.map((a) => ({ allergen: a, kind: 'allergen' as const }));
    if (!kinds.length) {
      if (imp.addedDeclared.length) c.outcome.already.push(job.key);
      else c.outcome.passed.push(job.key);
      continue;
    }
    for (const k of kinds) {
      // One open question per job and allergen: a repeat note does not stack holds.
      if (s.holds.some((h) => h.issueKey === job.key && h.allergen === k.allergen && h.state !== 'answered')) continue;
      const after = imp.afterIngredients;
      const changedAt = spec.newLabel ? after.indexOf(spec.newLabel) : -1;
      const hits: RuleHit[] = spec.hits
        .filter((h) => h.allergen === k.allergen)
        .map((h) => {
          const sp = spanOf(after, h.matched, Math.max(0, changedAt)) ?? [0, 0];
          return {
            allergen: h.allergen,
            allergenLabel: allergenLabel(h.allergen),
            ruleId: h.ruleId,
            matchedText: after.slice(sp[0], sp[1]),
            span: sp as [number, number],
            citation: h.citation,
          };
        });
      if (k.kind === 'unknown' && spec.unknownTerm) {
        const sp = spanOf(after, spec.unknownTerm, Math.max(0, changedAt)) ?? [0, 0];
        hits.push({
          allergen: '?',
          allergenLabel: 'Unknown',
          ruleId: 'unknown.needs_breakdown',
          matchedText: after.slice(sp[0], sp[1]),
          span: sp as [number, number],
          citation: CITE.unknown,
        });
      }
      const { owner, reason } = ownerFor(p.id, p.line, job.labelVersion);
      const market = s.settings.market;
      const emph = declaresByEmphasis(market);
      s.seq += 1;
      const sup = supplierName(spec.supplierId);
      const ingName = INGREDIENTS.find((i) => i.id === spec.ingredientId)?.name ?? spec.oldName;
      const question =
        k.kind === 'unknown'
          ? `Ask ${sup} for the sub-ingredients of “${spec.unknownTerm}” in ${ingName}. Until then ${p.name} cannot go to print.`
          : `${allergenLabel(k.allergen).replace(/ \(.*\)/, '')} is new in ${p.name} and not on its label. How should ${job.key} go to print?`;
      const hold: HoldDetail = {
        id: `H-${s.seq}`,
        issueKey: job.key,
        issueUrl: mockUrl('mc-answer', { issue: job.key }),
        product: p.name,
        gtin: p.gtin,
        line: p.line,
        supplier: sup,
        allergen: k.allergen,
        allergenLabel: allergenLabel(k.allergen),
        kind: k.kind,
        state: 'open',
        openedAt: new Date(c.processAt).toISOString(),
        ageMinutes: 0,
        owner,
        ownerReason: reason,
        escalated: false,
        evidence: {
          quote: spec.quote,
          oldIngredient: spec.oldName,
          newIngredient: spec.newName,
          supplier: sup,
          requestKey: c.key,
          hits,
        },
        requestKey: c.key,
        requestUrl: mockUrl('mc-change', { issue: c.key }),
        question,
        ruleHits: hits,
        beforeIngredients: imp.beforeIngredients,
        afterIngredients: after,
        proposedContainsLine: emph ? '' : imp.unknown ? job.contains : imp.proposedContainsLine,
        proposedIngredients: emph ? emphasizeAllergens(after, { market }).text : after,
        fixForm: emph ? 'emphasis' : 'contains_line',
        fixNote: emph ? (formatContainsLine([], market).note ?? undefined) : undefined,
      };
      s.holds.push(hold);
      opened.push(hold.id);
      job.status = 'On hold';
      if (!c.outcome.held.includes(job.key)) c.outcome.held.push(job.key);
    }
  }
  if (!c.outcome.held.length && spec.passReason) {
    s.passes.unshift({ changeId: c.id, requestKey: c.key, requestUrl: mockUrl('mc-change', { issue: c.key }), at: new Date(c.processAt).toISOString(), reason: spec.passReason });
  } else if (!c.outcome.held.length && !opened.length && spec.hits.length) {
    s.passes.unshift({
      changeId: c.id,
      requestKey: c.key,
      requestUrl: mockUrl('mc-change', { issue: c.key }),
      at: new Date(c.processAt).toISOString(),
      reason: `Already declared: ${spec.hits.map((h) => allergenLabel(h.allergen).toLowerCase()).join(', ')} is on every affected label`,
    });
  }
  if (opened.length) mockBus.emit('hold-opened', opened);
  else mockBus.emit('pass', [c.id]);
}

function advance() {
  advanceDemo();
  const s = S();
  const now = Date.now();
  let dirty = false;
  for (const c of s.changes) {
    if (!c.processed && now >= c.processAt) {
      processChange(c);
      dirty = true;
    }
  }
  for (const h of s.holds) {
    const age = (now - Date.parse(h.openedAt)) / MIN;
    h.ageMinutes = Math.max(0, Math.round(age));
    if ((h.state === 'open' || h.state === 'escalated') && age > s.settings.escalationMinutes && !h.escalated) {
      const backup = personById(s.settings.backupOwners[h.line] ?? s.settings.defaultBackup);
      const alt = backup.accountId === h.owner.accountId ? DANA : backup;
      h.escalated = true;
      h.state = 'escalated';
      h.backup = alt;
      dirty = true;
    }
  }
  if (dirty) save();
}

function scheduleAdvance(ms: number) {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => advance(), ms + 20);
}

function jobReleaseCheck(issueKey: string) {
  const s = S();
  const job = s.jobs.find((j) => j.key === issueKey);
  if (!job) return;
  const open = s.holds.some((h) => h.issueKey === issueKey && h.state !== 'answered');
  job.status = open ? 'On hold' : 'Ready to print';
}

// ---------------------------------------------------------------- seeds

function seedChange(sampleId: string, minutesAgo: number) {
  const note = SAMPLE_NOTES.find((n) => n.id === sampleId)!;
  const c = newChange(note.text, SAMPLE_SPECS[sampleId], Date.now() - minutesAgo * MIN - mockConfig.processMs);
  processChange(c);
}

function addAnswer(holdId: string, choice: AnswerRow['choice'], reason: string, by: Person = YOU, extra: Partial<AnswerRow> = {}) {
  const s = S();
  s.seq += 1;
  s.answers.push({ id: `A-${s.seq}`, holdId, account: by, choice, reason, createdAt: new Date().toISOString(), ...extra });
}

function applySeed(seed: string) {
  const s = state!;
  if (seed === 'none') return;
  if (seed === 'own' || seed === 'own-data') {
    s.mode = 'own';
    s.demoStatus = 'ready';
    s.settings.backupOwners = {};
    if (seed === 'own-data') seedOwnData();
    return;
  }
  makeReady();
  if (seed === 'ready') return;
  if (seed === 'demo-imported') {
    // The demo, plus the user's own files imported into its projects
    seedOwnData();
    return;
  }
  if (seed === 'advisory') s.enforced = false;
  if (seed === 'passes') {
    seedChange('harmless', 95);
    seedChange('scary', 40);
    return;
  }
  if (seed === 'unknown') {
    seedChange('vague', 6);
    return;
  }
  if (seed === 'error') {
    const note = SAMPLE_NOTES.find((n) => n.id === 'whey')!;
    const c = newChange(note.text, SAMPLE_SPECS.whey, Date.now() - 3 * MIN);
    c.error = true;
    c.processed = true;
    return;
  }
  if (seed === 'busy') {
    s.ownerOverride = { 'prd-seasalt': PRIYA.accountId, 'prd-choco': MARCO.accountId, 'prd-caesar': SAM.accountId };
    seedChange('harmless', 3 * 24 * 60 + 200);
    seedChange('praline', 3 * 24 * 60 + 15);
    seedChange('anchovy', 5 * 60 + 12);
    seedChange('scary', 2 * 60);
    seedChange('whey', 47);
    seedChange('peanut', 2);
    advance();
    return;
  }
  if (seed === 'eu-peanut' || seed === 'uk-peanut') s.settings.market = seed === 'eu-peanut' ? 'EU' : 'UK';
  if (seed === 'no-label') {
    // The note matches an ingredient, but one product that uses it (Honey Oat Bars) has no current label on
    // file: it is listed as not checked, and only the product with a label is held.
    const product = PRODUCTS.find((x) => x.id === 'prd-honeyoat')!;
    const job = s.jobs.find((j) => j.productId === product.id);
    s.jobs = s.jobs.filter((j) => j.productId !== product.id);
    seedChange('peanut', 4);
    const c = s.changes[s.changes.length - 1];
    c.unlabelled = [{ product: product.name, printJobs: job ? [job.key] : [], message: `${product.name} has no current label on file: import or set its label to check it.` }];
    return;
  }
  if (seed === 'unread') {
    // A harmless note with a scan attached that could not be read: not a pass until a person deals with it.
    seedChange('harmless', 4);
    const c = s.changes[s.changes.length - 1];
    c.unread = ['new-spec-scan.pdf: a PDF with no text in it (a scan?)'];
    s.passes = [];
    return;
  }
  seedChange('peanut', 4);
  if (seed === 'no-owner') {
    // No label owner, approver, contributor or backup, and no admin who set up the app on file.
    for (const h of s.holds) {
      h.owner = { accountId: '', displayName: 'Nobody yet' };
      h.ownerReason = 'No owner found: set a backup in Settings. Until then any Jira admin can answer it';
      h.noOwner = true;
    }
  }
  if (seed === 'answered-change') {
    const h = s.holds.find((x) => x.issueKey === 'LP-1')!;
    h.state = 'awaiting_label';
    s.seq += 1;
    h.labelUpdate = { issueKey: `LP-${100 + s.seq}`, url: `${SITE}/browse/LP-${100 + s.seq}`, done: false };
    addAnswer(h.id, 'change_label', 'Peanut is now in the recipe; declare it.', YOU, { newContainsLine: h.proposedContainsLine });
  }
  if (seed === 'answered-not') {
    const h = s.holds.find((x) => x.issueKey === 'LP-1')!;
    h.state = 'answered';
    addAnswer(h.id, 'not_affected', 'This print run uses lot 2291 of CAL-441, made before the change. Verified with Calder QA by phone.');
    jobReleaseCheck('LP-1');
  }
}

// ---------------------------------------------------------------- panels

/** What the real pipeline would list as not covered. */
function gapsOf(c: Change): { code: string; text: string }[] {
  if (c.handChecked) return [];
  return [
    ...(c.spec.needsInput ? [{ code: 'no_item', text: 'A change in this note does not say which ingredient it is about.' }] : []),
    ...(c.unread ?? []).map((u) => ({ code: 'unread', text: `Not read: ${u}. Paste its text below.` })),
    ...(c.unlabelled ?? []).map((u) => ({ code: 'no_label', text: u.message })),
  ];
}

function holdList(p: { line?: string; supplier?: string; allergen?: string; includeAnswered?: boolean }): HoldList {
  const s = S();
  const live = s.holds.filter((h) => p.includeAnswered || h.state !== 'answered');
  const holds = live
    .filter((h) => (!p.line || h.line === p.line) && (!p.supplier || h.supplier === p.supplier) && (!p.allergen || h.allergen === p.allergen))
    .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt))
    .map(({ question: _q, ruleHits: _r, beforeIngredients: _b, afterIngredients: _a, proposedContainsLine: _p, proposedIngredients: _i, labelUpdate: _l, ...row }) => row);
  const uniq = (xs: string[]) => [...new Set(xs)].sort();
  return {
    holds,
    passes: s.passes.slice(0, 7),
    waiting: s.changes.filter((c) => c.error || (c.processed && gapsOf(c).length)).map((c) => ({ changeId: c.id, requestKey: c.key, requestUrl: mockUrl('mc-change', { issue: c.key }), at: new Date(c.processAt).toISOString(), status: c.error ? ('error' as const) : ('needs_input' as const), reason: c.error ? 'The check stopped with an error. Retry it.' : gapsOf(c).map((g) => g.text).join(' ') })),
    filters: {
      lines: uniq(live.map((h) => h.line)),
      suppliers: uniq(live.map((h) => h.supplier)),
      allergens: uniq(live.map((h) => h.allergen)),
    },
    enforced: s.enforced,
    settingsUrl: mockUrl('mc-setup'),
  };
}

/** A print job somebody made by hand in Jira, which names no product. */
const UNLINKED = 'LP-30';

function linkPrintJob(issueKey: string, productId: string) {
  const s = S();
  const like = s.jobs.find((j) => j.productId === productId);
  if (s.jobs.some((j) => j.key === issueKey)) throw new MockError('linked', `${issueKey} is already linked to a product.`);
  if (!like) throw new MockError('not_found', 'That product is not in May Contain. Import it first.');
  // Whatever the product still carries is asked on this job too
  const open = s.holds.filter((h) => h.issueKey === like.key && h.state !== 'answered');
  s.jobs.push({ ...like, key: issueKey, status: open.length ? 'On hold' : 'Draft' });
  for (const h of open) s.holds.push({ ...h, id: `${h.id}-${issueKey}`, issueKey, issueUrl: `${SITE}/browse/${issueKey}`, state: 'open', labelUpdate: undefined, openedAt: new Date().toISOString(), ageMinutes: 0 });
  save();
  mockBus.emit('hold-opened', []);
  return { held: open.length };
}

function answerPanel(issueKey: string): AnswerPanel {
  const s = S();
  const job = s.jobs.find((j) => j.key === issueKey);
  const product = PRODUCTS.find((p) => p.id === job?.productId);
  if (issueKey === UNLINKED && !job) {
    return {
      job: { issueKey, status: 'Draft', product: '', gtin: '', labelVersion: 0 },
      label: { ingredients: '', containsLine: '', palLine: '' },
      holds: [],
      history: [],
      scanUrl: mockUrl('mc-app', { route: '/scan' }),
      canAnswer: false,
      enforced: s.enforced,
      choose: PRODUCTS.map((p) => ({ id: p.id, name: p.name, gtin: p.gtin })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
  if (!job || !product) throw new MockError('not_found', `${issueKey} is not a print job May Contain knows.`);
  const holds = s.holds
    .filter((h) => h.issueKey === issueKey)
    .sort((a, b) => Number(a.state === 'answered') - Number(b.state === 'answered'));
  const ids = new Set(holds.map((h) => h.id));
  return {
    job: { issueKey, status: job.status, product: product.name, gtin: product.gtin, labelVersion: job.labelVersion },
    label: { ingredients: job.ingredients, containsLine: job.contains, palLine: product.pal ?? '' },
    holds,
    history: s.answers.filter((a) => ids.has(a.holdId)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    scanUrl: mockUrl('mc-app', { route: `/scan?gtin=${product.gtin}&job=${issueKey}` }),
    canAnswer: true,
    enforced: s.enforced,
    settingsUrl: mockUrl('mc-setup'),
  };
}

function changePanel(issueKey: string): ChangePanel {
  const s = S();
  const asked = s.changes.find((x) => x.key === issueKey);
  if (asked?.repeats) return { ...changePanel(asked.repeats), repeats: { requestKey: asked.repeats, url: mockUrl('mc-change', { issue: asked.repeats }) } };
  const c = asked;
  if (!c) {
    return {
      changeId: null,
      requestKey: issueKey,
      status: 'none',
      note: '',
      fields: [],
      dropped: [],
      unclear: [],
      diff: { added: [], removed: [], unknown: [] },
      impact: [],
      events: [],
    };
  }
  const now = Date.now();
  const spec = c.spec;
  const t = (f: number) => new Date(c.createdAt + f * (c.processAt - c.createdAt)).toISOString();
  const ing = INGREDIENTS.find((i) => i.id === spec.ingredientId);
  const affected = ing ? PRODUCTS.filter((p) => p.recipe.includes(ing.id)) : [];
  const fields: ClaimField[] = spec.fields.map((f) => {
    const edit = c.fieldEdits[f.path];
    const sp = spanOf(c.note, f.quote);
    // spanOf is case-insensitive; only accept exact matches as the quote check would.
    const exact = sp && c.note.slice(sp[0], sp[1]) === f.quote ? sp : null;
    return { path: f.path, label: f.label, value: edit?.value ?? f.value, quote: f.quote, span: exact, edited: edit ? { by: edit.by, at: edit.at } : undefined };
  });
  const verbs = c.outcome;
  const allEvents: { stage: string; summary: string; f: number }[] = [
    { stage: 'Received', f: 0, summary: `${c.key} came in through the portal` },
    { stage: 'Queued', f: 0.05, summary: 'Queued for reading' },
    { stage: 'Read', f: 0.45, summary: `Read ${spec.fields.length + spec.dropped.length} fields from the note` },
    {
      stage: 'Quote check',
      f: 0.55,
      summary: `${spec.fields.length} of ${spec.fields.length + spec.dropped.length} fields matched a quote in the note${spec.dropped.length ? `; ${spec.dropped.length} dropped` : ''}`,
    },
    {
      stage: 'Match',
      f: 0.7,
      summary: ing ? `${ing.itemCode} is “${ing.name}” from ${supplierName(ing.supplierId)}, used in ${affected.length} product${affected.length === 1 ? '' : 's'}` : 'No catalog item matched',
    },
    {
      stage: 'Rules',
      f: 0.8,
      summary: spec.hits.length
        ? `New: ${spec.hits.map((h) => `${allergenLabel(h.allergen).toLowerCase()} (rule ${h.ruleId})`).join(', ')}`
        : spec.unknownTerm
          ? `Unknown: “${spec.unknownTerm}” needs a breakdown`
          : spec.passReason ?? 'No allergen difference',
    },
    {
      stage: 'Impact',
      f: 0.9,
      summary: verbs ? `${verbs.held.length} print job${verbs.held.length === 1 ? '' : 's'} held, ${verbs.passed.length} passed, ${verbs.already.length} already declared` : '',
    },
    {
      stage: 'Owner',
      f: 1,
      summary: verbs?.held.length
        ? `Asked ${[...new Set(s.holds.filter((h) => h.requestKey === c.key).map((h) => h.owner.displayName))].join(', ')} on ${verbs.held.join(', ')}`
        : 'Nobody to ask: nothing is held',
    },
  ];
  let status: ChangePanel['status'];
  let stage: string | undefined;
  let visible = allEvents.filter((e) => c.createdAt + e.f * (c.processAt - c.createdAt) <= now);
  if (c.error) {
    status = 'error';
    visible = allEvents.slice(0, 2);
    visible.push({ stage: 'Read', f: 0.3, summary: 'Reading failed: the model did not answer in time. Nothing was held or passed.' });
  } else if (!c.processed) {
    status = now - c.createdAt < 0.1 * (c.processAt - c.createdAt) ? 'queued' : 'running';
    stage = visible[visible.length - 1]?.stage;
  } else if (gapsOf(c).length) {
    status = 'needs_input';
  } else if (c.outcome?.held.length) {
    status = 'held';
  } else {
    status = 'passed';
  }
  const oldAllergens = ing ? (ING_ALLERGENS[ing.id] ?? []) : [];
  const newAllergens = spec.newAllergens ?? oldAllergens;
  const added = newAllergens.filter((a) => !oldAllergens.includes(a));
  const removed = oldAllergens.filter((a) => !newAllergens.includes(a));
  const done = c.processed && !c.error;
  return {
    changeId: c.id,
    requestKey: c.key,
    status,
    stage,
    note: c.note,
    fields: done || status === 'running' ? fields : [],
    dropped: done ? spec.dropped : [],
    unclear: done ? spec.unclear : [],
    diff: done
      ? {
          added: added.map((a) => ({ allergen: a, allergenLabel: allergenLabel(a), hits: holdHitsFor(c, a) })),
          removed: removed.map((a) => ({ allergen: a, allergenLabel: allergenLabel(a) })),
          unknown: spec.unknownTerm ? [{ term: spec.unknownTerm, reason: 'Needs sub-ingredients: an ambiguous name is never treated as safe' }] : [],
        }
      : { added: [], removed: [], unknown: [] },
    impact: done
      ? affected.map((p) => {
          const job = s.jobs.find((j) => j.productId === p.id);
          const outcome: 'held' | 'passed' | 'already_declared' = job && c.outcome?.held.includes(job.key) ? 'held' : job && c.outcome?.already.includes(job.key) ? 'already_declared' : 'passed';
          return {
            product: p.name,
            gtin: p.gtin,
            line: p.line,
            labelVersion: job?.labelVersion ?? p.labelVersion,
            containsLine: job?.contains ?? p.contains,
            printJobs: job ? [{ issueKey: job.key, url: mockUrl('mc-answer', { issue: job.key }), status: job.status, outcome }] : [],
          };
        })
      : [],
    events: visible.map(({ stage: st, summary, f }) => ({ stage: st, at: t(f), summary })).filter((e) => e.summary),
    llm: done ? { model: 'Forge LLM', ms: 1180 } : undefined,
    confirmed: c.confirmed,
    gaps: done && gapsOf(c).length ? gapsOf(c) : undefined,
    handChecked: c.handChecked,
    unlabelled: done && c.unlabelled?.length ? c.unlabelled : undefined,
  };
}

function holdHitsFor(c: Change, allergen: string): RuleHit[] {
  const h = S().holds.find((x) => x.requestKey === c.key && x.allergen === allergen);
  if (h) return h.ruleHits;
  return c.spec.hits
    .filter((x) => x.allergen === allergen)
    .map((x) => ({ allergen, allergenLabel: allergenLabel(allergen), ruleId: x.ruleId, matchedText: x.matched, span: [0, 0] as [number, number], citation: x.citation }));
}

function glance(issueKey: string): GlanceView {
  const s = S();
  const job = s.jobs.find((j) => j.key === issueKey);
  const product = PRODUCTS.find((p) => p.id === job?.productId);
  if (!job || !product) return { status: 'none', text: 'Not a print job May Contain tracks', scanUrl: '' };
  const open = s.holds.filter((h) => h.issueKey === issueKey && h.state !== 'answered');
  const scanUrl = mockUrl('mc-app', { route: `/scan?gtin=${product.gtin}&job=${issueKey}` });
  if (!open.length) return { status: 'clear', text: 'No open allergen questions', scanUrl };
  const h = open[0];
  const who = h.escalated && h.backup ? `${h.owner.displayName} or ${h.backup.displayName}` : h.owner.displayName;
  const label = h.kind === 'unknown' ? 'Unknown ingredient' : h.allergenLabel.replace(/ \(.*\)/, '');
  return { status: 'held', text: `Allergen hold: ${label}${open.length > 1 ? ` (+${open.length - 1})` : ''} · ask ${who}`, scanUrl };
}

// ---------------------------------------------------------------- answers

class MockError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

function findHold(id: string): HoldDetail {
  const h = S().holds.find((x) => x.id === id);
  if (!h) throw new MockError('not_found', 'That question no longer exists.');
  return h;
}

function answer(p: { holdId: string; choice: AnswerChoice; reason?: string; containsLine?: string; ingredients?: string; precautionary?: string; laterJobs?: boolean }) {
  const s = S();
  const h = findHold(p.holdId);
  if (h.state === 'answered' || h.state === 'awaiting_label') throw new MockError('already_answered', 'This question already has an answer. Re-open it first.');
  const reason = (p.reason ?? '').trim();
  if (p.choice === 'change_label' && h.fixForm === 'emphasis') {
    // EU and UK: the fix is the ingredient list with each allergen emphasised (same rule as the backend).
    const market = s.settings.market;
    const list = (p.ingredients ?? h.proposedIngredients).trim();
    const pal = (p.precautionary ?? '').trim();
    const recipeAllergens = analyze(h.afterIngredients, { market }).allergens;
    const check = checkProposedLabelFix({ recipeAllergens, proposedContains: null, proposedPrecautionary: pal || null, proposedIngredients: list }, market);
    if (!check.ok) return { refused: { reason: check.reason, citation: check.citation }, hold: h };
    s.seq += 1;
    h.state = 'awaiting_label';
    h.labelUpdate = { issueKey: `LP-${100 + s.seq}`, url: `${SITE}/browse/LP-${100 + s.seq}`, done: false };
    h.proposedIngredients = list;
    addAnswer(h.id, 'change_label', reason || 'Emphasise the new allergen in the ingredient list.', YOU, { newIngredients: list });
    jobReleaseCheck(h.issueKey);
    save();
    mockBus.emit('hold-answered', [h.id]);
    return { hold: h };
  }
  if (p.choice === 'change_label') {
    const line = (p.containsLine ?? '').trim();
    const pal = (p.precautionary ?? '').trim();
    if (h.kind === 'allergen') {
      // Same rule as the real backend (packages/rules), so the mock shows the real wording.
      const job = s.jobs.find((j) => j.key === h.issueKey);
      const recipeAllergens = [...new Set<AllergenId>([...parseContainsLine(job?.contains ?? '', 'US'), h.allergen as AllergenId])];
      const check = checkProposedLabelFix({ recipeAllergens, proposedContains: line || null, proposedPrecautionary: pal || null }, 'US');
      if (!check.ok) return { refused: { reason: check.reason, citation: check.citation ?? CITE.fdaQa }, hold: h };
    }
    s.seq += 1;
    h.state = 'awaiting_label';
    h.labelUpdate = { issueKey: `LP-${100 + s.seq}`, url: `${SITE}/browse/LP-${100 + s.seq}`, done: false };
    h.proposedContainsLine = line || h.proposedContainsLine;
    addAnswer(h.id, 'change_label', reason || 'Declare the new allergen on the label.', YOU, { newContainsLine: line });
  } else if (p.choice === 'reject') {
    if (!reason) throw new MockError('reason_required', 'Say why the ingredient is rejected; the supplier sees this.');
    h.state = 'answered';
    addAnswer(h.id, 'reject', reason);
  } else {
    if (reason.length < 5) throw new MockError('reason_required', 'A reason is required for “Not affected”; it is kept for audit.');
    h.state = 'answered';
    addAnswer(h.id, 'not_affected', p.laterJobs ? `${reason} (also for later print jobs of this product)` : reason);
  }
  jobReleaseCheck(h.issueKey);
  save();
  mockBus.emit('hold-answered', [h.id]);
  return { hold: h };
}

function completeLabel(holdId: string) {
  const s = S();
  const h = findHold(holdId);
  if (!h.labelUpdate) throw new MockError('no_label_update', 'There is no label update for this question.');
  h.labelUpdate.done = true;
  h.state = 'answered';
  const job = s.jobs.find((j) => j.key === h.issueKey)!;
  const last = [...s.answers].reverse().find((a) => a.holdId === h.id && a.choice === 'change_label');
  job.labelVersion += 1;
  if (h.fixForm === 'emphasis') {
    job.contains = '';
    job.ingredients = parseEmphasis(last?.newIngredients || h.proposedIngredients).text;
  } else {
    job.contains = last?.newContainsLine || h.proposedContainsLine;
    job.ingredients = h.proposedIngredients;
  }
  jobReleaseCheck(h.issueKey);
  save();
  mockBus.emit('hold-answered', [h.id]);
  return { hold: h };
}

function reopen(holdId: string, reason: string) {
  const h = findHold(holdId);
  if (!reason.trim()) throw new MockError('reason_required', 'Say why the question is re-opened.');
  h.state = 'open';
  if (h.labelUpdate && !h.labelUpdate.done) h.labelUpdate = undefined;
  addAnswer(h.id, 'reopen', reason.trim());
  jobReleaseCheck(h.issueKey);
  save();
  mockBus.emit('hold-opened', [h.id]);
  return { hold: h };
}

// ---------------------------------------------------------------- dispatcher

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

type Handler = (p: Record<string, unknown>) => unknown;

// The mock world the register resolvers read: the demo when it is built, the imported rows otherwise.
const world: MockWorld = {
    ready: () => S().demoStatus === 'ready' && S().mode !== 'own',
    hasProjects: () => S().demoStatus === 'ready' || S().mode === 'own',
    you: () => YOU,
    owner: (productId) => {
      const p = PRODUCTS.find((x) => x.id === productId)!;
      const { owner, reason } = ownerFor(productId, p.line, p.labelVersion);
      return { ...owner, reason, how: p.ownerIsUser ? 'label_owner' : 'line_backup' };
    },
    jobs: () => S().jobs,
    holds: () => S().holds,
    answers: () => S().answers,
    changes: () => S().changes,
    changePanel: (key) => changePanel(key),
    sendNote: (text, supplier) => {
      const c = newChange(text, readFreeText(text, supplier));
      save();
      scheduleAdvance(mockConfig.processMs);
      return { requestKey: c.key, changeId: c.id };
    },
    fail: (code, message) => {
      throw new MockError(code, message);
    },
};

const handlers: Record<string, Handler> = {
  getStart: (): StartView => ({
    demo: demoState(),
    mode: S().mode === 'own' ? 'own' : S().demoStatus === 'none' ? 'none' : 'demo',
    counts: mockCounts(world),
    projects:
      S().demoStatus === 'ready' || S().mode === 'own'
        ? { sup: 'SC', lp: 'LP', supUrl: `${SITE}/jira/servicedesk/projects/SC/queues`, lpUrl: `${SITE}/jira/software/c/projects/LP/boards/1` }
        : undefined,
    canAdmin: params().get('admin') !== '0',
    user: YOU,
    samples: S().mode === 'own' ? [] : SAMPLE_NOTES.map(({ id, title, from, text, expect }) => ({ id, title, from, text, expect })),
    masterData: S().mode === 'own' ? 'sql' : 'assets',
    siteUrl: SITE,
    appUrls: {
      holds: mockUrl('mc-app', { route: '/holds' }),
      scan: mockUrl('mc-app', { route: '/scan' }),
      results: mockUrl('mc-app', { route: '/results' }),
      settings: mockUrl('mc-setup'),
    },
  }),
  buildDemo: () => {
    const s = S();
    if (params().get('admin') === '0') throw new MockError('forbidden', 'Only a Jira admin can build the demo.');
    if (s.mode === 'own') {
      const c = mockCounts(world);
      if (c.ingredients || c.products || c.labels || c.printJobs) throw new MockError('own_data', 'This site holds your own data, so the demo bakery is not added to it. Try the demo on another site.');
      s.mode = undefined;
      s.demoStatus = 'none';
    }
    if (s.demoStatus === 'none' || s.demoStatus === 'error') {
      s.demoStatus = 'building';
      s.buildStartedAt = Date.now();
      save();
      for (let i = 1; i <= STEPS.length; i++) scheduleAdvance(i * mockConfig.buildStepMs);
      for (let i = 1; i <= STEPS.length; i++) window.setTimeout(() => mockBus.emit('demo'), i * mockConfig.buildStepMs);
    }
    return demoState();
  },
  getDemoState: () => demoState(),
  setupOwn: () => {
    const s = S();
    if (params().get('admin') === '0') throw new MockError('not_admin', 'Setting up creates two projects and a workflow. Ask a Jira admin to click this.');
    if (s.mode !== 'own' && s.demoStatus !== 'none' && s.demoStatus !== 'error') throw new MockError('demo_present', 'The demo is on this site. Click “Keep the projects, remove the demo data” instead.');
    s.mode = 'own';
    s.demoStatus = 'building';
    s.buildStartedAt = Date.now();
    save();
    for (let i = 1; i <= OWN_STEPS.length; i++) scheduleAdvance(i * mockConfig.buildStepMs);
    for (let i = 1; i <= OWN_STEPS.length; i++) window.setTimeout(() => mockBus.emit('demo'), i * mockConfig.buildStepMs);
    return demoState();
  },
  keepProjects: () => {
    const s = S();
    if (s.demoStatus !== 'ready' || s.mode === 'own') throw new MockError('no_demo', 'There are no demo projects to keep.');
    const keep = { settings: s.settings, synonyms: s.synonyms };
    state = { ...freshState(), ...keep, settings: { ...keep.settings, backupOwners: {} }, mode: 'own', demoStatus: 'ready' };
    save();
    mockBus.emit('demo');
    return demoState();
  },
  buildFilm: () => {
    filmStartedAt = Date.now();
    return filmState();
  },
  getFilmState: () => filmState(),
  removeDemo: () => {
    const s = S();
    if (s.mode === 'own') throw new MockError('own_data', 'This site holds your own data, so May Contain will not delete its projects. Delete them in Jira if you no longer need them.');
    const refusal = removeDemoRefusal(mockImported());
    if (refusal) throw new MockError('imported_data', refusal);
    s.demoStatus = 'removing';
    s.removeStartedAt = Date.now();
    save();
    scheduleAdvance(1200);
    return demoState();
  },
  sendSupplierChange: (p) => {
    const s = S();
    if (s.demoStatus !== 'ready') throw new MockError('no_project', 'There is no Supplier changes project yet. On the Start page, click “Set up with my own data” (or build the demo) first.');
    const sampleId = p.sampleId as string | undefined;
    const sample = SAMPLE_NOTES.find((n) => n.id === sampleId);
    const text = sample?.text ?? String(p.text ?? '').trim();
    if (!text) throw new MockError('empty', 'Paste or type a supplier note first.');
    const spec = sample ? SAMPLE_SPECS[sample.id] : readFreeText(text, p.supplier as string | undefined);
    const same = s.changes.find((x) => !x.repeats && x.note === text && (!x.processed || s.holds.some((h) => h.requestKey === x.key && h.state !== 'answered') || Date.now() - x.createdAt < 10 * MIN));
    const c = newChange(text, spec);
    if (same) Object.assign(c, { repeats: same.key, processed: true });
    save();
    scheduleAdvance(mockConfig.processMs);
    return { requestKey: c.key, requestUrl: mockUrl('mc-change', { issue: c.key }), changeId: c.id };
  },
  listHolds: (p) => holdList(p as Parameters<typeof holdList>[0]),
  getRealtimeToken: () => ({ channel: 'mc-holds', token: 'mock-token' }),
  getAnswerPanel: (p) => answerPanel(String(p.issueKey)),
  answerHold: (p) => answer(p as unknown as Parameters<typeof answer>[0]),
  linkPrintJob: (p) => linkPrintJob(String(p.issueKey), String(p.productId)),
  completeLabelUpdate: (p) => completeLabel(String(p.holdId)),
  reopenHold: (p) => reopen(String(p.holdId), String(p.reason ?? '')),
  getChangePanel: (p) => changePanel(String(p.issueKey)),
  confirmExtraction: (p) => {
    const c = S().changes.find((x) => x.id === p.changeId);
    if (!c) throw new MockError('not_found', 'Unknown change.');
    c.confirmed = { by: YOU.displayName, at: new Date().toISOString() };
    save();
    return { ok: true };
  },
  fixField: (p) => {
    const c = S().changes.find((x) => x.id === p.changeId);
    if (!c) throw new MockError('not_found', 'Unknown change.');
    c.fieldEdits[String(p.path)] = { value: String(p.value), by: YOU.displayName, at: new Date().toISOString() };
    save();
    return changePanel(c.key);
  },
  addNoteText: (p) => {
    const c = S().changes.find((x) => x.id === p.changeId);
    if (!c) throw new MockError('not_found', 'Unknown change.');
    const text = String(p.text ?? '').trim();
    if (text.length < 3) throw new MockError('empty', 'Paste the text first.');
    c.note = `${c.note.split('\n\n--- Added by hand ---\n')[0]}\n\n--- Added by hand ---\n${text}`;
    c.unread = undefined;
    if (c.spec.needsInput) c.spec = readFreeText(c.note);
    c.processed = false;
    c.createdAt = Date.now();
    c.processAt = c.createdAt + mockConfig.processMs;
    save();
    scheduleAdvance(mockConfig.processMs);
    return { ok: true };
  },
  checkedByHand: (p) => {
    const c = S().changes.find((x) => x.id === p.changeId);
    if (!c) throw new MockError('not_found', 'Unknown change.');
    const reason = String(p.reason ?? '').trim();
    if (reason.length < 5) throw new MockError('reason_required', 'Say what you checked; it is kept for audit.');
    c.handChecked = { by: YOU.displayName, at: new Date().toISOString(), reason };
    save();
    return { ok: true };
  },
  retryChange: (p) => {
    const c = S().changes.find((x) => x.id === p.changeId);
    if (!c) throw new MockError('not_found', 'Unknown change.');
    c.error = false;
    c.processed = false;
    c.createdAt = Date.now();
    c.processAt = c.createdAt + mockConfig.processMs;
    save();
    scheduleAdvance(mockConfig.processMs);
    return { ok: true };
  },
  getGlance: (p) => glance(String(p.issueKey)),
  lookupGtin: (p): GtinLookup | null => {
    const s = S();
    const product = PRODUCTS.find((x) => x.gtin === String(p.gtin));
    if (!product) return null;
    const job = s.jobs.find((j) => j.productId === product.id);
    const open = s.holds.filter((h) => h.gtin === product.gtin && h.state !== 'answered');
    const printed = job?.ingredients ?? printedIngredients(product);
    const contains = job?.contains ?? product.contains;
    return {
      product: product.name,
      gtin: product.gtin,
      line: product.line,
      labelVersion: job?.labelVersion ?? product.labelVersion,
      printedIngredients: printed,
      printedContains: contains,
      recipeText: open[0]?.afterIngredients ?? printed,
      declared: Object.keys(DECLARED_BY).filter((a) => mentions(contains, DECLARED_BY[a])),
      openChanges: open.map((h) => ({ allergen: h.allergen, requestKey: h.requestKey, issueKey: h.issueKey })),
    };
  },
  savePacketCheck: () => {
    const s = S();
    s.seq += 1;
    save();
    return { id: `PC-${s.seq}` };
  },
  getResults: () => mockResults(),
  rerunOnSite: async () => {
    const s = S();
    return mockRerun(
      PRODUCTS.map((p) => {
        const job = s.jobs.find((j) => j.productId === p.id);
        return { ingredients: job?.ingredients ?? printedIngredients(p), containsLine: job?.contains ?? p.contains };
      }),
      s.settings.declareRefinedOils,
    );
  },
  getSettings: () => ({ ...S().settings, lines: mockLines(world) }),
  findPeople: (p) => {
    const q = String(p.query ?? '').trim().toLowerCase();
    if (q.length < 2) return [];
    return PEOPLE.filter((x) => x.displayName.toLowerCase().includes(q)).slice(0, 8);
  },
  saveSettings: (p) => {
    const s = S();
    const next = p as unknown as Settings;
    if (!Number.isFinite(next.escalationMinutes) || next.escalationMinutes < 5) throw new MockError('invalid', 'Escalation must be at least 5 minutes.');
    s.settings = { ...next, names: s.settings.names };
    save();
    return s.settings;
  },
  listSynonyms: () => S().synonyms,
  addSynonym: (p) => {
    const s = S();
    const term = String(p.term ?? '').trim().toLowerCase();
    if (!term) throw new MockError('invalid', 'Type a term.');
    if (s.synonyms.some((x) => x.term === term && x.allergen === p.allergen)) throw new MockError('duplicate', `“${term}” is already in the table.`);
    s.seq += 1;
    const syn: Synonym = { id: `syn-${s.seq}`, allergen: String(p.allergen), term, addedBy: YOU.displayName, addedAt: new Date().toISOString() };
    s.synonyms.push(syn);
    save();
    return syn;
  },
  removeSynonym: (p) => {
    const s = S();
    s.synonyms = s.synonyms.filter((x) => x.id !== p.id);
    save();
    return { ok: true };
  },
  runSelfTests: async () => {
    await delay(mockConfig.latency * 4);
    return {
      checks: [
        { id: 'sql', label: 'Forge SQL', state: 'ok', detail: 'Reachable; 9 tables, migrations at version 4' },
        { id: 'assets', label: 'Assets', state: 'ok', detail: 'Schema “May Contain” found: 5 object types, 75 objects' },
        { id: 'tgraph', label: 'Teamwork Graph', state: 'warn', detail: 'Reachable. No Confluence on this site, so “recent contributor” uses Jira history only' },
        { id: 'validator', label: 'Send to print validator', state: 'ok', detail: 'Active on the Label print workflow' },
        { id: 'llm', label: 'Forge LLM', state: 'ok', detail: 'Answered a test note in 1.1 s; quote check passed' },
      ],
    };
  },
};

Object.assign(handlers, registerHandlers(world));

export async function mockInvoke(name: string, payload: Record<string, unknown> = {}): Promise<Result<unknown>> {
  if (mockConfig.latency) await delay(mockConfig.latency);
  const h = handlers[name];
  if (!h) return { ok: false, error: { code: 'unknown_resolver', message: `No resolver named ${name}` } };
  try {
    advance();
    const data = await h(payload);
    save();
    return { ok: true, data };
  } catch (e) {
    const err = e as MockError;
    return { ok: false, error: { code: err.code ?? 'error', message: err.message } };
  }
}

export type { Surface };
