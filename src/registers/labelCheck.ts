// Label check (every current label against today's recipe), the PAL register, and the Label update a
// coordinator can open from a failing row. The decisions come from the rules package via shared/registers.
import { analyze, checkProposedLabelFix } from '@may-contain/rules';
import * as repo from '../db/repo';
import { loadSiteData } from './data';
import { analyzeOptions, keepPal, labelCheck, palRegister, printedStyle, proofCheck, recipeOf, withAnnounced } from '../shared/registers';
import { declaresByEmphasis, emphasizeAllergens } from '@may-contain/rules';
import { pdfText, PDF_MAX_PAGES } from '../pipeline/pdf';
import type { LabelCheckView, PalRegisterView } from '../shared/registerTypes';
import { jira, jiraStatus } from '../jira/client';
import { adf, comment, isDone, isJiraAdmin, person, transitionTo } from '../jira/holds';
import { canBrowseProject } from '../jira/access';
import { unprinted } from '../shared/jobStatus';
import { loadManifest, saveManifest } from '../demo/manifest';
import { lpKey } from '../demo/jiraSetup';
import { siteUrl } from '../pipeline/process';
import { UserError } from '../answers';
import { publish, HOLDS_CHANNEL } from '../realtime';

/** A coordinator: a Jira admin, or anyone who can see the Label print project. */
export async function canCoordinate(accountId: string | undefined): Promise<boolean> {
  if (!accountId) return false;
  if (await isJiraAdmin(accountId)) return true;
  const m = await loadManifest();
  return m?.lp ? canBrowseProject(accountId, lpKey(m)) : false;
}

export async function requireCoordinator(accountId: string | undefined, what: string): Promise<void> {
  if (!(await canCoordinate(accountId))) throw new UserError('forbidden', `Only a Jira admin or someone who can see the Label print project can ${what}.`);
}

/** Keep only issue keys in projects the user can browse. */
async function visibleKeys(accountId: string | undefined, keys: string[]): Promise<Set<string>> {
  const projects = new Map<string, boolean>();
  const out = new Set<string>();
  for (const k of keys) {
    const p = k.split('-')[0] as string;
    if (!projects.has(p)) projects.set(p, await canBrowseProject(accountId, p));
    if (projects.get(p)) out.add(k);
  }
  return out;
}

export async function getLabelCheck(accountId: string | undefined): Promise<LabelCheckView> {
  const data = await loadSiteData();
  const v = labelCheck(data);
  const site = await siteUrl();
  const keys = v.rows.flatMap((r) => [...r.openHolds.map((h) => h.issueKey), ...r.printJobs.map((j) => j.issueKey), ...(r.labelFix ? [r.labelFix.issueKey] : [])]);
  const visible = await visibleKeys(accountId, [...new Set(keys)]);
  for (const r of v.rows) {
    r.openHolds = r.openHolds.filter((h) => visible.has(h.issueKey));
    r.printJobs = r.printJobs.filter((j) => visible.has(j.issueKey));
    if (r.labelFix) r.labelFix = visible.has(r.labelFix.issueKey) ? { ...r.labelFix, url: `${site}/browse/${r.labelFix.issueKey}` } : undefined;
  }
  return { ...v, canFix: await canCoordinate(accountId) };
}

export async function getPalRegister(): Promise<PalRegisterView> {
  return palRegister(await loadSiteData());
}

const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);

export async function savePalEntry(accountId: string, p: { productId?: string; reason?: string; source?: string; claims?: string }) {
  await requireCoordinator(accountId, 'record a precautionary label reason');
  const prod = await repo.product(String(p.productId ?? ''));
  if (!prod) throw new UserError('not_found', 'That product is not in May Contain.');
  const entry = { product_id: prod.id, pal_reason: clip(p.reason, 2000), pal_source: clip(p.source, 255), claims: clip(p.claims, 500), updated_by: accountId };
  await repo.upsertLabelRegister(entry);
  await repo.insertAudit('pal_register', accountId, { productId: prod.id, product: prod.name, reason: entry.pal_reason, source: entry.pal_source, claims: entry.claims });
  return getPalRegister();
}

