// Supplier statements: when each ingredient statement was dated and when it is due for review, a request
// that asks the supplier to reconfirm, and a what-if preview of an alternate supplier's statement.
// It reminds and records; it does not verify suppliers.
import { useRef, useState, type FormEvent } from 'react';
import type { StatementRow, StatementView, WhatIfView } from '@shared/registerTypes';
import { statementCsv } from '@shared/registers';
import * as api from '../api';
import { ErrorState, JiraLink, Lozenge, Spinner, errorText, useResource } from '../components/ui';
import { ExportBar } from '../components/ExportBar';
import { LawFor } from '../components/LawFor';
import { Info, Warning } from '../components/icons';
import { stamp } from '../lib/download';
import { RecallWatch } from './RecallWatch';

type Nav = (path: string) => void;

function StatusLoz({ r }: { r: StatementRow }) {
  if (r.status === 'overdue') return <Lozenge tone="danger">Overdue by {-(r.daysLeft ?? 0)} day{r.daysLeft === -1 ? '' : 's'}</Lozenge>;
  if (r.status === 'due_soon') return <Lozenge tone="warning">Due in {r.daysLeft} day{r.daysLeft === 1 ? '' : 's'}</Lozenge>;
  if (r.status === 'requested') return <Lozenge tone="info">Asked to reconfirm</Lozenge>;
  if (r.status === 'no_date') return <Lozenge>No date on file</Lozenge>;
  return <Lozenge tone="success">Current</Lozenge>;
}

