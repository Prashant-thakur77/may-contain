// Answering a hold with "Change the label", per market: a Contains line in the US, Canada and ANZ; the
// ingredient list with every allergen emphasised in the EU and UK. Site synonyms count everywhere.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const db = vi.hoisted(() => ({
  holds: new Map<string, any>(),
  answers: [] as any[],
  audits: [] as any[],
  labels: [] as any[],
  settled: [] as string[][],
  synonyms: [] as { allergen: string; term: string }[],
  market: 'US',
}));
const jira = vi.hoisted(() => ({ labelUpdates: [] as any[], comments: [] as string[] }));

vi.mock('../src/db/repo', async () => {
  const real = await vi.importActual<any>('../src/db/repo');
  return {
    safeJson: real.safeJson,
    hold: async (id: string) => db.holds.get(id) ?? null,
    holdsForChange: async (id: string) => [...db.holds.values()].filter((h) => h.change_id === id),
    holdsForIssue: async (k: string) => [...db.holds.values()].filter((h) => h.issue_key === k),
    insertAudit: async (kind: string, account: string, payload: unknown) => void db.audits.push({ kind, account, payload }),
    insertAnswer: async (a: any) => void db.answers.push(a),
    answersForHolds: async (ids: string[]) => db.answers.filter((a) => ids.includes(a.hold_id)),
    updateHold: async (id: string, f: any) => void Object.assign(db.holds.get(id), f.state ? { state: f.state } : {}),
    product: async (id: string) => ({ id, name: 'Harvest Crunch Cookies', gtin: '0', line: 'Cookies' }),
    printJob: async () => null,
    setPrintJob: async () => undefined,
    settlePending: async (change: string, product: string, allergen?: string) => void db.settled.push([change, product, allergen ?? '*']),
    unsettlePending: async () => undefined,
    currentLabel: async (productId: string) => ({ id: 'lbl-harvest-v3', product_id: productId, version: 3, ingredients_text: 'old', contains_line: 'CONTAINS: WHEAT, MILK.', pal_line: '', status: 'current' }),
    upsertLabel: async (l: any) => void db.labels.push(l),
    setLabelStatus: async () => undefined,
    ingredient: async () => null,
  };
});
vi.mock('../src/db/sql', () => ({ migrate: async () => [], newId: (p: string) => `${p}-1`, fromSqlDate: (s: string) => s, toSqlDate: () => '' }));
vi.mock('../src/jira/holds', () => ({
  syncHoldProperty: async () => ({ open: 0 }),
  transitionTo: async () => true,
  comment: async (_k: string, ...lines: string[]) => void jira.comments.push(lines.join(' ')),
  publicReply: async () => true,
  createLabelUpdate: async (o: any) => (jira.labelUpdates.push(o), 'LP-50'),
  isJiraAdmin: async () => false,
  person: async (id: string) => ({ accountId: id, displayName: id ? `Person ${id}` : 'Nobody yet' }),
  adf: () => ({}),
  isDone: async () => false,
}));
vi.mock('../src/jira/client', () => ({ jira: async () => ({}), jiraStatus: async () => ({ status: 200 }), enc: encodeURIComponent }));
vi.mock('../src/demo/manifest', () => ({ loadManifest: async () => ({ mode: 'own', issues: [], lp: { projectId: '1', labelUpdateTypeId: '2' } }), saveManifest: async () => undefined }));
vi.mock('../src/demo/jiraSetup', () => ({ validatorAttached: async () => true }));
vi.mock('../src/pipeline/process', () => ({ intake: vi.fn(), changeQueue: () => ({ push: vi.fn() }), siteUrl: async () => 'https://site.example' }));
vi.mock('../src/realtime', () => ({ publish: async () => undefined, HOLDS_CHANNEL: 'mc-holds' }));
vi.mock('../src/settings', () => ({
  getSettings: async () => ({ market: db.market, declareRefinedOils: false, escalationMinutes: 240, backupOwners: {}, defaultBackup: '', trustedSupplierDomains: [] }),
  ruleOptions: async () => ({ market: db.market, declareRefinedOils: false, customSynonyms: db.synonyms }),
}));

const { answerHold, completeLabelUpdate } = await import('../src/answers');
const { formatContainsLine, analyze } = await import('@may-contain/rules');

