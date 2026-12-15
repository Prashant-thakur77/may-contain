// Eval 7: why undeclared-allergen recalls happen.
// Reads every openFDA food enforcement record whose reason for recall says "undeclared"
// (saved by eval/eval7_fetch.ts), groups them into recall events, and sorts each event by:
//   - what was undeclared: allergens named by the May Contain rule table (US market), or only
//     colours, sulfites and other non-allergen substances, or "an allergen" with no name;
//   - the root cause the reason text states, found by the plain phrase rules below, each with the
//     words that matched, so every call can be checked by reading the record;
//   - how it was found (supplier notice, sampling, a reaction or complaint), when the text says.
// Then it maps each cause to the May Contain check that is built to look for it, or to none.
// A hand-labelled sample (eval/data/eval7_audit.json) measures how often the cause rules agree with
// a person reading the same text.
//   npx vite-node -c eval/vite.eval.config.ts eval/eval7_recall_study.ts
// Output: eval/results/eval7_recall_study.json and eval/results/eval7_recall_study.md
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, ALLERGENS, RULES_VERSION, type AllergenId } from '@may-contain/rules';

const here = dirname(fileURLToPath(import.meta.url));

export type Cause = 'supplier' | 'recipe_change' | 'label_omission' | 'packaging_mixup' | 'cross_contact' | 'unstated';
type Found = 'supplier_notice' | 'inspection_or_sampling' | 'reaction_or_complaint' | 'unstated';
type What = 'allergen' | 'allergen_unnamed' | 'non_allergen_only';

