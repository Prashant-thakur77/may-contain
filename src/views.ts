// Read models shared by the resolvers (panels, global page) and the Rovo / MCP actions,
// so every surface tells the same story.
import * as repo from './db/repo';
import { fromSqlDate } from './db/sql';
import { person } from './jira/holds';
import { allergenLabel } from './pipeline/evaluate';
import { siteUrl, type ChangeResult } from './pipeline/process';
import { isOpen, jobRecipe } from './pipeline/jobRecipe';
import { perSite } from './env';
import { getSettings, ruleOptions } from './settings';
import { declaresByEmphasis, emphasizeAllergens, formatContainsLine, speciesLabel, type Market } from '@may-contain/rules';
import { loadManifest } from './demo/manifest';
import { validatorAttached } from './demo/jiraSetup';
import type { HoldRow, HoldDetail, HoldList, PassRow, WaitingRow, AnswerRow, ChangePanel, ClaimField, ImpactRow } from './shared/types';

export const OPEN_STATES = ['open', 'awaiting_label', 'escalated'];

const FIELD_LABELS: Record<string, string> = {
  supplier: 'Supplier',
  effective_date: 'Effective date',
  item_code: 'Item code',
  item_name: 'Item name',
  old_ingredient: 'Old ingredient',
  new_ingredient: 'New ingredient',
  new_supplier: 'New supplier',
  new_item_code: 'New item code',
  new_sub_ingredients: 'New sub-ingredient',
};

export function fieldLabel(path: string): string {
  const parts = path.split('.');
  const name = parts[0] === 'changes' ? parts[2] : parts[0];
  return FIELD_LABELS[name] ?? name;
}

const enforcedCache = perSite<{ at: number; value: boolean }>();
export async function enforced(): Promise<boolean> {
  const hit = enforcedCache.get();
  if (hit && Date.now() - hit.at < 60000) return hit.value;
  const m = await loadManifest();
  const value = m?.workflows ? await validatorAttached(m.workflows.print).catch(() => false) : false;
  enforcedCache.set({ at: Date.now(), value });
  return value;
}

/** True when no rule found an owner for the hold: nobody, or only the fallback to the admin who set up the app. */
export function noOwner(h: Pick<repo.HoldRowDb, 'owner_account'>, ev: { ownerHow?: string }): boolean {
  return !h.owner_account || ev.ownerHow === 'none' || ev.ownerHow === 'setup_admin';
}

export async function holdRow(h: repo.HoldRowDb, site?: string): Promise<HoldRow> {
  const s = site ?? (await siteUrl());
  const ev = repo.safeJson<any>(h.evidence_json, {});
  const p = await repo.product(h.product_id);
  const unknown = h.kind === 'unknown';
  const opened = fromSqlDate(h.opened_at);
  const settings = await getSettings();
  return {
    id: h.id,
    issueKey: h.issue_key,
    issueUrl: `${s}/browse/${h.issue_key}`,
    product: p?.name ?? h.product_id,
    gtin: p?.gtin ?? '',
    line: p?.line ?? '',
    supplier: ev.supplier ?? '',
    allergen: unknown ? '?' : h.allergen,
    allergenLabel: unknown ? `Unknown: ${ev.term ?? 'needs a breakdown'}` : allergenLabel(h.allergen, h.market || settings.market),
    kind: unknown ? 'unknown' : 'allergen',
    state: h.state as HoldRow['state'],
    openedAt: opened,
    ageMinutes: Math.max(0, Math.round((Date.now() - Date.parse(opened)) / 60000)),
    owner: await person(h.owner_account),
    ownerReason: h.owner_reason,
    noOwner: noOwner(h, ev) || undefined,
    backup: h.backup_account ? await person(h.backup_account) : undefined,
    escalated: !!h.escalated_at,
    evidence: { quote: ev.quote ?? '', oldIngredient: ev.oldIngredient, newIngredient: ev.newIngredient, supplier: ev.supplier, requestKey: ev.requestKey ?? '', hits: ev.hits ?? [], market: h.market || settings.market },
    requestKey: ev.requestKey ?? '',
    requestUrl: `${s}/browse/${ev.requestKey ?? ''}`,
  };
}