const RECIPE = 'INGREDIENTS: ENRICHED WHEAT FLOUR, BUTTER (CREAM, SALT), ROASTED PEANUTS (PEANUTS, SALT).';
const OWNER = 'owner-1';

/** A hold as the pipeline stores it. `evidence` overrides fields (old EU holds carry the note as the "line"). */
function addHold(market: string, evidence: Record<string, unknown> = {}, recipeAfter = RECIPE) {
  const allergens = analyze(recipeAfter, { market: market as any, customSynonyms: db.synonyms as any }).allergens;
  const ev = { recipeAfter, proposedContainsLine: formatContainsLine(allergens, market as any).line ?? formatContainsLine([], market as any).note, requestKey: 'SUP-1', summary: 'soy nuts → peanuts', ...evidence };
  const h = { id: 'hold-1', change_id: 'chg-1', issue_key: 'LP-1', product_id: 'prd-harvest', allergen: 'peanut', kind: 'allergen', market, evidence_json: JSON.stringify(ev), owner_account: OWNER, owner_reason: 'Owner of the label', backup_account: null, state: 'open', label_update_key: null, opened_at: '2026-12-15 10:00:00' };
  db.holds.set(h.id, h);
  return h;
}

beforeEach(() => {
  db.holds.clear();
  db.answers = [];
  db.audits = [];
  db.labels = [];
  db.settled = [];
  db.synonyms = [];
  jira.labelUpdates = [];
  jira.comments = [];
});

describe('Change the label in the EU and UK: emphasis in the ingredient list', () => {
  it.each(['EU', 'UK'])('%s: the panel proposes the emphasised list, and submitting it is accepted', async (market) => {
    db.market = market;
    addHold(market);
    const res = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label' });
    expect(res.refused).toBeUndefined();
    const a = db.answers[0];
    expect(a.new_contains_line).toBeNull();
    expect(a.new_ingredients).toContain('**PEANUTS**');
    expect(a.new_ingredients).toContain('**WHEAT FLOUR**');
    expect(jira.labelUpdates[0]).toMatchObject({ emphasis: true, containsLine: '' });
    expect(jira.labelUpdates[0].ingredients).toBe(a.new_ingredients);
    expect(res.hold).toMatchObject({ fixForm: 'emphasis', proposedContainsLine: '' });
  });

  it('an old EU hold that stored the emphasis note as its "line" is accepted too (the list is rebuilt)', async () => {
    db.market = 'EU';
    addHold('EU', { proposedContainsLine: formatContainsLine([], 'EU').note, proposedIngredients: undefined });
    const res = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label' });
    expect(res.refused).toBeUndefined();
    expect(db.answers[0].new_ingredients).toContain('**PEANUTS**');
  });

  it('the edited list is what is checked: an allergen left without emphasis is refused, naming the words', async () => {
    db.market = 'EU';
    addHold('EU');
    const res = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label', ingredients: 'INGREDIENTS: ENRICHED **WHEAT FLOUR**, **BUTTER** (**CREAM**, SALT), ROASTED PEANUTS (PEANUTS, SALT).' });
    expect(res.refused?.reason).toMatch(/not emphasised/);
    expect(res.refused?.reason).toMatch(/PEANUTS/);
    expect(db.answers).toEqual([]);
    expect(db.audits[0]).toMatchObject({ kind: 'refused_fix' });
  });

  it('"may contain" for a recipe allergen is still refused', async () => {
    db.market = 'UK';
    addHold('UK');
    const res = await answerHold(OWNER, {
      holdId: 'hold-1',
      choice: 'change_label',
      ingredients: 'INGREDIENTS: ENRICHED **WHEAT FLOUR**, **BUTTER** (**CREAM**, SALT), ROASTED NUTS (SALT).',
      precautionary: 'May contain peanuts',
    });
    expect(res.refused?.reason).toMatch(/precautionary/);
  });

  it('finishing the label update makes a label version with the plain list and no Contains line', async () => {
    db.market = 'EU';
    addHold('EU');
    await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label' });
    db.holds.get('hold-1').label_update_key = 'LP-50';
    await completeLabelUpdate(OWNER, 'hold-1');
    expect(db.labels[0].contains_line).toBe('');
    expect(db.labels[0].ingredients_text).toBe(RECIPE);
    expect(jira.comments.at(-1)).toMatch(/allergens emphasised/);
  });
});

