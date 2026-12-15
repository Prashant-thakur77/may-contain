// Audit record: every supplier change in a date range with what was read (and the quotes), the rule hits,
// the holds, who answered, when, why, the Label update and the release time, plus the other decisions.
import { useState, type FormEvent } from 'react';
import type { AuditChangeRow, AuditView } from '@shared/registerTypes';
import { answerText, auditCsv, auditKindLabel } from '@shared/registers';
import * as api from '../api';
import { Banner, ErrorState, JiraLink, Lozenge, Spinner, useResource } from '../components/ui';
import { ExportBar } from '../components/ExportBar';
import { Info } from '../components/icons';
import { formatWhen } from '../lib/format';
import { printableHtml, stamp } from '../lib/download';

type Nav = (path: string) => void;

const day = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => day(new Date(Date.now() - n * 86400000));

function statusTone(s: string) {
  if (s === 'held') return 'danger' as const;
  if (s === 'passed') return 'success' as const;
  if (s === 'error') return 'warning' as const;
  return 'neutral' as const;
}

function printable(v: AuditView) {
  const changeRows: unknown[][] = [];
  for (const c of v.changes) {
    const head = [c.requestKey, formatWhen(c.receivedAt), c.supplier, c.summary, c.fields.map((f) => `${f.label}: "${f.quote}"`).join('; '), c.rules.map((r) => `${r.allergen}: "${r.words}" ${r.ruleId} (${r.source})`).join('; ')];
    if (!c.holds.length) changeRows.push([...head, '', '', c.passReason ?? c.status, '']);
    for (const h of c.holds) {
      const answers = h.answers.map((a) => `${answerText(a.choice)} by ${a.by}, ${formatWhen(a.at)}: ${a.reason}${a.containsLine ? ` (Contains line: ${a.containsLine})` : ''}`).join('; ') || `Open (${h.state})`;
      changeRows.push([...head, `${h.issueKey} ${h.product}`, h.allergen, answers, [h.labelUpdate ? `Label update ${h.labelUpdate}` : '', h.releasedAt ? `released ${formatWhen(h.releasedAt)}` : ''].filter(Boolean).join(', ')]);
    }
  }
  return printableHtml(
    `Allergen change record, ${v.from} to ${v.to}`,
    [...(v.incomplete ? [`INCOMPLETE. ${v.incomplete}`] : []), v.note, `Generated ${formatWhen(v.generatedAt)}. ${v.changes.length} supplier change${v.changes.length === 1 ? '' : 's'}, ${v.other.length} other recorded decision${v.other.length === 1 ? '' : 's'}.`],
    [
      { caption: 'Supplier changes', header: ['Request', 'Received', 'Supplier', 'Change', 'Fields read (quotes)', 'Rule hits', 'Print job', 'Allergen', 'Answers', 'Label update and release'], rows: changeRows },
      { caption: 'Other decisions', header: ['When', 'What', 'Who', 'Detail'], rows: v.other.map((o) => [formatWhen(o.at), auditKindLabel(o.kind), o.by, o.detail]) },
    ],
    ['The quotes are the supplier\'s own words; allergen decisions come from the rule table named in each row.'],
  );
}