/** "Open a Label update" from a failing label-check row: one Jira work item with the Contains line the rules propose. */
export async function openLabelFix(accountId: string, productId: string) {
  await requireCoordinator(accountId, 'open a Label update');
  const data = await loadSiteData();
  const row = labelCheck(data).rows.find((r) => r.productId === productId);
  if (!row || !row.labelId) throw new UserError('not_found', 'That product has no current label to update.');
  if (row.status === 'green') throw new UserError('nothing_to_fix', 'The rules found nothing to change on this label.');
  if (row.labelFix) return { issueKey: row.labelFix.issueKey, url: `${await siteUrl()}/browse/${row.labelFix.issueKey}`, existing: true };
  const m = await loadManifest();
  if (!m?.lp) throw new UserError('no_project', 'Label updates go in the Label print project. Build the demo (or create the project) first.');
  const findings = row.findings.filter((f) => f.severity !== 'info');
  const created = await jira('POST', '/rest/api/3/issue', {
    fields: {
      project: { id: m.lp.projectId },
      issuetype: { id: m.lp.labelUpdateTypeId },
      summary: `Label update: ${row.product} (label check)`,
      description: adf(
        `The May Contain label check compared label v${row.labelVersion} of ${row.product} with today's recipe.`,
        ...(row.fromNotes ?? []).map((n) => `The recipe includes supplier note ${n.requestKey} (${n.summary}).`),
        ...findings.map((f) => `${f.severity === 'red' ? 'Must fix' : 'Check'}: ${f.message}${f.matched.length ? ` Matched: ${f.matched.map((x) => `${x.words}${x.ingredient ? ` (${x.ingredient})` : ''}`).join('; ')}.` : ''} Rule ${f.ruleId}, source: ${f.citation.label}.`),
        `Printed Contains line: ${row.containsLine || '(none)'}`,
        ...(declaresByEmphasis(data.market)
          ? [`No separate Contains line in this market: ${row.proposedContainsLine}`, `Ingredient list from today's recipe, allergens to emphasise marked **like this**: ${emphasizeAllergens(row.recipe, analyzeOptions(data)).text}`]
          : [`Contains line from today's recipe: ${row.proposedContainsLine}`, `Ingredient list from today's recipe: ${row.recipe}`]),
        'When this item is Done, May Contain makes the new label version current.',
      ),
      assignee: { accountId },
    },
  });
  const key = String(created.key);
  m.issues.push(key);
  await saveManifest(m);
  const job = row.printJobs[0];
  if (job) await jiraStatus('POST', '/rest/api/3/issueLink', { type: { name: 'Relates' }, inwardIssue: { key: job.issueKey }, outwardIssue: { key } }).catch(() => undefined);
  await repo.insertLabelFix({ product_id: productId, label_version_id: row.labelId, issue_key: key, contains_line: row.proposedContainsLine, findings_json: JSON.stringify(findings), created_by: accountId });
  await repo.insertAudit('label_fix_opened', accountId, { productId, product: row.product, issueKey: key, findings: findings.map((f) => f.message), proposed: row.proposedContainsLine });
  return { issueKey: key, url: `${await siteUrl()}/browse/${key}`, existing: false };
}

