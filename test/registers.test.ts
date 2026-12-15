// The coordinator's registers on the Hartwell demo data, exactly as "Build demo" writes it.
import { describe, expect, it } from 'vitest';
import { allergenMatrix, keepPal, labelCheck, labelCheckCsv, matrixCsv, palRegister, printedStyle, questionnaire, questionnaireCsv, statementRegister, toCsv, whatIf, NOT_A_CLAIM, auditCsv, auditDetail, AUDIT_NOTE, reconfirmationText } from '../src/shared/registers';
import { demoSiteData } from '../src/shared/demoSiteData';
import { PRODUCTS } from '../src/shared/catalog';

const TODAY = '2026-12-15';
const data = () => demoSiteData(TODAY);
const row = (name: string) => labelCheck(data()).rows.find((r) => r.product === name)!;

describe('label check on the demo', () => {
  it('finds exactly the seeded problems and leaves the print-job products green', () => {
    const v = labelCheck(data());
    expect(v.counts).toEqual({ red: 2, amber: 3, green: 7 });
    for (const p of PRODUCTS.filter((x) => x.printJob)) expect(row(p.name).status).toBe('green');
  });

  it('Ginger Snaps: egg is an ingredient but only in "may contain", with the matched word, its ingredient and the rule', () => {
    const r = row('Ginger Snaps');
    expect(r.status).toBe('red');
    const f = r.findings.find((x) => x.kind === 'pal_only')!;
    expect(f.allergenLabel).toBe('Egg');
    expect(f.matched).toEqual([{ words: 'EGGS', ingredient: 'Whole eggs (TAR-370, Tarrow Dairy)' }]);
    expect(f.ruleId).toBe('pal.ingredient_only');
    expect(r.proposedContainsLine).toBe('Contains: Wheat, Egg');
  });

  it('Oat & Raisin: soy declared but not in the recipe is amber, and its precautionary line has a reason', () => {
    const r = row('Oat & Raisin Cookies');
    expect(r.status).toBe('amber');
    expect(r.findings.map((f) => f.kind)).toEqual(['not_in_recipe']);
    expect(r.proposedContainsLine).toBe('Contains: Wheat, Milk');
  });

  it('Cheddar Rounds: natural flavor needs a breakdown and names the ingredient it sits in', () => {
    const r = row('Cheddar Rounds');
    expect(r.status).toBe('amber');
    const f = r.findings.find((x) => x.kind === 'unknown')!;
    expect(f.matched[0]!.ingredient).toMatch(/Cheddar cheese powder \(TAR-350/);
  });

  it('Cocoa Crunch Bars: a gluten-free claim with barley malt is red and mentions the 20 ppm test', () => {
    const r = row('Cocoa Crunch Bars');
    expect(r.status).toBe('red');
    expect(r.findings.find((f) => f.kind === 'gluten_free_source')!.message).toMatch(/20 ppm/);
  });

  it('Maple Pecan Bars: a precautionary line with no recorded reason is amber', () => {
    expect(row('Maple Pecan Bars').findings.map((f) => f.kind)).toEqual(['pal_no_reason']);
  });

  it('a recipe change after a supplier note turns a label red', () => {
    const d = data();
    d.ingredients.find((i) => i.id === 'ing-soynuts')!.labelText = 'ROASTED PEANUTS (PEANUTS, SALT)';
    const v = labelCheck(d);
    const r = v.rows.find((x) => x.product === 'Honey Oat Bars')!;
    expect(r.status).toBe('red');
    expect(r.findings.find((f) => f.kind === 'missing')!.allergen).toBe('peanut');
  });

  it('writes a CSV row per finding', () => {
    const csv = labelCheckCsv(labelCheck(data()));
    expect(csv.split('\r\n')[0]).toMatch(/^Product,GTIN,Line/);
    expect(csv).toContain('Ginger Snaps');
  });

  it('keeps an unrelated precautionary line and drops one that names a recipe allergen', () => {
    expect(keepPal('MAY CONTAIN EGG.', ['wheat', 'egg'], 'US')).toBe('');
    expect(keepPal('MADE ON SHARED EQUIPMENT THAT ALSO PROCESSES PECANS.', ['wheat', 'milk'], 'US')).toMatch(/PECANS/);
    expect(printedStyle('Contains: Wheat, Egg')).toBe('CONTAINS: WHEAT, EGG.');
  });
});

describe('PAL register', () => {
  it('lists each precautionary line and claim with its reason and status', () => {
    const v = palRegister(data());
    const by = Object.fromEntries(v.rows.map((r) => [r.product, r]));
    expect(by['Ginger Snaps']!.status).toBe('red');
    expect(by['Maple Pecan Bars']!.status).toBe('amber');
    expect(by['Oat & Raisin Cookies']!.status).toBe('green');
    expect(by['Oat & Raisin Cookies']!.reason).toMatch(/oven line 2/);
    expect(by['Cocoa Crunch Bars']!.claims).toBe('GLUTEN-FREE');
    expect(v.withoutPal).toContain('Harvest Crunch Cookies');
  });
});

describe('allergen matrix and questionnaire', () => {
  it('shows why each cell is filled, "?" for a vague ingredient and "may contain" from the label', () => {
    const m = allergenMatrix(data());
    expect(m.allergens.map((a) => a.id)).toEqual(['milk', 'egg', 'fish', 'crustacean', 'tree_nut', 'peanut', 'wheat', 'soy', 'sesame']);
    const butter = m.ingredients.find((i) => i.id === 'ing-butter')!;
    expect(butter.cells.milk!.state).toBe('contains');
    expect(butter.cells.milk!.why.map((w) => `${w.words} ${w.ruleId}`)).toEqual(['BUTTER milk.derived.butter', 'CREAM milk.derived.cream']);
    const cheddar = m.ingredients.find((i) => i.id === 'ing-cheddar')!;
    expect(cheddar.cells.egg!.state).toBe('unknown');
    expect(cheddar.cells.milk!.state).toBe('contains');
    const maple = m.products.find((p) => p.name === 'Maple Pecan Bars')!;
    expect(maple.cells.peanut).toMatchObject({ state: 'may_contain', note: 'No reason on record' });
    const harvest = m.products.find((p) => p.name === 'Harvest Crunch Cookies')!;
    expect(harvest.cells.soy!.why.map((w) => w.ingredient)).toContain('Roasted soy nuts (CAL-441, Calder Ingredients)');
  });

  it('filters by line and supplier', () => {
    const m = allergenMatrix(data(), { line: 'Bars' });
    expect(new Set(m.products.map((p) => p.line))).toEqual(new Set(['Bars']));
    const s = allergenMatrix(data(), { supplier: 'Calder Ingredients' });
    expect(s.ingredients.every((i) => i.supplier === 'Calder Ingredients')).toBe(true);
    expect(s.products.map((p) => p.name)).toContain('Harvest Crunch Cookies');
    expect(matrixCsv(m, 'products').split('\r\n')[0]).toContain('Tree nuts');
  });

  it('answers a customer questionnaire per allergen and says "not in recipe" is not a free-from claim', () => {
    const q = questionnaire(data(), 'prd-maple')!;
    const by = Object.fromEntries(q.rows.map((r) => [r.allergen, r]));
    expect(by.tree_nut!.answer).toBe('Contains');
    expect(by.tree_nut!.evidence).toMatch(/PECANS in Pecan pieces/);
    expect(by.peanut!.answer).toBe('May contain');
    expect(by.sesame!.answer).toBe('Not in recipe');
    expect(q.note).toBe(NOT_A_CLAIM);
    expect(questionnaire(data(), 'prd-cheddar')!.rows.find((r) => r.allergen === 'egg')!.answer).toBe('Ask the supplier');
    expect(questionnaireCsv(q)).toContain('not a ""free-from"" claim');
  });
});

describe('what-if substitution', () => {
  it('previews peanuts in CAL-441 without changing anything', () => {
    const d = data();
    const before = JSON.stringify(d);
    const v = whatIf(d, 'ing-soynuts', 'Roasted peanuts, salt', 'Roasted peanuts')!;
    expect(v.ingredient.after).toBe('ROASTED PEANUTS (ROASTED PEANUTS, SALT)');
    expect(JSON.stringify(d)).toBe(before);
    expect(v.added.map((a) => a.id)).toEqual(['peanut']);
    expect(v.removed.map((a) => a.id)).toEqual(['soy']);
    const changing = v.products.filter((p) => p.changesLabel).map((p) => p.product);
    expect(changing.sort()).toEqual(['Harvest Crunch Cookies', 'Honey Oat Bars']);
    expect(v.products.find((p) => p.product === 'Harvest Crunch Cookies')!.proposedContainsLine).toBe('Contains: Wheat, Milk, Soy, Peanut');
    expect(v.note).toMatch(/nothing is held/i);
  });

  it('says which labels lack the allergen when the recipe on file already has it', () => {
    const d = data();
    d.ingredients.find((i) => i.id === 'ing-soynuts')!.labelText = 'ROASTED PEANUTS (PEANUTS, SALT)';
    const harvest = d.products.find((p) => p.name === 'Harvest Crunch Cookies')!;
    d.labels.find((l) => l.productId === harvest.id)!.containsLine = 'CONTAINS: WHEAT, MILK, SOY, PEANUT.';
    const v = whatIf(d, 'ing-soynuts', 'Roasted peanuts, salt')!;
    expect(v.added).toEqual([]);
    expect(v.summary).toBe(`The recipe on file already has peanut from Roasted soy nuts, but 1 of the 2 product labels using it does not declare it.`);
    expect(v.products.filter((p) => p.newAllergens.length).map((p) => p.product)).toEqual(['Honey Oat Bars']);
  });

  it('lists vague parts as questions for the supplier', () => {
    const v = whatIf(data(), 'ing-seasoning44', 'salt, onion powder, natural flavour')!;
    expect(v.unknowns.map((u) => u.term.toLowerCase())).toEqual(['natural flavour']);
    expect(v.unknowns[0]!.why).toMatch(/Ask Ostrander Seasonings/);
  });
});

describe('statement register', () => {
  it('sorts overdue first and counts each state', () => {
    const v = statementRegister(data(), TODAY);
    expect(v.rows[0]!.itemCode).toBe('TAR-350');
    expect(v.rows[0]!.status).toBe('overdue');
    expect(v.rows[0]!.daysLeft).toBe(-15);
    expect(v.counts).toMatchObject({ overdue: 1, due_soon: 1, no_date: 1 });
  });

  it('shows a request as requested until it is reconfirmed', () => {
    const d = data();
    const s = d.statements.find((x) => x.ingredientId === 'ing-cheddar')!;
    Object.assign(s, { requestKey: 'SUP-9', requestedAt: '2026-12-15T09:00:00Z' });
    expect(statementRegister(d, TODAY).rows.find((r) => r.itemCode === 'TAR-350')!.status).toBe('requested');
    Object.assign(s, { reconfirmedAt: '2026-12-16T09:00:00Z', reviewBy: '2027-12-16' });
    expect(statementRegister(d, TODAY).rows.find((r) => r.itemCode === 'TAR-350')!.status).toBe('current');
  });
});

describe('reconfirmation request', () => {
  it('quotes the statement on file and asks for the current one, without claiming to verify', () => {
    const ing = data().ingredients.find((i) => i.itemCode === 'TAR-350')!;
    const t = reconfirmationText(ing, { statementDate: '2025-11-30' });
    expect(t.summary).toBe('Please reconfirm the allergen statement for TAR-350 Cheddar cheese powder');
    expect(t.body.join(' ')).toContain(`Statement on file: ${ing.statement}`);
    expect(t.body.join(' ')).toContain('statement on file from 2025-11-30');
    expect(t.body.join(' ')).not.toMatch(/verif|compliant|guarantee/i);
  });
});

describe('CSV', () => {
  it('quotes commas and quotes, and neutralises formula cells', () => {
    expect(toCsv(['a', 'b'], [['x, y', 'say "hi"'], ['=1+1', '-2']])).toBe('a,b\r\n"x, y","say ""hi"""\r\n\'=1+1,\'-2\r\n');
  });
});

describe('audit record', () => {
  const view = {
    from: '2026-12-01',
    to: '2026-12-15',
    generatedAt: '2026-12-15T10:00:00Z',
    note: AUDIT_NOTE,
    changes: [
      {
        requestKey: 'SC-1', receivedAt: '2026-12-15T09:00:00Z', status: 'held', supplier: 'Calder Ingredients', summary: 'Adds peanut',
        fields: [{ label: 'New ingredient', value: 'roasted peanuts', quote: 'roasted peanuts' }],
        rules: [{ allergen: 'Peanut', words: 'PEANUTS', ruleId: 'peanut.name.peanut', source: 'FDA' }],
        holds: [{ issueKey: 'LP-1', product: 'Harvest Crunch Cookies', allergen: 'Peanut', owner: 'Jordan Reyes', openedAt: '2026-12-15T09:01:00Z', answers: [{ by: 'Jordan Reyes', at: '2026-12-15T09:05:00Z', choice: 'change_label', reason: 'Declare it', containsLine: 'Contains: Wheat, Peanut' }], labelUpdate: 'LP-9', releasedAt: '2026-12-15T09:30:00Z', state: 'answered' }],
      },
      { requestKey: 'SC-2', receivedAt: '2026-12-15T09:10:00Z', status: 'passed', supplier: 'Calder', summary: 'No allergen change', fields: [], rules: [], holds: [], passReason: 'No allergen change' },
    ],
    other: [{ at: '2026-12-15T09:20:00Z', kind: 'pal_register', by: 'Jordan Reyes', detail: 'Maple Pecan Bars: reason "shared line"' }],
  };

  it('writes one row per answer, pass and decision, every row the same width', () => {
    const lines = auditCsv(view).trim().split('\r\n');
    expect(lines).toHaveLength(5); // header, the answer, the pass, the decision, the note
    expect(lines[1]).toContain('[quote: ""roasted peanuts""]');
    expect(lines[1]).toContain('peanut.name.peanut');
    expect(lines[1]).toContain('Change the label');
    expect(lines[1]).toContain('LP-9');
    expect(lines[2]).toContain('No allergen change');
    expect(lines[3]).toContain('Precautionary line reason recorded');
    expect(lines[4]).toContain('A record of each change and decision for your auditor');
    const width = (l: string) => l.replace(/"(?:[^"]|"")*"/g, 'x').split(',').length;
    for (const l of lines) expect(width(l)).toBe(20);
  });

  it('describes each decision in words and never claims more than it checks', () => {
    expect(auditDetail('refused_fix', { contains: 'CONTAINS: WHEAT', precautionary: 'MAY CONTAIN PEANUTS', reason: 'Peanut is in the recipe' })).toBe('Contains "CONTAINS: WHEAT", precautionary "MAY CONTAIN PEANUTS": Peanut is in the recipe');
    expect(auditDetail('label_fix_done', { issueKey: 'LP-9', containsLine: 'CONTAINS: WHEAT, EGG.' })).toBe('LP-9: new Contains line CONTAINS: WHEAT, EGG.');
    expect(AUDIT_NOTE).not.toMatch(/compliant|audit-ready|guarantee|BRCGS|FSMA/i);
  });
});