function ChangeCard({ c }: { c: AuditChangeRow }) {
  const id = `mc-audit-${c.requestKey}`;
  return (
    <article className="mc-card mc-stack" aria-labelledby={id} data-testid="audit-change">
      <div className="mc-row mc-row--between">
        <h3 className="mc-h3" id={id}>
          {c.requestUrl ? <JiraLink href={c.requestUrl}>{c.requestKey}</JiraLink> : c.requestKey}
          {c.supplier ? ` · ${c.supplier}` : ''}
        </h3>
        <Lozenge tone={statusTone(c.status)}>{c.status}</Lozenge>
      </div>
      <p className="mc-small mc-subtle">
        Received {formatWhen(c.receivedAt)} · {c.summary}
      </p>
      {c.fields.length ? (
        <div className="mc-table-wrap">
          <table className="mc-table">
            <caption className="mc-sr-only">Fields read from the note for {c.requestKey}, with the quote each came from</caption>
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Value</th>
                <th scope="col">Quote from the note</th>
              </tr>
            </thead>
            <tbody>
              {c.fields.map((f, i) => (
                <tr key={i}>
                  <th scope="row">{f.label}</th>
                  <td>{f.value}</td>
                  <td>
                    <q>{f.quote}</q>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {c.rules.length ? (
        <ul className="mc-list mc-small" aria-label={`Rule hits for ${c.requestKey}`}>
          {c.rules.map((r, i) => (
            <li key={i}>
              {r.allergen}: <mark className="mc-match">{r.words}</mark> · rule <code className="mc-mono">{r.ruleId}</code> · {r.source}
            </li>
          ))}
        </ul>
      ) : null}
      {c.holds.length ? (
        <div className="mc-table-wrap">
          <table className="mc-table">
            <caption className="mc-sr-only">Holds, answers and release for {c.requestKey}</caption>
            <thead>
              <tr>
                <th scope="col">Print job</th>
                <th scope="col">Allergen</th>
                <th scope="col">Owner</th>
                <th scope="col">Answer</th>
                <th scope="col">Label update</th>
                <th scope="col">Released</th>
              </tr>
            </thead>
            <tbody>
              {c.holds.map((h, i) => (
                <tr key={i} data-testid="audit-hold">
                  <th scope="row">
                    {h.issueKey}
                    <span className="mc-small mc-subtle"> {h.product}</span>
                  </th>
                  <td>{h.allergen}</td>
                  <td>
                    {h.owner}
                    <span className="mc-small mc-subtle"> held {formatWhen(h.openedAt)}</span>
                  </td>
                  <td>
                    {h.answers.length
                      ? h.answers.map((a, j) => (
                          <div key={j}>
                            <strong>{answerText(a.choice)}</strong> by {a.by}, {formatWhen(a.at)}
                            {a.reason ? <div className="mc-small">Reason: {a.reason}</div> : null}
                            {a.containsLine ? <div className="mc-small">New Contains line: {a.containsLine}</div> : null}
                          </div>
                        ))
                      : <span className="mc-subtle">Not answered yet</span>}
                  </td>
                  <td>{h.labelUpdate ?? ''}</td>
                  <td>{h.releasedAt ? formatWhen(h.releasedAt) : <span className="mc-subtle">{h.state === 'awaiting_label' ? 'Waiting for the label update' : 'Still held'}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mc-small">{c.passReason ? `Nothing held: ${c.passReason}` : 'Nothing held.'}</p>
      )}
    </article>
  );
}

export function AuditPage({ nav }: { nav?: Nav }) {
  const [draft, setDraft] = useState({ from: daysAgo(90), to: day(new Date()) });
  const [range, setRange] = useState(draft);
  const r = useResource(() => api.getAudit(range.from, range.to), [range.from, range.to]);
  const v = r.data;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setRange({ ...draft });
  };
  const holds = v ? v.changes.reduce((n, c) => n + c.holds.length, 0) : 0;
  return (
    <div className="mc-stack mc-stack--xl" data-testid="audit-page">
      <div className="mc-stack">
        <h1 className="mc-h1">Audit record</h1>
        <p className="mc-lead">A record of each change and decision for your auditor: what the supplier wrote, what the rules found, who answered, when and why.</p>
      </div>
      <form className="mc-filters mc-noprint" onSubmit={submit} aria-label="Date range">
        <div className="mc-field">
          <label className="mc-label" htmlFor="mc-audit-from">
            From
          </label>
          <input id="mc-audit-from" type="date" className="mc-input" value={draft.from} max={draft.to} onChange={(e) => setDraft({ ...draft, from: e.target.value })} required />
        </div>
        <div className="mc-field">
          <label className="mc-label" htmlFor="mc-audit-to">
            To
          </label>
          <input id="mc-audit-to" type="date" className="mc-input" value={draft.to} min={draft.from} onChange={(e) => setDraft({ ...draft, to: e.target.value })} required />
        </div>
        <div>
          <button type="submit" className="mc-btn mc-btn--primary" data-testid="audit-show">
            Show the record
          </button>
        </div>
      </form>
      <p className="mc-sr-only" role="status" aria-live="polite" data-testid="audit-live">
        {v ? `${v.from} to ${v.to}: ${v.changes.length} supplier change${v.changes.length === 1 ? '' : 's'}, ${holds} hold${holds === 1 ? '' : 's'}, ${v.other.length} other decision${v.other.length === 1 ? '' : 's'}.` : ''}
      </p>
      {r.error ? <ErrorState error={r.error} onRetry={r.reload} /> : null}
      {!v && !r.error ? <Spinner /> : null}
      {v ? (
        <>
          <div className="mc-row mc-row--between mc-noprint">
            <p className="mc-p" data-testid="audit-summary">
              <strong>{v.changes.length}</strong> supplier change{v.changes.length === 1 ? '' : 's'}, <strong>{holds}</strong> hold{holds === 1 ? '' : 's'} and <strong>{v.other.length}</strong> other decision{v.other.length === 1 ? '' : 's'} from {v.from} to {v.to}.
            </p>
            <ExportBar label="Export the record" filename={`allergen-change-record-${v.from}-to-${v.to}-${stamp()}`} csv={() => auditCsv(v)} printable={() => printable(v)} />
          </div>
          {!v.changes.length && !v.other.length ? (
            <div className="mc-empty" data-testid="audit-empty">
              <span className="mc-empty__icon">
                <Info size={40} />
              </span>
              <h2 className="mc-h2">Nothing recorded in these dates</h2>
              <p className="mc-p mc-subtle">Each supplier change, hold, answer and label update lands here as it happens. Widen the dates, or send a supplier change from Start to see one.</p>
              {nav ? (
                <button type="button" className="mc-btn" onClick={() => nav('/')}>
                  Go to Start
                </button>
              ) : null}
            </div>
          ) : null}
          {v.changes.length ? (
            <section className="mc-stack" aria-labelledby="mc-audit-changes">
              <h2 className="mc-h2" id="mc-audit-changes">
                Supplier changes
              </h2>
              {v.changes.map((c) => (
                <ChangeCard key={c.requestKey + c.receivedAt} c={c} />
              ))}
            </section>
          ) : null}
          {v.other.length ? (
            <section className="mc-stack" aria-labelledby="mc-audit-other">
              <h2 className="mc-h2" id="mc-audit-other">
                Other decisions
              </h2>
              <div className="mc-table-wrap">
                <table className="mc-table" data-testid="audit-other">
                  <thead>
                    <tr>
                      <th scope="col">When</th>
                      <th scope="col">What</th>
                      <th scope="col">Who</th>
                      <th scope="col">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.other.map((o, i) => (
                      <tr key={i}>
                        <td>{formatWhen(o.at)}</td>
                        <th scope="row">{auditKindLabel(o.kind)}</th>
                        <td>{o.by}</td>
                        <td>{o.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
          {v.incomplete ? (
            <Banner tone="warning" title="This export is incomplete" role="alert">
              {v.incomplete}
            </Banner>
          ) : null}
          <p className="mc-small mc-subtle" role="note">
            {v.note} The quotes are the supplier&apos;s own words; each allergen decision names the rule and its source.
          </p>
        </>
      ) : null}
    </div>
  );
}