/** Label update done: the label with the proposed Contains line becomes current. Called by the row's button or the Done trigger. */
export async function completeLabelFix(accountId: string | null, issueKey: string, opts: { fromTrigger?: boolean } = {}) {
  const fix = await repo.labelFixByIssue(issueKey);
  if (!fix || fix.state === 'done') throw new UserError('not_open', 'That Label update is not open.');
  const fromTrigger = opts.fromTrigger === true;
  if (!fromTrigger) await requireCoordinator(accountId ?? undefined, 'finish a Label update');
  if (!fromTrigger && !(await isDone(issueKey).catch(() => false))) await transitionTo(issueKey, 'Done');
  const old = await repo.labelById(fix.label_version_id);
  const data = await loadSiteData();
  const prod = data.products.find((p) => p.id === fix.product_id);
  if (old && prod && old.status === 'current') {
    // Supplier changes this label was found not to declare are part of the recipe it now prints.
    const ahead = withAnnounced(data, prod.id);
    const recipe = recipeOf(ahead.data, prod).text;
    const recipeAllergens = analyze(recipe, analyzeOptions(data)).allergens;
    if (!declaresByEmphasis(data.market)) {
      // The recipe may have moved on since this item was opened. Never make a label current that it outgrew.
      const still = checkProposedLabelFix({ recipeAllergens, proposedContains: fix.contains_line || null, proposedPrecautionary: null }, data.market, analyzeOptions(data));
      if (!still.ok) {
        await repo.deleteLabelFix(issueKey);
        await repo.insertAudit('label_fix_outdated', accountId ?? 'trigger', { productId: fix.product_id, product: prod.name, issueKey, containsLine: fix.contains_line, reason: still.reason });
        const why = `The recipe of ${prod.name} changed after this Label update was opened, so its Contains line is out of date: ${still.reason} The old label stays current. Open a new Label update from the Label check page.`;
        await comment(issueKey, why).catch(() => undefined);
        if (fromTrigger) return { ok: false };
        throw new UserError('recipe_changed', why);
      }
    }
    const id = `${old.id.replace(/-v\d+$/, '')}-v${old.version + 1}`;
    // EU and UK declare by emphasis in the list: the label gets no Contains line (the stored fix is the market's note).
    const emphasis = declaresByEmphasis(data.market);
    const containsLine = emphasis || !fix.contains_line.trim() ? '' : printedStyle(fix.contains_line);
    await repo.upsertLabel({ ...old, id, version: old.version + 1, ingredients_text: recipe, contains_line: containsLine, pal_line: keepPal(old.pal_line, recipeAllergens, data.market), status: 'current', issue_key: issueKey });
    await repo.setLabelStatus(old.id, 'retired');
    for (const n of ahead.notes) {
      const ing = await repo.ingredient(n.ingredientId);
      if (ing) await repo.upsertIngredient({ ...ing, label_text: n.ingredientAfter, allergens_json: JSON.stringify(analyze(n.ingredientAfter, analyzeOptions(data)).allergens), unknowns_json: '[]' } as any);
      await repo.settlePending(n.changeId, prod.id);
    }
    for (const j of data.printJobs.filter((x) => x.productId === prod.id && unprinted(x.status))) await repo.setPrintJob(j.issueKey, { label_version_id: id });
    await comment(issueKey, `Label v${old.version + 1} is now current for ${prod.name}. ${emphasis ? 'No Contains line: allergens are emphasised in the ingredient list.' : `Contains line: ${containsLine}`}`).catch(() => undefined);
  }
  await repo.setLabelFixDone(fix.id);
  await repo.insertAudit('label_fix_done', accountId ?? 'trigger', { productId: fix.product_id, issueKey, containsLine: fix.contains_line, by: accountId ? (await person(accountId)).displayName : 'Done in Jira' });
  await publish(HOLDS_CHANNEL, 'label-fixed', [fix.product_id]);
  return { ok: true };
}

/** A printer's proof (PDF or pasted text) against the approved label and today's recipe. Reads only. */
export async function checkProof(p: { productId?: unknown; text?: unknown; pdfBase64?: unknown }) {
  let text = String(p.text ?? '').trim();
  if (!text && p.pdfBase64) {
    const b64 = String(p.pdfBase64);
    if (b64.length > 4_000_000) throw new UserError('too_big', 'That PDF is over 3 MB. Paste the proof text instead.');
    const pdf = await pdfText(new Uint8Array(Buffer.from(b64, 'base64'))).catch(() => null);
    if (!pdf) throw new UserError('pdf_unreadable', "Couldn't read that PDF. Paste the proof text instead.");
    if (!pdf.text.trim()) throw new UserError('pdf_no_text', 'That PDF has no text layer (an image or outlined text?). Paste the proof text instead.');
    text = pdf.text + (pdf.truncated ? `\n[Only the first ${PDF_MAX_PAGES} pages were read.]` : '');
  }
  if (text.length < 10) throw new UserError('empty', "Add the printer's proof: a PDF with text, or paste its text.");
  if (text.length > 50_000) text = text.slice(0, 50_000);
  const v = proofCheck(await loadSiteData(), String(p.productId ?? ''), text);
  if (!v) throw new UserError('not_found', 'That product is not in May Contain.');
  return v;
}