export async function holdDetail(h: repo.HoldRowDb, site?: string): Promise<HoldDetail> {
  const s = site ?? (await siteUrl());
  const row = await holdRow(h, s);
  const ev = repo.safeJson<any>(h.evidence_json, {});
  const supplierName = ev.supplier || 'the supplier';
  const question =
    row.kind === 'unknown'
      ? `Ask ${supplierName} for the sub-ingredients of "${ev.term}". Until then this print job stays on hold.`
      : `${ev.summary ? `The supplier change (${ev.summary}) ` : 'A supplier change '}adds ${row.allergenLabel.toLowerCase()}${ev.newSpecies?.length ? ` (${ev.newSpecies.map(speciesLabel).join(', ')})` : ''} to ${row.product}, and the printed label does not declare it. What should happen to this label?`;
  const market = (row.evidence.market ?? 'US') as Market;
  // One label has to answer every open question on the job, so the proposal is made from all of them.
  const others = isOpen(h) ? (await repo.holdsForIssue(h.issue_key)).filter((x) => isOpen(x) && x.id !== h.id && x.kind === 'allergen' && x.allergen !== h.allergen) : [];
  const recipe = isOpen(h) && others.length ? await jobRecipe(h.product_id, [h, ...others], { ...(await ruleOptions()), market }) : null;
  const fix = recipe ? { ...ev, recipeAfter: recipe.text, proposedContainsLine: recipe.containsLine, proposedIngredients: recipe.ingredients } : ev;
  let labelUpdate: HoldDetail['labelUpdate'];
  if (h.label_update_key) labelUpdate = { issueKey: h.label_update_key, url: `${s}/browse/${h.label_update_key}`, done: h.state === 'answered' };
  return {
    ...row,
    question,
    ruleHits: ev.hits ?? [],
    beforeIngredients: ev.recipeBefore ?? '',
    afterIngredients: ev.recipeAfter ?? '',
    ...(await proposedFix(fix, market)),
    ...(others.length ? { alsoDeclares: [...new Set(others.map((x) => allergenLabel(x.allergen, market)))] } : {}),
    labelUpdate,
  };
}

/**
 * The fix the answer panel proposes. US, CA and ANZ: a Contains line. EU and UK: no Contains line, but the
 * ingredient list with every allergen emphasised (holds opened before this existed carry only the note, so
 * the list is rebuilt from the recipe with the site's synonyms).
 */
export async function proposedFix(ev: { proposedContainsLine?: string; proposedIngredients?: string; recipeAfter?: string }, market: Market): Promise<Pick<HoldDetail, 'proposedContainsLine' | 'proposedIngredients' | 'fixForm' | 'fixNote'>> {
  if (!declaresByEmphasis(market)) return { proposedContainsLine: ev.proposedContainsLine ?? '', proposedIngredients: ev.recipeAfter ?? '', fixForm: 'contains_line' };
  const list = ev.proposedIngredients?.includes('**') ? ev.proposedIngredients : emphasizeAllergens(ev.recipeAfter ?? '', { ...(await ruleOptions()), market }).text;
  return { proposedContainsLine: '', proposedIngredients: list, fixForm: 'emphasis', fixNote: formatContainsLine([], market).note ?? undefined };
}

export async function listHolds(filters: { line?: string; supplier?: string; allergen?: string; includeAnswered?: boolean; product?: string } = {}): Promise<HoldList> {
  const site = await siteUrl();
  const rows = await Promise.all((await repo.openHolds()).map((h) => holdRow(h, site)));
  const all = rows;
  const pf = filters.product?.toLowerCase();
  const holds = all.filter((r) => (!filters.line || r.line === filters.line) && (!filters.supplier || r.supplier === filters.supplier) && (!filters.allergen || r.allergen === filters.allergen) && (!pf || r.product.toLowerCase().includes(pf) || r.gtin === filters.product));
  const passes: PassRow[] = [];
  for (const c of await repo.recentChanges(20)) {
    if (c.status !== 'passed') continue;
    const res = repo.safeJson<ChangeResult | null>(c.result_json, null);
    passes.push({ changeId: c.id, requestKey: c.request_key, requestUrl: `${site}/browse/${c.request_key}`, at: fromSqlDate(c.updated_at), reason: res?.passReason ?? 'No allergen change' });
  }
  return {
    holds,
    passes: passes.slice(0, 7),
    waiting: (await repo.waitingChanges()).map((c): WaitingRow => {
      const res = repo.safeJson<ChangeResult | null>(c.result_json, null);
      return { changeId: c.id, requestKey: c.request_key, requestUrl: `${site}/browse/${c.request_key}`, at: fromSqlDate(c.updated_at), status: c.status as WaitingRow['status'], reason: c.status === 'error' ? 'The check stopped with an error. Retry it.' : (res?.gaps?.map((g) => g.text).join(' ') || 'Needs a person to finish it.') };
    }),
    filters: {
      lines: [...new Set(all.map((r) => r.line).filter(Boolean))].sort(),
      suppliers: [...new Set(all.map((r) => r.supplier).filter(Boolean))].sort(),
      allergens: [...new Set(all.map((r) => r.allergen))].sort(),
    },
    enforced: await enforced(),
  };
}