// Order matters: the first cause whose phrase matches wins. Supplier comes first because a
// supplier's own recall is the cause even when the text also says "mislabeled".
export const CAUSE_RULES: { cause: Cause; re: RegExp }[] = [
  { cause: 'supplier', re: /\b(?:suppliers?|supplier's|vendors?|vendor's|co-?packer|co-?manufacturer|raw material|ingredient supplied|supplied ingredient|purchased (?:from|ingredient)|received from|provided by (?:a|the|their|its)|ingredient (?:was|were|that was|that were) (?:recalled|subject to a recall)|upstream recall|recall (?:by|from|initiated by) (?:the|their|its|a) (?:manufacturer|firm|company|supplier)|due to (?:an?|the) (?:ingredient|supplier) recall)\b/i },
  { cause: 'recipe_change', re: /\b(?:reformulat\w*|formula(?:tion)? (?:was )?chang\w*|recipe (?:was )?chang\w*|changed (?:the |its |their )?(?:formula\w*|recipe|ingredients?)|ingredient chang\w*|new (?:formula\w*|recipe)|substitut\w*|label(?:s|ing)? (?:was |were )?not (?:been )?updated|did not update)\b/i },
  { cause: 'packaging_mixup', re: /\b(?:packaged in(?:to)? (?:the )?(?:wrong|incorrect)|packed in(?:to)? (?:the )?(?:wrong|incorrect)|placed in(?:to)? (?:the )?(?:wrong|incorrect)|wrong (?:package|packaging|label|labels|box|boxes|carton|cartons|container|containers|film|wrapper|bag|bags|jar|lid|sleeve)|incorrect(?:ly)? (?:package\w*|packag\w*|labell?ed|box\w*|carton\w*|wrapp\w*|bagged)|mis-?packag\w*|mis-?label\w*|labell?ed as|labell?ed to be|mix[- ]?up|mixed up|another product'?s|packaging error|contains? (?:a |an )?(?:different|another) product|in (?:a |the )?(?:package|packaging|box|carton|container) (?:for|of|labell?ed (?:for|as))|actually contain\w*|co-?mingl\w*|placed (?:in|into)|inadvertently (?:packed|packaged|placed|included|labell?ed|put)|incorrect (?:pre-?printed|master pack)|the unit contains|identifies the product as)\b/i },
  { cause: 'recipe_change', re: /\b(?:instead of|in place of|wrong ingredient|incorrect ingredient)\b/i },
  { cause: 'cross_contact', re: /\b(?:cross[- ]?contact\w*|cross[- ]?contamina\w*|shared (?:equipment|line|lines|facility)|same (?:equipment|line|production line)|carry[- ]?over|not (?:properly |adequately )?(?:cleaned|sanitized))\b/i },
  { cause: 'label_omission', re: /\b(?:label(?:s|ing)? (?:does|did|do) not (?:declare|list|include|identify|contain|bear)|not (?:declared|listed|identified) (?:on|in) the (?:label|ingredient)|omitted|omission|missing from the (?:label|ingredient)|(?:ingredient|allergen) (?:statement|list|listing|declaration)s? (?:was |were |is |are )?(?:missing|incomplete|incorrect|inaccurate)|(?:missing|incomplete|incorrect|inaccurate|no|lack(?:s|ed|ing)?(?: of)?(?: an?| the)?) (?:allergen |ingredient )?(?:statement|declaration|contains statement)|contains statement|inadequate (?:product )?label\w*|did not have adequate|lack of complete product label\w*|sub[- ]?ingredients?|not include the|failed to (?:declare|list|include)|ingredient statement (?:lists|does not|did not|doesn't|only)|not specific|without (?:the |an? |any )?(?:ingredients?|label\w*|allergen)|no label\w*|in the form of|labell?ing error)\b/i },
];

const FOUND_RULES: { found: Found; re: RegExp }[] = [
  { found: 'reaction_or_complaint', re: /\b(?:allergic reaction|adverse (?:reaction|event)|reaction|illness|consumer complaint|customer complaint|complaint)\b/i },
  { found: 'supplier_notice', re: /\b(?:notified by (?:the|their|its|a) (?:supplier|vendor|manufacturer)|supplier (?:notified|informed|advised)|supplier'?s? recall)\b/i },
  { found: 'inspection_or_sampling', re: /\b(?:sampl\w*|laboratory|lab (?:test|analysis)|testing|tested|analysis (?:found|revealed|showed)|analytical|inspection\w*|surveillance)\b/i },
];

const NON_ALLERGEN = /\b(?:colou?rs?|colou?r additives?|dyes?|fd ?& ?c|yellow (?:no\.? ?)?#?\s?\d|red (?:no\.? ?)?#?\s?\d|blue (?:no\.? ?)?#?\s?\d|tartrazine|sulfites?|sulphites?|sulfiting|sulfur dioxide|metabisulfite|preservatives?|msg|monosodium glutamate|sugar|aspartame|sweetener|caffeine|sildenafil|tadalafil|drug|sibutramine|phenolphthalein|nitrite|benzoate|sorbate|gluten|steroids?|pharmaceutical\w*|alcohol|ephedr\w*|dmaa|kratom|lead)\b/i;

// What each cause means for May Contain: which check is built to look for it.
export const COVERAGE: Record<Cause, { check: string; covered: boolean }> = {
  supplier: { check: 'Supplier change hold', covered: true },
  recipe_change: { check: 'Label check (label against today\'s recipe)', covered: true },
  label_omission: { check: 'Label check and printer\'s proof check', covered: true },
  packaging_mixup: { check: 'Packet check on the line', covered: true },
  cross_contact: { check: 'None: cross-contact is out of scope', covered: false },
  unstated: { check: 'Unknown: the record gives no cause', covered: false },
};

export function causeOf(text: string): { cause: Cause; words: string } {
  for (const r of CAUSE_RULES) {
    const m = text.match(r.re);
    if (m) return { cause: r.cause, words: m[0] };
  }
  return { cause: 'unstated', words: '' };
}

function foundOf(text: string): { found: Found; words: string } {
  for (const r of FOUND_RULES) {
    const m = text.match(r.re);
    if (m) return { found: r.found, words: m[0] };
  }
  return { found: 'unstated', words: '' };
}

function allergensIn(text: string): { ids: AllergenId[]; words: string[] } {
  const a = analyze(text, { market: 'US', declareRefinedOils: true });
  const ids = [...new Set(a.hits.map((h) => h.allergen))].sort() as AllergenId[];
  return { ids, words: [...new Set(a.hits.map((h) => h.matched_text.toLowerCase()))] };
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

async function main() {
  const raw = JSON.parse(await readFile(join(here, 'data', 'openfda_undeclared.json'), 'utf8'));
  const byEvent = new Map<string, any[]>();
  for (const r of raw.records) {
    if (!byEvent.has(r.event_id)) byEvent.set(r.event_id, []);
    byEvent.get(r.event_id)!.push(r);
  }

  const events = [...byEvent.entries()].map(([event_id, recs]) => {
    const reasons = [...new Set(recs.map((r) => r.reason_for_recall.replace(/\s+/g, ' ').trim()))];
    const text = reasons.join(' | ');
    const al = allergensIn(text);
    const what: What = al.ids.length ? 'allergen' : NON_ALLERGEN.test(text) ? 'non_allergen_only' : 'allergen_unnamed';
    const c = causeOf(text);
    const f = foundOf(text);
    const dates = recs.map((r) => r.recall_initiation_date).filter(Boolean).sort();
    return {
      event_id, year: Number((dates[0] ?? '0').slice(0, 4)), records: recs.length,
      classification: [...new Set(recs.map((r) => r.classification))].sort().join(', '),
      what, allergens: al.ids, allergen_words: al.words, cause: c.cause, cause_words: c.words,
      found: f.found, found_words: f.words, reason: text.slice(0, 600),
    };
  }).sort((a, b) => a.year - b.year || a.event_id.localeCompare(b.event_id));

  const studied = events.filter((e) => e.what !== 'non_allergen_only');
  const stated = studied.filter((e) => e.cause !== 'unstated');
  const causes = Object.keys(COVERAGE) as Cause[];
  const byCause = Object.fromEntries(causes.map((c) => [c, studied.filter((e) => e.cause === c).length]));
  const coveredStated = stated.filter((e) => COVERAGE[e.cause].covered).length;

  const allergenCounts = Object.fromEntries((Object.keys(ALLERGENS) as AllergenId[])
    .map((id) => [id, studied.filter((e) => e.allergens.includes(id)).length])
    .filter(([, n]) => (n as number) > 0)
    .sort((a, b) => (b[1] as number) - (a[1] as number)));
  const years = [...new Set(studied.map((e) => e.year))].filter((y) => y >= 2012).sort();
  const byYear = years.map((y) => {
    const ev = studied.filter((e) => e.year === y);
    return { year: y, events: ev.length, ...Object.fromEntries(causes.map((c) => [c, ev.filter((e) => e.cause === c).length])) };
  });
  const found = Object.fromEntries((['supplier_notice', 'inspection_or_sampling', 'reaction_or_complaint', 'unstated'] as Found[])
    .map((k) => [k, studied.filter((e) => e.found === k).length]));
  const class1 = studied.filter((e) => e.classification.includes('Class I') && !e.classification.includes('Class II')).length;

  // Agreement with a person reading the same text, on the hand-labelled sample.
  let audit: any = null;
  try {
    const a = JSON.parse(await readFile(join(here, 'data', 'eval7_audit.json'), 'utf8'));
    const rows = a.rows.map((r: any) => {
      const e = events.find((x) => x.event_id === r.event_id);
      return { event_id: r.event_id, person: r.cause, rules: e?.cause ?? 'missing' };
    });
    const agree = rows.filter((r: any) => r.person === r.rules).length;
    const perCause = Object.fromEntries(causes.map((c) => {
      const said = rows.filter((r: any) => r.rules === c);
      const truth = rows.filter((r: any) => r.person === c);
      return [c, { rules_said: said.length, person_said: truth.length,
        both: rows.filter((r: any) => r.rules === c && r.person === c).length }];
    }));
    audit = { method: a.method, sample: rows.length, agree, agreement_pct: pct(agree, rows.length), per_cause: perCause,
      disagreements: rows.filter((r: any) => r.person !== r.rules) };
  } catch { /* no audit file yet */ }

  const summary = {
    source: { endpoint: raw.endpoint, search: raw.search, fetched_at: raw.fetched_at, last_updated: raw.last_updated, licence: raw.licence },
    rules_version: RULES_VERSION,
    records: raw.records.length,
    events: events.length,
    non_allergen_only: events.length - studied.length,
    studied: studied.length,
    first_year: Math.min(...studied.map((e) => e.year).filter((y) => y > 2000)),
    last_year: Math.max(...studied.map((e) => e.year)),
    named_allergen: studied.filter((e) => e.what === 'allergen').length,
    class1_only: class1,
    cause_stated: stated.length,
    cause_stated_pct: pct(stated.length, studied.length),
    by_cause: byCause,
    by_cause_pct_of_stated: Object.fromEntries(causes.filter((c) => c !== 'unstated').map((c) => [c, pct(byCause[c], stated.length)])),
    covered_of_stated: coveredStated,
    covered_of_stated_pct: pct(coveredStated, stated.length),
    not_covered_of_stated: stated.length - coveredStated,
    coverage: COVERAGE,
    allergens: allergenCounts,
    found,
    by_year: byYear,
    audit,
  };

  await writeFile(join(here, 'results', 'eval7_recall_study.json'), JSON.stringify({ summary, events }, null, 1) + '\n');

  const label = (c: Cause) => ({ supplier: 'A supplier or supplied ingredient', recipe_change: 'A recipe or formula change', label_omission: 'The label left it out (ingredient list, sub-ingredient, Contains line)', packaging_mixup: 'Packed in the wrong package or label', cross_contact: 'Cross-contact in the plant', unstated: 'No cause given' })[c];
  const md: string[] = [
    '# Eval 7: why undeclared-allergen recalls happen',
    '',
    `Source: openFDA food enforcement reports, search \`${raw.search}\`, fetched ${raw.fetched_at.slice(0, 10)} (data updated ${raw.last_updated}). Public domain.`,
    '',
    `${summary.records.toLocaleString('en-US')} recall records group into ${summary.events.toLocaleString('en-US')} recall events. ${summary.non_allergen_only} events name only colours, sulfites or other non-allergen substances and are set aside. The study covers the other ${summary.studied.toLocaleString('en-US')} events (${summary.first_year} to ${summary.last_year}).`,
    '',
    `The record states a cause for ${summary.cause_stated.toLocaleString('en-US')} of them (${summary.cause_stated_pct}%). Causes are found by plain phrase rules in \`eval/eval7_recall_study.ts\`; the words that matched are saved for every event in the JSON file.`,
    '',
    '| Cause in the record | Events | Share of events with a cause | The May Contain check built for it |',
    '| --- | --- | --- | --- |',
    ...causes.map((c) => `| ${label(c)} | ${byCause[c]} | ${c === 'unstated' ? '' : `${summary.by_cause_pct_of_stated[c]}%`} | ${COVERAGE[c].check} |`),
    '',
    `Of the events with a stated cause, ${coveredStated} (${summary.covered_of_stated_pct}%) name a cause one of the checks looks for. This does not mean May Contain would have stopped them: it means the failure is of a kind the app checks. Cross-contact (${byCause.cross_contact} events) is not checked at all.`,
    '',
    '## Allergens named',
    '',
    '| Allergen | Events |', '| --- | --- |',
    ...Object.entries(allergenCounts).map(([id, n]) => `| ${ALLERGENS[id as AllergenId]?.names.US ?? id} | ${n} |`),
    '',
    '## How the problem was found, when the record says',
    '',
    '| Route | Events |', '| --- | --- |',
    ...Object.entries(found).map(([k, n]) => `| ${k.replace(/_/g, ' ')} | ${n} |`),
    '',
    '## By year',
    '',
    `| Year | Events | ${causes.map(label).map((s) => s.split(' (')[0]).join(' | ')} |`,
    `| --- | --- | ${causes.map(() => '---').join(' | ')} |`,
    ...byYear.map((y: any) => `| ${y.year} | ${y.events} | ${causes.map((c) => y[c]).join(' | ')} |`),
    '',
  ];
  if (audit) {
    md.push('## How far to trust the cause rules', '',
      `${audit.method}`, '',
      `On ${audit.sample} events, the rules and the person gave the same cause for ${audit.agree} (${audit.agreement_pct}%).`, '',
      '| Cause | Rules said | Person said | Both |', '| --- | --- | --- | --- |',
      ...causes.map((c) => `| ${label(c)} | ${audit.per_cause[c].rules_said} | ${audit.per_cause[c].person_said} | ${audit.per_cause[c].both} |`),
      '', 'Disagreements:', '',
      ...audit.disagreements.map((d: any) => `- event ${d.event_id}: person ${d.person}, rules ${d.rules}`), '');
  }
  md.push('## Limits', '',
    '- openFDA covers FDA-regulated food only (not USDA meat and poultry), and only recalls FDA classified. Text is written by different staff over many years.',
    '- Most records give no cause. The shares above are of the records that do, and may not match the ones that do not.',
    '- One event can have more than one cause; the rules record the first one found, in the order supplier, recipe change, packaging, cross-contact, label.',
    '');
  await writeFile(join(here, 'results', 'eval7_recall_study.md'), md.join('\n'));
  console.log(JSON.stringify({ ...summary, by_year: undefined, audit: audit && { sample: audit.sample, agreement_pct: audit.agreement_pct } }, null, 1));
}

main().catch((e) => { console.error(e); process.exit(1); });