function DatesEditor({ row, onSaved, onCancel }: { row: StatementRow; onSaved: (v: StatementView) => void; onCancel: () => void }) {
  const [statementDate, setStatementDate] = useState(row.statementDate ?? '');
  const [reviewBy, setReviewBy] = useState(row.reviewBy ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const id = `st-${row.ingredientId}`;
  return (
    <form
      className="mc-stack mc-box"
      aria-label={`Statement dates for ${row.ingredient}`}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
          onSaved(await api.saveStatementDates({ ingredientId: row.ingredientId, statementDate, reviewBy }));
        } catch (x) {
          setErr(errorText(x));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="mc-row">
        <div className="mc-field">
          <label className="mc-label" htmlFor={`${id}-date`}>
            Statement date
          </label>
          <input id={`${id}-date`} type="date" className="mc-input" value={statementDate} onChange={(e) => setStatementDate(e.target.value)} />
        </div>
        <div className="mc-field">
          <label className="mc-label" htmlFor={`${id}-review`}>
            Review by
          </label>
          <input id={`${id}-review`} type="date" className="mc-input" value={reviewBy} onChange={(e) => setReviewBy(e.target.value)} />
        </div>
      </div>
      {err ? (
        <p className="mc-small mc-warning-text" role="alert">
          {err}
        </p>
      ) : null}
      <div className="mc-row">
        <button type="submit" className="mc-btn mc-btn--primary mc-btn--small" disabled={busy}>
          Save dates
        </button>
        <button type="button" className="mc-btn mc-btn--subtle mc-btn--small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function ReplyForm({ row, onDone, onCancel }: { row: StatementRow; onDone: (msg: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const id = `reply-${row.ingredientId}`;
  return (
    <form
      className="mc-stack mc-box"
      aria-label={`Supplier reply for ${row.ingredient}`}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
          const r = await api.checkReconfirmationReply({ ingredientId: row.ingredientId, text: text.trim() || undefined });
          onDone(`The reply on ${r.requestKey} is being checked like any supplier note. Its change panel shows the result.`);
        } catch (x) {
          setErr(errorText(x));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="mc-field">
        <label className="mc-label" htmlFor={id}>
          The supplier&apos;s reply (leave empty to read the latest comment on {row.request?.key})
        </label>
        <textarea id={id} className="mc-textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {err ? (
        <p className="mc-small mc-warning-text" role="alert">
          {err}
        </p>
      ) : null}
      <div className="mc-row">
        <button type="submit" className="mc-btn mc-btn--primary mc-btn--small" disabled={busy}>
          Check the reply
        </button>
        <button type="button" className="mc-btn mc-btn--subtle mc-btn--small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function WhatIf({ rows, picked, onPick }: { rows: StatementRow[]; picked: string; onPick: (id: string) => void }) {
  const [statement, setStatement] = useState('');
  const [printedName, setPrintedName] = useState('');
  const [res, setRes] = useState<WhatIfView | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ing = rows.find((r) => r.ingredientId === picked);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      setRes(await api.whatIf({ ingredientId: picked, statement, printedName: printedName.trim() || undefined }));
    } catch (x) {
      setRes(null);
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mc-card mc-stack" aria-labelledby="mc-whatif-title" data-testid="what-if" id="mc-whatif">
      <h2 className="mc-h2" id="mc-whatif-title" tabIndex={-1}>
        Try another supplier&apos;s statement
      </h2>
      <p className="mc-p mc-subtle">Before you switch supplier, paste the new supplier&apos;s ingredient statement: see which products change, the Contains line each would need and what to ask first. A preview only: nothing is held or created.</p>
      <form className="mc-stack" onSubmit={submit} aria-label="What-if preview">
        <div className="mc-row">
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-wi-ing">
              Ingredient to replace
            </label>
            <select id="mc-wi-ing" className="mc-select" value={picked} onChange={(e) => onPick(e.target.value)} required>
              <option value="">Choose an ingredient</option>
              {[...rows]
                .sort((a, b) => a.ingredient.localeCompare(b.ingredient))
                .map((r) => (
                  <option key={r.ingredientId} value={r.ingredientId}>
                    {r.ingredient} ({r.itemCode}, {r.supplier})
                  </option>
                ))}
            </select>
          </div>
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-wi-name">
              Name on the label (optional)
            </label>
            <input id="mc-wi-name" className="mc-input" value={printedName} onChange={(e) => setPrintedName(e.target.value)} placeholder="e.g. Roasted peanuts" />
          </div>
        </div>
        {ing ? (
          <p className="mc-small mc-subtle">
            On file today: <span className="mc-mono">{ing.statement}</span>
          </p>
        ) : null}
        <div className="mc-field">
          <label className="mc-label" htmlFor="mc-wi-statement">
            The new supplier&apos;s ingredient statement
          </label>
          <textarea id="mc-wi-statement" className="mc-textarea" rows={3} value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="e.g. Roasted peanuts, salt, sunflower oil" required />
        </div>
        <div className="mc-row">
          <button type="submit" className="mc-btn mc-btn--primary" disabled={busy || !picked} data-testid="what-if-run">
            Preview the change
          </button>
        </div>
      </form>
      {err ? (
        <p className="mc-small mc-warning-text" role="alert">
          {err}
        </p>
      ) : null}
      <div aria-live="polite" data-testid="what-if-result">
        {res ? (
          <div className="mc-stack">
            <p className="mc-p">
              <strong>{res.summary}</strong>
            </p>
            {res.added.length ? (
              <ul className="mc-list">
                {res.added.map((a) => (
                  <li key={a.id}>
                    Adds {a.label.toLowerCase()}: {a.matched.map((m) => <mark key={m} className="mc-match">{m}</mark>)} · rule <code className="mc-mono">{a.ruleIds.join(', ')}</code>
                    {a.sources[0] ? (
                      <>
                        {' '}
                        · <JiraLink href={a.sources[0].url} newTab>{a.sources[0].label}</JiraLink>
                        <LawFor url={a.sources[0].url} market={res.market} />
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {res.unknowns.length ? (
              <ul className="mc-list" aria-label="Ask the supplier first">
                {res.unknowns.map((u) => (
                  <li key={u.term}>
                    <Warning size={16} /> {u.why}
                  </li>
                ))}
              </ul>
            ) : null}
            {res.products.length ? (
              <div className="mc-table-wrap">
                <table className="mc-table" data-testid="what-if-products">
                  <caption className="mc-sr-only">Products that use {res.ingredient.name}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Printed Contains line</th>
                      <th scope="col">Contains line it would need</th>
                      <th scope="col">Open print jobs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {res.products.map((p) => (
                      <tr key={p.productId}>
                        <th scope="row">
                          {p.product}
                          <div className="mc-small mc-muted">{p.line}</div>
                        </th>
                        <td>{p.containsLine || <span className="mc-subtle">(none)</span>}</td>
                        <td>{p.changesLabel ? <strong>{p.proposedContainsLine}</strong> : <span className="mc-subtle">No change</span>}</td>
                        <td>{p.printJobs.map((j) => `${j.issueKey} (${j.status})`).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <p className="mc-small mc-subtle" role="note">
              <Info size={16} /> {res.note}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function StatementsPage({ nav }: { nav?: Nav }) {
  const r = useResource(() => api.getStatements(), []);
  const [view, setView] = useState<StatementView | null>(null);
  const [editing, setEditing] = useState('');
  const [replying, setReplying] = useState('');
  const [announce, setAnnounce] = useState('');
  const [rowErr, setRowErr] = useState<{ id: string; msg: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [whatIfId, setWhatIfId] = useState('');
  const whatIfRef = useRef<HTMLDivElement>(null);
  const v = view ?? r.data;

  const act = async (id: string, fn: () => Promise<string>) => {
    setBusy(id);
    setRowErr(null);
    try {
      setAnnounce(await fn());
    } catch (x) {
      setRowErr({ id, msg: errorText(x) });
    } finally {
      setBusy('');
    }
  };
  const tryAnother = (id: string) => {
    setWhatIfId(id);
    whatIfRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    document.getElementById('mc-whatif-title')?.focus();
  };

  return (
    <div className="mc-stack mc-stack--xl" data-testid="statements-page">
      <div className="mc-stack">
        <h1 className="mc-h1">Supplier statements</h1>
        <p className="mc-lead">When each supplier&apos;s ingredient statement was dated and when to ask for it again. May Contain reminds and records; it does not verify suppliers.</p>
      </div>
      <div className="mc-sr-only" role="status" aria-live="polite" data-testid="statements-live">
        {announce}
      </div>
      {r.error && !v ? <ErrorState error={r.error} onRetry={r.reload} /> : null}
      {!v && !r.error ? <Spinner /> : null}
      {v && !v.rows.length ? (
        <div className="mc-empty" data-testid="statements-empty">
          <span className="mc-empty__icon">
            <Info size={40} />
          </span>
          <h2 className="mc-h2">No ingredients yet</h2>
          <p className="mc-p mc-subtle">Each ingredient&apos;s statement date and review-by date show here. Import your ingredients with the statement_date and review_by columns filled in, or build the demo from Start.</p>
          {nav ? (
            <div className="mc-row">
              <button type="button" className="mc-btn" onClick={() => nav('/')}>
                Go to Start
              </button>
              <button type="button" className="mc-btn" onClick={() => nav('/import?kind=ingredients')}>
                Import ingredients
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {v && v.rows.length ? (
        <>
          <div className="mc-metrics" role="group" aria-label="Summary">
            <div className="mc-metric">
              <span className="mc-metric__value">{v.counts.overdue}</span>
              <span className="mc-metric__label">Overdue</span>
            </div>
            <div className="mc-metric">
              <span className="mc-metric__value">{v.counts.due_soon}</span>
              <span className="mc-metric__label">Due in {v.dueWithinDays} days</span>
            </div>
            <div className="mc-metric">
              <span className="mc-metric__value">{v.counts.requested}</span>
              <span className="mc-metric__label">Asked to reconfirm</span>
            </div>
            <div className="mc-metric">
              <span className="mc-metric__value">{v.counts.no_date}</span>
              <span className="mc-metric__label">No date on file</span>
            </div>
            <div className="mc-metric">
              <span className="mc-metric__value">{v.counts.current}</span>
              <span className="mc-metric__label">Current</span>
            </div>
          </div>
          <div className="mc-section-title">
            <h2 className="mc-h2">Statements on file</h2>
            <ExportBar label="Export the statements" filename={`supplier-statements-${stamp()}`} csv={() => statementCsv(v)} />
          </div>
          {!v.canRequest ? <p className="mc-small mc-subtle">Only a Jira admin or someone who can see the Label print project can change dates or ask a supplier to reconfirm.</p> : null}
          <div className="mc-table-wrap">
            <table className="mc-table" data-testid="statements">
              <caption className="mc-sr-only">Supplier statements with their dates, sorted with overdue first</caption>
              <thead>
                <tr>
                  <th scope="col">Ingredient</th>
                  <th scope="col">Statement date</th>
                  <th scope="col">Review by</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="mc-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {v.rows.map((x) => (
                  <tr key={x.ingredientId} data-testid="statement-row" data-status={x.status}>
                    <th scope="row">
                      {x.ingredient}
                      <div className="mc-small mc-muted">
                        {x.itemCode} · {x.supplier} · in {x.usedIn} product{x.usedIn === 1 ? '' : 's'}
                      </div>
                    </th>
                    <td>{x.statementDate ?? '-'}</td>
                    <td>{x.reviewBy ?? '-'}</td>
                    <td>
                      <StatusLoz r={x} />
                      {x.request ? (
                        <div className="mc-small">
                          {x.request.url ? <JiraLink href={x.request.url}>{x.request.key}</JiraLink> : x.request.key}
                          {x.request.changeStatus ? ` · reply ${x.request.changeStatus}` : ''}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      {editing === x.ingredientId ? (
                        <DatesEditor
                          row={x}
                          onCancel={() => setEditing('')}
                          onSaved={(nv) => {
                            setView(nv);
                            setEditing('');
                            setAnnounce(`Dates saved for ${x.ingredient}.`);
                          }}
                        />
                      ) : replying === x.ingredientId ? (
                        <ReplyForm
                          row={x}
                          onCancel={() => setReplying('')}
                          onDone={(msg) => {
                            setReplying('');
                            setAnnounce(msg);
                            r.reload();
                            setView(null);
                          }}
                        />
                      ) : (
                        <div className="mc-row">
                          {v.canRequest && x.status !== 'requested' ? (
                            <button
                              type="button"
                              className={`mc-btn mc-btn--small${x.status === 'overdue' || x.status === 'due_soon' ? ' mc-btn--primary' : ''}`}
                              disabled={busy === x.ingredientId}
                              onClick={() =>
                                act(x.ingredientId, async () => {
                                  const res = await api.requestReconfirmation(x.ingredientId);
                                  setView(null);
                                  r.reload();
                                  return `${res.requestKey} asks ${x.supplier} to reconfirm ${x.ingredient}.`;
                                })
                              }
                            >
                              Request reconfirmation<span className="mc-sr-only"> for {x.ingredient}</span>
                            </button>
                          ) : null}
                          {v.canRequest && x.status === 'requested' ? (
                            <>
                              <button type="button" className="mc-btn mc-btn--small" onClick={() => setReplying(x.ingredientId)}>
                                Check the reply<span className="mc-sr-only"> for {x.ingredient}</span>
                              </button>
                              <button
                                type="button"
                                className="mc-btn mc-btn--small mc-btn--subtle"
                                disabled={busy === x.ingredientId}
                                onClick={() =>
                                  act(x.ingredientId, async () => {
                                    setView(await api.markReconfirmed({ ingredientId: x.ingredientId, months: 12 }));
                                    return `${x.ingredient} reconfirmed today; review again in 12 months.`;
                                  })
                                }
                              >
                                No change: mark reconfirmed<span className="mc-sr-only"> for {x.ingredient}</span>
                              </button>
                            </>
                          ) : null}
                          {v.canRequest ? (
                            <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" onClick={() => setEditing(x.ingredientId)}>
                              Edit dates<span className="mc-sr-only"> for {x.ingredient}</span>
                            </button>
                          ) : null}
                          <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" onClick={() => tryAnother(x.ingredientId)}>
                            Try another supplier<span className="mc-sr-only"> for {x.ingredient}</span>
                          </button>
                        </div>
                      )}
                      {rowErr?.id === x.ingredientId ? (
                        <p className="mc-small mc-warning-text" role="alert">
                          {rowErr.msg}
                        </p>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecallWatch onAsked={setAnnounce} />
          <div ref={whatIfRef}>
            <WhatIf rows={v.rows} picked={whatIfId} onPick={setWhatIfId} />
          </div>
        </>
      ) : null}
    </div>
  );
}