describe('Change the label with a Contains line (US, CA, ANZ): unchanged', () => {
  it.each(['US', 'CA', 'ANZ'])('%s: the proposed Contains line is accepted', async (market) => {
    db.market = market;
    addHold(market);
    const res = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label' });
    expect(res.refused).toBeUndefined();
    expect(db.answers[0].new_contains_line).toMatch(/peanut/i);
    expect(db.answers[0].new_ingredients).toBeNull();
    expect(res.hold).toMatchObject({ fixForm: 'contains_line' });
  });

  it.each(['US', 'CA', 'ANZ'])('%s: "may contain" only is refused', async (market) => {
    db.market = market;
    addHold(market);
    const line = formatContainsLine(['wheat', 'milk'], market as any).line!;
    const res = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label', containsLine: line, precautionary: 'May contain peanuts' });
    expect(res.refused?.reason).toMatch(/precautionary/);
  });

  it('US: completing the update writes the Contains line as before', async () => {
    db.market = 'US';
    addHold('US');
    await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label' });
    await completeLabelUpdate(OWNER, 'hold-1');
    expect(db.labels[0].contains_line).toBe(`${db.answers[0].new_contains_line.toUpperCase()}.`);
    expect(db.labels[0].contains_line).toMatch(/^CONTAINS: .*PEANUT/);
  });
});

describe('site synonyms (Settings → custom synonyms) count in a label fix', () => {
  const recipe = 'INGREDIENTS: SUGAR, MARLO PASTE.';

  it('US: an allergen found only through a site synonym must be on the new Contains line', async () => {
    db.market = 'US';
    db.synonyms = [{ allergen: 'peanut', term: 'marlo paste' }];
    addHold('US', { proposedContainsLine: 'Contains: Peanut' }, recipe);
    const wrong = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label', containsLine: 'Contains: Milk' });
    expect(wrong.refused?.reason).toMatch(/Peanut/);
    const right = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label', containsLine: 'Contains: Peanut' });
    expect(right.refused).toBeUndefined();
  });

  it('EU: the proposed list emphasises the synonym, and leaving it plain is refused', async () => {
    db.market = 'EU';
    db.synonyms = [{ allergen: 'peanut', term: 'marlo paste' }];
    addHold('EU', { proposedIngredients: undefined }, recipe);
    const plain = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label', ingredients: recipe });
    expect(plain.refused?.reason).toMatch(/not emphasised/);
    const ok = await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label' });
    expect(ok.refused).toBeUndefined();
    expect(db.answers[0].new_ingredients).toContain('**MARLO PASTE**');
  });
});

describe('what an answer means for later print jobs of the product', () => {
  beforeEach(() => void (db.market = 'US'));
  it('"Not affected" is about this job only, unless the person says it covers later jobs', async () => {
    addHold('US');
    await answerHold(OWNER, { holdId: 'hold-1', choice: 'not_affected', reason: 'Old stock' });
    expect(db.settled).toEqual([]);
    addHold('US');
    await answerHold(OWNER, { holdId: 'hold-1', choice: 'not_affected', reason: 'Wrong item', laterJobs: true });
    expect(db.settled).toEqual([['chg-1', 'prd-harvest', 'peanut']]);
    expect(db.answers.at(-1).reason).toBe('Wrong item (also for later print jobs of this product)');
  });
  it('rejecting the ingredient, or finishing the new label, settles the change for the product', async () => {
    addHold('US');
    await answerHold(OWNER, { holdId: 'hold-1', choice: 'reject', reason: 'Keep the soy nuts' });
    expect(db.settled).toEqual([['chg-1', 'prd-harvest', '*']]);
    db.settled = [];
    addHold('US');
    await answerHold(OWNER, { holdId: 'hold-1', choice: 'change_label' });
    expect(db.settled).toEqual([]);
    await completeLabelUpdate(OWNER, 'hold-1');
    expect(db.settled).toEqual([['chg-1', 'prd-harvest', '*']]);
  });
});
