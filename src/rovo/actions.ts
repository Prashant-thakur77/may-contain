// Read-only Rovo / MCP actions. They reuse the same read models as the panels, so answers match.
import { checkPanel, ALLERGENS } from '@may-contain/rules';
import * as repo from '../db/repo';
import { listHolds, holdDetail, OPEN_STATES } from '../views';
import { siteUrl } from '../pipeline/process';
import { getSettings, ruleOptions } from '../settings';
import { filterVisible, canBrowseIssue } from '../jira/access';
import { canCoordinate, getLabelCheck } from '../registers/labelCheck';
import { whatIfPreview, getStatements } from '../registers/statements';
import { getLinePlan } from '../registers/linePlan';
import { checkDeliveredBag, openFromBag } from '../registers/goodsIn';
import { startDrill } from '../registers/drill';
import { loadSiteData } from '../registers/data';
import { sendSupplierChange } from '../answers';
import { allergenChoices } from '../shared/drill';
import { bestOrder, runPlan } from '../shared/linePlan';
import { checkRecallNotice, getRecallWatch } from '../registers/recallWatch';
import type { RecallMatch } from '../shared/recallWatch';

const MARKETS = ['US', 'EU', 'UK', 'CA', 'ANZ'];

/** Recipes and supplier statements are only for people who can see the Label print project, in chat as in the app. */
export const forCoordinators =
  (fn: (payload: any, accountId?: string) => Promise<unknown>) =>
  async (payload: any, accountId?: string) =>
    (await canCoordinate(accountId)) ? fn(payload, accountId) : { message: 'Only a Jira admin or someone who can see the Label print project can see recipes and supplier statements.' };

export async function listHoldsAction(payload: any, accountId?: string) {
  const all = await listHolds({ product: payload?.product || undefined });
  const res = { ...all, holds: await filterVisible(accountId, all.holds, (h) => h.issueKey), passes: await filterVisible(accountId, all.passes, (x) => x.requestKey) };
  return {
    count: res.holds.length,
    enforced: res.enforced,
    holds: res.holds.map((h) => ({ issue: h.issueKey, url: h.issueUrl, product: h.product, allergen: h.allergenLabel, owner: h.owner.displayName, why_owner: h.ownerReason, backup: h.backup?.displayName, age_minutes: h.ageMinutes, evidence: h.evidence.quote, supplier: h.supplier, request: h.requestKey, state: h.state })),
    recent_passes: res.passes.map((p) => ({ request: p.requestKey, reason: p.reason })),
    note: 'Only the named owner can answer a hold, in the May Contain panel on the print job.',
  };
}

