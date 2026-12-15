// Audit evidence: every supplier change in a date range with the fields read (and their quotes), the rule
// hits and sources, the holds, who answered, when, why, the linked Label update and the release time, plus
// the other recorded decisions. Read-only.
import * as repo from '../db/repo';
import { fromSqlDate } from '../db/sql';
import { person } from '../jira/holds';
import { canBrowseProject } from '../jira/access';
import { siteUrl, type ChangeResult } from '../pipeline/process';
import { allergenLabel } from '../pipeline/evaluate';
import { fieldLabel } from '../views';
import { getSettings } from '../settings';
import { UserError } from '../answers';
import { AUDIT_NOTE, auditDetail } from '../shared/registers';
import type { AuditChangeRow, AuditOtherRow, AuditView } from '../shared/registerTypes';
import { requireCoordinator } from './labelCheck';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 400;
const MAX_CHANGES = 500;
const MAX_ROWS = 1000;

export function auditRange(from: unknown, to: unknown): { from: string; to: string; lo: string; hi: string } {
  const f = String(from ?? '');
  const t = String(to ?? '');
  if (!DAY.test(f) || !DAY.test(t) || Number.isNaN(Date.parse(f)) || Number.isNaN(Date.parse(t))) throw new UserError('bad_date', 'Use dates in the form YYYY-MM-DD.');
  if (t < f) throw new UserError('bad_range', 'The end date is before the start date.');
  const days = (Date.parse(t) - Date.parse(f)) / 86400000;
  if (days > MAX_DAYS) throw new UserError('bad_range', `Pick at most ${MAX_DAYS} days at a time.`);
  const next = new Date(Date.parse(t) + 86400000).toISOString().slice(0, 10);
  return { from: f, to: t, lo: `${f} 00:00:00`, hi: `${next} 00:00:00` };
}

export async function getAudit(accountId: string | undefined, fromIn: unknown, toIn: unknown): Promise<AuditView> {
  await requireCoordinator(accountId, 'export the audit record');
  const { from, to, lo, hi } = auditRange(fromIn, toIn);
  const site = await siteUrl();
  const { market } = await getSettings();
  const browse = new Map<string, boolean>();
  const canSee = async (key: string) => {
    const p = key.split('-')[0] ?? '';
    if (!browse.has(p)) browse.set(p, await canBrowseProject(accountId, p));
    return browse.get(p)!;
  };
  const names = new Map<string, string>();
  const who = async (id: string) => {
    if (!id || id === 'trigger') return id === 'trigger' ? 'Jira (status change)' : '';
    if (!names.has(id)) names.set(id, (await person(id).catch(() => ({ displayName: id }))).displayName);
    return names.get(id)!;
  };

  const changes: AuditChangeRow[] = [];
  const found = await repo.changesBetween(lo, hi, MAX_CHANGES + 1);
  const rows = await repo.auditBetween(lo, hi, MAX_ROWS + 1);
  for (const c of found.slice(0, MAX_CHANGES)) {
    if (!c.request_key || !(await canSee(c.request_key))) continue;
    const res = repo.safeJson<ChangeResult | null>(c.result_json, null);
    const fields = (res?.fields ?? []).map((f) => ({ label: fieldLabel(f.path), value: f.value, quote: f.quote }));
    const rules = [
      ...(res?.diff.added ?? []).flatMap((a) => a.hits.map((h) => ({ allergen: allergenLabel(a.allergen, market), words: h.matchedText, ruleId: h.ruleId, source: h.citation?.label ?? '' }))),
      ...(res?.diff.unknown ?? []).map((u) => ({ allergen: 'Unknown', words: u.term, ruleId: 'unknown', source: u.reason })),
    ];
    const holdRows = await repo.holdsForChange(c.id);
    const answers = await repo.answersForHolds(holdRows.map((h) => h.id));
    const holds: AuditChangeRow['holds'] = [];
    for (const h of holdRows.sort((a, b) => a.issue_key.localeCompare(b.issue_key) || a.allergen.localeCompare(b.allergen))) {
      if (!(await canSee(h.issue_key))) continue;
      const p = await repo.product(h.product_id);
      const ev = repo.safeJson<any>(h.evidence_json, {});
      const as = answers.filter((a) => a.hold_id === h.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
      holds.push({
        issueKey: h.issue_key,
        product: p?.name ?? ev.product ?? h.product_id,
        allergen: h.kind === 'unknown' ? `Unknown: ${ev.term ?? 'needs a breakdown'}` : allergenLabel(h.allergen, h.market || market),
        owner: await who(h.backup_account ?? h.owner_account),
        openedAt: fromSqlDate(h.opened_at),
        answers: await Promise.all(as.map(async (a) => ({ by: await who(a.account), at: fromSqlDate(a.created_at), choice: a.choice, reason: a.reason, containsLine: a.new_contains_line ?? undefined }))),
        labelUpdate: h.label_update_key && (await canSee(h.label_update_key)) ? h.label_update_key : undefined,
        releasedAt: h.state === 'answered' && h.answered_at ? fromSqlDate(h.answered_at) : undefined,
        state: h.state,
      });
    }
    const added = (res?.diff.added ?? []).map((a) => allergenLabel(a.allergen, market).toLowerCase());
    changes.push({
      requestKey: c.request_key,
      requestUrl: `${site}/browse/${c.request_key}`,
      receivedAt: fromSqlDate(c.created_at),
      status: c.status,
      supplier: res?.fields.find((f) => f.path === 'supplier')?.value ?? '',
      summary: res?.passReason ?? (added.length ? `Adds ${added.join(', ')}` : res?.diff.unknown.length ? 'Needs a breakdown' : c.status),
      fields,
      rules,
      holds,
      passReason: res?.passReason,
    });
  }

  const other: AuditOtherRow[] = [];
  for (const a of rows.slice(0, MAX_ROWS)) {
    const payload = repo.safeJson<any>(a.payload_json, {});
    const keys = [payload?.issueKey, payload?.requestKey].filter((k): k is string => typeof k === 'string' && /^[A-Z][A-Z0-9]+-\d+$/.test(k));
    let visible = true;
    for (const k of keys) if (!(await canSee(k))) visible = false;
    if (!visible) continue;
    other.push({ at: fromSqlDate(a.created_at), kind: a.kind, by: await who(a.account), detail: auditDetail(a.kind, payload) });
  }
  // A record that stops short must say so
  const cut = [found.length > MAX_CHANGES ? `supplier changes after ${fromSqlDate(found[MAX_CHANGES - 1]!.created_at).slice(0, 10)}` : '', rows.length > MAX_ROWS ? `other decisions after ${fromSqlDate(rows[MAX_ROWS - 1]!.created_at).slice(0, 10)}` : ''].filter(Boolean);
  return { from, to, generatedAt: new Date().toISOString(), changes, other, note: AUDIT_NOTE, ...(cut.length ? { incomplete: `This period holds more than one export can carry. Not included: ${cut.join(' and ')}. Export a shorter period for the rest.` } : {}) };
}