export async function answerHistory(holdIds: string[]): Promise<AnswerRow[]> {
  const rows = await repo.answersForHolds(holdIds);
  return Promise.all(rows.map(async (a) => ({ id: a.id, holdId: a.hold_id, account: await person(a.account), choice: a.choice as AnswerRow['choice'], reason: a.reason, newContainsLine: a.new_contains_line ?? undefined, newIngredients: a.new_ingredients ?? undefined, createdAt: fromSqlDate(a.created_at) })));
}

export async function changePanel(issueKey: string): Promise<ChangePanel> {
  const own = await repo.changeByRequest(issueKey);
  const ch = own ?? (await repo.changeRepeatedBy(issueKey));
  const site = await siteUrl();
  if (!ch) return { changeId: null, requestKey: issueKey, status: 'none', note: '', fields: [], dropped: [], unclear: [], diff: { added: [], removed: [], unknown: [] }, impact: [], events: [] };
  const res = repo.safeJson<ChangeResult | null>(ch.result_json, null);
  const settings = await getSettings();
  const edits = new Map((res?.edits ?? []).map((e) => [e.path, e]));
  const fields: ClaimField[] = (res?.fields ?? []).map((f) => ({ path: f.path, label: fieldLabel(f.path), value: f.value, quote: f.quote, span: f.span, edited: edits.has(f.path) ? { by: edits.get(f.path)!.by, at: edits.get(f.path)!.at } : undefined }));
  const impact: ImpactRow[] = (res?.impact ?? []).map((i) => ({ product: i.product, gtin: i.gtin, line: i.line, labelVersion: i.labelVersion, containsLine: i.containsLine, printJobs: i.printJobs.map((j) => ({ issueKey: j.issueKey, url: `${site}/browse/${j.issueKey}`, status: j.status, outcome: j.outcome })) }));
  const evs = await repo.events(ch.id);
  return {
    changeId: ch.id,
    requestKey: ch.request_key,
    repeats: own ? undefined : { requestKey: ch.request_key, url: `${site}/browse/${ch.request_key}` },
    status: (ch.status as ChangePanel['status']) ?? 'queued',
    stage: ch.stage,
    note: ch.note_text,
    fields,
    dropped: res?.dropped ?? [],
    unclear: res?.unclear ?? [],
    diff: {
      added: (res?.diff.added ?? []).map((a) => ({ allergen: a.allergen, allergenLabel: allergenLabel(a.allergen, settings.market), hits: a.hits })),
      removed: (res?.diff.removed ?? []).map((a) => ({ allergen: a, allergenLabel: allergenLabel(a, settings.market) })),
      unknown: res?.diff.unknown ?? [],
    },
    impact,
    events: evs.map((e) => ({ stage: e.stage, at: e.at, summary: String(e.payload?.summary ?? e.stage) })),
    llm: res?.extraction ? { model: res.extraction.model, ms: res.extraction.ms, fallback: res.extraction.fallback } : undefined,
    passReason: res?.passReason ?? undefined,
    unscheduled: res?.unscheduled?.length ? res.unscheduled : undefined,
    unlabelled: res?.unlabelled?.length ? res.unlabelled : undefined,
    sender: res?.sender ?? undefined,
    confirmed: res?.confirmed,
    gaps: ch.status === 'needs_input' && res?.gaps?.length ? res.gaps : undefined,
    handChecked: res?.handChecked,
  };
}