export async function explainAction(payload: any, accountId?: string) {
  const key = String(payload?.issueKey ?? '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(key) || !(await canBrowseIssue(accountId, key))) return { issue: key, held: false, message: `You can't see ${key || 'that issue'} in Jira, or it doesn't exist.` };
  const holds = (await repo.holdsForIssue(key)).filter((h) => OPEN_STATES.includes(h.state));
  if (!holds.length) return { issue: key, held: false, message: `${key} has no open May Contain question.` };
  const site = await siteUrl();
  const details = await Promise.all(holds.map((h) => holdDetail(h, site)));
  return {
    issue: key,
    url: `${site}/browse/${key}`,
    held: true,
    questions: details.map((d) => ({ allergen: d.allergenLabel, question: d.question, supplier_quote: d.evidence.quote, request: d.requestKey, rules: d.ruleHits.map((r) => ({ rule: r.ruleId, matched: r.matchedText, source: r.citation?.label, source_url: r.citation?.url })), must_answer: d.noOwner && !d.backup ? 'No owner found: set a backup owner in May Contain Settings (a Jira admin can answer meanwhile)' : (d.backup ?? d.owner).displayName, why_this_person: d.ownerReason, proposed_contains_line: d.fixForm === 'emphasis' ? undefined : d.proposedContainsLine, proposed_ingredient_list: d.fixForm === 'emphasis' ? d.proposedIngredients : undefined, state: d.state })),
    how_to_answer: `Open ${site}/browse/${key} and use the May Contain panel. Rovo cannot release holds.`,
  };
}

export async function usingAction(payload: any, accountId?: string) {
  const q = String(payload?.ingredient ?? '').trim().toLowerCase();
  const all = await repo.allIngredients();
  const matches = all.filter((i) => i.item_code.toLowerCase() === q || i.name.toLowerCase().includes(q) || i.label_text.toLowerCase().includes(q) || `${i.supplier_name} ${i.name}`.toLowerCase().includes(q));
  const site = await siteUrl();
  const out = [];
  for (const i of matches.slice(0, 10)) {
    const products = await repo.productsUsing(i.id);
    for (const p of products) {
      const label = await repo.currentLabel(p.id);
      const jobs = await repo.openPrintJobs(p.id);
      const visibleJobs = await filterVisible(accountId, jobs, (j) => j.issue_key);
      out.push({ ingredient: `${i.name} (${i.item_code}, ${i.supplier_name})`, product: p.name, gtin: p.gtin, line: p.line, label_version: label?.version, contains_line: label?.contains_line, print_jobs: visibleJobs.map((j) => ({ issue: j.issue_key, status: j.status, url: `${site}/browse/${j.issue_key}` })) });
    }
  }
  return { query: payload?.ingredient, matches: out.length, products: out };
}

export async function checkAction(payload: any) {
  const s = await getSettings();
  const market = MARKETS.includes(String(payload?.market ?? '').toUpperCase()) ? (String(payload.market).toUpperCase() as any) : s.market;
  const panel = checkPanel(String(payload?.text ?? ''), { ...(await ruleOptions()), market });
  const a = panel.analysis;
  const named = (ids: readonly string[]) => ids.map((id) => (ALLERGENS as any)[id]?.names?.[market] ?? id);
  return {
    market,
    allergens: named(a.allergens),
    ...(panel.containsLine ? { printed_contains_line: panel.containsLine, in_the_list_but_not_declared: named(panel.undeclared) } : {}),
    ...(panel.precautionary ? { may_contain_sentence: panel.precautionary, may_contain: named(panel.mayContain) } : {}),
    hits: a.hits
      .filter((h, i, all) => all.findIndex((x) => x.allergen === h.allergen && x.rule_id === h.rule_id && x.matched_text.toUpperCase() === h.matched_text.toUpperCase()) === i)
      .map((h) => ({ allergen: (ALLERGENS as any)[h.allergen]?.names?.[market] ?? h.allergen, matched: h.matched_text, rule_id: h.rule_id, source: h.citation.label, source_url: h.citation.url })),
    unknowns: a.unknowns.map((u) => ({ words: u.term, status: 'needs a breakdown from the supplier' })),
    notes: a.notes.map((n) => n.reason),
    caution: 'This lists what the rules find in the text given. It is not a statement that a product is safe for a person.',
  };
}

/** What-if: an alternate supplier's statement for one ingredient, against every product that uses it. Creates nothing. */
export async function whatIfAction(payload: any, accountId?: string) {
  const q = String(payload?.ingredient ?? '').trim().toLowerCase();
  const statement = String(payload?.statement ?? '').trim();
  if (!q || statement.length < 2) return { message: 'Give the ingredient (name or item code) and the alternate supplier\'s ingredient statement.' };
  const all = await repo.allIngredients();
  const ing = all.find((i) => i.item_code.toLowerCase() === q) ?? all.find((i) => i.name.toLowerCase() === q) ?? all.find((i) => i.name.toLowerCase().includes(q) || `${i.supplier_name} ${i.name}`.toLowerCase().includes(q));
  if (!ing) return { message: `No ingredient matches "${payload?.ingredient}".` };
  const v = await whatIfPreview({ ingredientId: ing.id, statement, printedName: payload?.printedName });
  const products = [];
  for (const p of v.products) products.push({ ...p, printJobs: await filterVisible(accountId, p.printJobs, (j) => j.issueKey) });
  return {
    ingredient: `${v.ingredient.name} (${v.ingredient.itemCode}, ${v.ingredient.supplier})`,
    summary: v.summary,
    adds: v.added.map((a) => ({ allergen: a.label, matched: a.matched, rules: a.ruleIds, source: a.sources[0]?.label, source_url: a.sources[0]?.url })),
    removes: v.removed.map((r) => r.label),
    ask_the_supplier_first: v.unknowns.map((u) => u.why),
    products: products.map((p) => ({ product: p.product, printed_contains_line: p.containsLine, contains_line_needed: p.changesLabel ? p.proposedContainsLine : 'no change', open_print_jobs: p.printJobs.map((j) => j.issueKey) })),
    note: v.note,
  };
}

/** Read-only: the run order with the fewest full allergen cleans on each line, and allergens on hold that are new to a line. */
export async function linePlanAction(payload: any) {
  const v = await getLinePlan();
  const q = String(payload?.line ?? '').trim().toLowerCase();
  const lines = q ? v.lines.filter((l) => l.line.toLowerCase().includes(q)) : v.lines;
  if (!lines.length) return { message: `No line matches "${payload?.line}".`, lines_on_file: v.lines.map((l) => l.line) };
  return {
    lines: lines.map((l) => {
      const plan = runPlan(bestOrder(l.products));
      return {
        line: l.line,
        fewest_full_cleans: plan.cleans,
        cleans_in_name_order: runPlan([...l.products].sort((a, b) => a.name.localeCompare(b.name))).cleans,
        run_order: plan.steps.map((s) => ({ product: s.name, clean_first: s.clean, ...(s.clean ? { because_still_on_the_line: s.left.map((t) => t.label) } : {}) })),
      };
    }),
    new_to_a_line: v.newToLine.filter((n) => lines.some((l) => l.line === n.line)).map((n) => ({ line: n.line, allergen: n.trace.label, brought_by: n.from, request: n.requestKey, neighbours_to_review: n.neighbours.map((x) => ({ product: x.name, warned_already: x.warned })) })),
    note: v.note,
    next: 'To move products or record a plan, open the Line plan page. This action creates nothing.',
  };
}

/** Every current label against today's recipe: the red and amber ones first, with what is wrong and why. */
export async function labelCheckAction(payload: any, accountId?: string) {
  const v = await getLabelCheck(accountId);
  if (v.empty) return { message: 'There are no products or labels on file yet. A Jira admin can load the demo or import their own data.' };
  const q = String(payload?.product ?? '').trim().toLowerCase();
  const rows = q ? v.rows.filter((r) => r.product.toLowerCase().includes(q) || r.gtin === q) : v.rows;
  if (!rows.length) return { message: `No product matches "${payload?.product}".` };
  const order = { red: 0, amber: 1, green: 2 } as const;
  const shown = rows.filter((r) => r.status !== 'green' || q).sort((a, b) => order[a.status] - order[b.status] || a.product.localeCompare(b.product));
  return {
    checked_at: v.checkedAt,
    market: v.market,
    counts: q ? { red: rows.filter((r) => r.status === 'red').length, amber: rows.filter((r) => r.status === 'amber').length, green: rows.filter((r) => r.status === 'green').length } : v.counts,
    labels: shown.slice(0, 25).map((r) => ({
      product: r.product,
      label_version: r.labelVersion,
      status: r.status,
      printed_contains_line: r.containsLine,
      contains_line_from_todays_recipe: r.proposedContainsLine,
      findings: r.findings.filter((f) => f.severity !== 'info').map((f) => ({ severity: f.severity, allergen: f.allergenLabel, problem: f.message, words: f.matched.map((m) => `${m.words} (in ${m.ingredient})`), rule: f.ruleId, source: f.citation.label, source_url: f.citation.url })),
      open_holds: r.openHolds.map((h) => h.issueKey),
    })),
    more: shown.length > 25 ? shown.length - 25 : undefined,
    next: 'To open a Label update for a red label, use the Label check page. This action creates nothing.',
  };
}

/** Supplier statements by review date: overdue and due soon first. */
export async function statementsAction(payload: any, accountId?: string) {
  const v = await getStatements(accountId);
  const q = String(payload?.supplier ?? '').trim().toLowerCase();
  const rows = q ? v.rows.filter((r) => r.supplier.toLowerCase().includes(q) || r.ingredient.toLowerCase().includes(q) || r.itemCode.toLowerCase() === q) : v.rows;
  if (!rows.length) return { message: `No supplier or ingredient matches "${payload?.supplier}".` };
  const order: Record<string, number> = { overdue: 0, no_date: 1, due_soon: 2, requested: 3, current: 4 };
  const due = rows.filter((r) => r.status !== 'current').sort((a, b) => order[a.status] - order[b.status] || (a.daysLeft ?? -1e9) - (b.daysLeft ?? -1e9));
  return {
    today: v.today,
    counts: v.counts,
    due_within_days: v.dueWithinDays,
    needs_attention: due.slice(0, 25).map((r) => ({
      ingredient: `${r.ingredient} (${r.itemCode})`,
      supplier: r.supplier,
      status: r.status.replace('_', ' '),
      review_by: r.reviewBy,
      days_left: r.daysLeft,
      used_in_products: r.usedIn,
      reconfirmation_request: r.request ? r.request.key : undefined,
    })),
    current: rows.length - due.length,
    next: 'To ask a supplier to reconfirm, use Request reconfirmation on the Supplier statements page. This action creates nothing.',
  };
}

const recallMatch = (m: RecallMatch) => ({
  ingredient: `${m.ingredient.name} (${m.ingredient.itemCode}, ${m.ingredient.supplierName})`,
  why: m.why === 'supplier' ? 'The recall names this supplier' : 'The recall is for the same kind of ingredient',
  matched_words: m.matchedWords,
  recall: m.recall.recallNumber === 'pasted' ? 'the pasted notice' : `FDA ${m.recall.recallNumber} (${m.recall.date})`,
  allergens_in_recall: m.allergens.map((a) => a.label),
  not_on_statement_on_file: m.notOnStatement.map((a) => a.label),
  products: m.products,
  open_reconfirmation_request: m.requestKey ?? null,
});

/** Read-only: match a pasted recall notice, or the shipped FDA recall snapshot, to the site's suppliers and ingredients. */
export async function recallAction(payload: any) {
  const text = String(payload?.text ?? '').trim();
  const next = 'To ask a supplier to confirm, use Recall watch on the Supplier statements page. This action creates nothing.';
  if (text) {
    try {
      const v = await checkRecallNotice(text);
      return {
        allergens_named: v.allergens.map((a) => a.label),
        matches: v.matches.map(recallMatch),
        message: v.matches.length ? `${v.matches.length} of your ingredients match this notice.` : 'None of your suppliers or ingredients match this notice.',
        next,
      };
    } catch (e: any) {
      return { message: e?.message ?? 'Could not read that notice.' };
    }
  }
  const w = await getRecallWatch(undefined);
  return {
    source: w.source,
    snapshot_date: w.fetchedAt?.slice(0, 10) ?? null,
    recalls_checked: w.recallsChecked,
    allergen_recalls: w.allergenRecalls,
    matches: w.matches.map(recallMatch),
    message: w.matches.length ? `${w.matches.length} matches between recent FDA allergen recalls and your suppliers or ingredients.` : 'No recent FDA allergen recall matches your suppliers or ingredients.',
    next,
  };
}

// ---------- actions that change something ----------
// Rovo asks the person to confirm before each of these runs, and they run as that person: the same checks as the
// buttons in the app. None of them can answer or release a hold; only the person asked can, in the panel.

const failed = (e: any) => ({ done: false, message: e?.message ?? 'That did not work.' });

/** File a supplier's note as a Supplier change request. The pipeline reads it and holds what it must. */
export async function fileChangeAction(payload: any, accountId?: string) {
  try {
    const text = String(payload?.note ?? payload?.text ?? '').trim();
    if (text.length < 20) return { done: false, message: "Paste the supplier's whole note: what changes, in which item, and from when." };
    if (!(await canCoordinate(accountId))) return { done: false, message: 'Only a Jira admin or someone who can see the Label print project can file a supplier change.' };
    const r = await sendSupplierChange(accountId ?? '', { text, supplier: String(payload?.supplier ?? '').trim().slice(0, 120) || undefined });
    return {
      done: true,
      request: r.requestKey,
      url: r.requestUrl,
      duplicate: r.duplicate,
      message: r.duplicate
        ? `This note was filed before as ${r.requestKey}. Nothing new was created.`
        : `Filed as ${r.requestKey}. May Contain is reading it now: in about a minute, every label it affects is either held with a question for its owner, or the request says why it passed. Ask "what is on hold" to see.`,
    };
  } catch (e) {
    return failed(e);
  }
}

/** Check the words on a delivered bag against the statement on file; optionally open the change it shows. */
export async function bagAction(payload: any, accountId?: string) {
  try {
    const text = String(payload?.bagText ?? payload?.text ?? '').trim();
    const data = await loadSiteData();
    const q = String(payload?.ingredient ?? '').trim().toLowerCase();
    const ing = q ? (data.ingredients.find((i) => i.itemCode.toLowerCase() === q) ?? data.ingredients.find((i) => i.name.toLowerCase() === q) ?? data.ingredients.find((i) => i.name.toLowerCase().includes(q))) : undefined;
    if (q && !ing) return { done: false, message: `No ingredient matches "${payload?.ingredient}". Give the supplier's item code from the bag.` };
    const r = await checkDeliveredBag(accountId ?? '', { text, ingredientId: ing?.id, lot: payload?.lot });
    if ('pick' in r) return { done: false, message: r.pick.length ? `The bag names more than one item code (${r.pick.map((id) => data.ingredients.find((i) => i.id === id)?.itemCode).join(', ')}). Say which item this is.` : 'No item code on file appears in that text. Say which ingredient the bag is.' };
    const c = r.check;
    const out = {
      done: true,
      ingredient: `${c.ingredient.name} (${c.ingredient.itemCode}, ${c.ingredient.supplier})`,
      verdict: c.verdict,
      headline: c.headline,
      new_allergens: c.added.map((a) => ({ allergen: a.label, words_on_bag: a.words })),
      ask_the_supplier: c.vague,
      labels: c.products.map((p) => ({ product: p.product, contains_line: p.containsLine, would_miss: p.newAllergens, print_jobs: p.printJobs.map((j) => j.issueKey) })),
      note: c.note,
    };
    if (!payload?.openChange || !c.canOpen) return { ...out, ...(c.canOpen ? { next: 'To act on it, ask me to open the supplier change from this bag.' } : {}) };
    const opened = await openFromBag(accountId ?? '', r.id);
    return { ...out, request: opened.requestKey, url: opened.url, message: opened.duplicate ? `This bag was already filed as ${opened.requestKey}.` : `Opened ${opened.requestKey} with the words from the bag. Labels that miss the allergen are being held now.` };
  } catch (e) {
    return failed(e);
  }
}

/** Start a hold drill: a made-up change, marked as practice, to the person a real one would reach. */
export async function drillAction(payload: any, accountId?: string) {
  try {
    const data = await loadSiteData();
    const q = String(payload?.ingredient ?? '').trim().toLowerCase();
    const ing = data.ingredients.find((i) => i.itemCode.toLowerCase() === q) ?? data.ingredients.find((i) => i.name.toLowerCase() === q) ?? data.ingredients.find((i) => q && i.name.toLowerCase().includes(q));
    if (!ing) return { done: false, message: `No ingredient matches "${payload?.ingredient ?? ''}".` };
    const a = String(payload?.allergen ?? '').trim().toLowerCase().replace(/s$/, '');
    const norm = (t: string) => t.toLowerCase().replace(/s$/, '');
    const names = (id: string) => Object.values(((ALLERGENS as any)[id]?.names ?? {}) as Record<string, string>).map(norm);
    const allergen = allergenChoices(data.market).find((x) => x.id === a || norm(x.label) === a || x.id.replace('_', ' ') === a || names(x.id).includes(a));
    if (!allergen) return { done: false, message: `"${payload?.allergen ?? ''}" is not an allergen of this market. Use one of: ${allergenChoices(data.market).map((x) => x.label).join(', ')}.` };
    const r = await startDrill(accountId ?? '', { ingredientId: ing.id, allergen: allergen.id });
    return { done: true, issue: r.issueKey, url: r.url, asked: r.owner, message: `Drill started: ${r.owner} has a practice question in ${r.issueKey}. Nothing is held. The time runs until they answer on the Hold drill page.` };
  } catch (e) {
    return failed(e);
  }
}
