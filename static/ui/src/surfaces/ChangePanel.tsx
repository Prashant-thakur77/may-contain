// Change panel on a Supplier change request (agents only): what the note says, field by field,
// each with its exact quote highlighted in the original, then the allergen difference and the impact.
import { useEffect, useState, type ReactNode } from 'react';
import type { ChangePanel as Panel, ClaimField } from '@shared/types';
import * as api from '../api';
import { formatWhen } from '../lib/format';
import { AllergenChip, Banner, ErrorState, JiraLink, Lozenge, Spinner, errorText, useResource } from '../components/ui';
import { ArrowRight, Check, Pencil, Refresh } from '../components/icons';
import { FinishReading } from './FinishReading';

type Outcome = Panel['impact'][number]['printJobs'][number]['outcome'];
const OUTCOME: Record<Outcome, { tone: 'neutral' | 'danger' | 'success'; text: string }> = {
  held: { tone: 'danger', text: 'Held' },
  passed: { tone: 'success', text: 'Passed' },
  already_declared: { tone: 'neutral', text: 'Already declared' },
  answered: { tone: 'neutral', text: 'Already answered' },
  failed: { tone: 'danger', text: 'Not held: stop it by hand' },
};

const STATUS: Record<Panel['status'], { tone: 'neutral' | 'danger' | 'success' | 'warning' | 'info'; text: string }> = {
  queued: { tone: 'neutral', text: 'Queued' },
  running: { tone: 'info', text: 'Running' },
  held: { tone: 'danger', text: 'Held' },
  passed: { tone: 'success', text: 'Passed' },
  needs_input: { tone: 'warning', text: 'Needs input' },
  error: { tone: 'danger', text: 'Error' },
  none: { tone: 'neutral', text: 'Not processed' },
};

/** The note with each field's quote span highlighted. Overlapping spans are merged per character. */
export function HighlightedNote({ note, fields, active, onActive }: { note: string; fields: ClaimField[]; active: string | null; onActive: (p: string | null) => void }) {
  const spans = fields
    .filter((f) => f.span && f.span[1] > f.span[0] && f.span[1] <= note.length)
    .map((f) => ({ path: f.path, s: f.span![0], e: f.span![1] }))
    .sort((a, b) => a.s - b.s || b.e - a.e);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const sp of spans) {
    if (sp.s < at) continue; // nested or overlapping: the outer span already covers it
    if (sp.s > at) parts.push(note.slice(at, sp.s));
    parts.push(
      <mark
        key={`${sp.path}-${sp.s}`}
        data-field={sp.path}
        data-active={active === sp.path || undefined}
        onMouseEnter={() => onActive(sp.path)}
        onMouseLeave={() => onActive(null)}
      >
        {note.slice(sp.s, sp.e)}
      </mark>,
    );
    at = sp.e;
  }
  if (at < note.length) parts.push(note.slice(at));
  return (
    <pre className="mc-note" data-testid="note" tabIndex={0} aria-label="The supplier's note, with quoted parts highlighted">
      {parts}
    </pre>
  );
}

function FieldRow({ f, changeId, active, onActive, onPanel }: { f: ClaimField; changeId: string | null; active: boolean; onActive: (p: string | null) => void; onPanel: (p: Panel) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(f.value);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = `mc-fix-${f.path.replace(/\W/g, '-')}`;
  return (
    <li
      className="mc-fieldrow"
      data-active={active || undefined}
      onMouseEnter={() => onActive(f.path)}
      onMouseLeave={() => onActive(null)}
      onFocus={() => onActive(f.path)}
      onBlur={() => onActive(null)}
      data-testid="field-row"
    >
      <span className="mc-stack" style={{ gap: 0 }}>
        <span className="mc-strong">{f.label}</span>
        <span className="mc-small mc-muted mc-mono">{f.path}</span>
      </span>
      {editing ? (
        <form
          className="mc-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!changeId) return;
            setBusy(true);
            setErr(null);
            try {
              onPanel(await api.fixField(changeId, f.path, value));
              setEditing(false);
            } catch (e2) {
              setErr(errorText(e2));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="mc-sr-only" htmlFor={id}>
            New value for {f.label}
          </label>
          <input id={id} className="mc-input" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
          {err ? <span className="mc-error-text">{err}</span> : null}
          <div className="mc-row">
            <button type="submit" className="mc-btn mc-btn--primary mc-btn--small" disabled={busy}>
              Save and re-check
            </button>
            <button type="button" className="mc-btn mc-btn--subtle mc-btn--small" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
          <span className="mc-help">Saving re-runs matching, rules, impact and owner. The edit is logged.</span>
        </form>
      ) : (
        <span className="mc-stack" style={{ gap: 2 }}>
          <span>
            {f.value}
            {f.edited ? (
              <>
                {' '}
                <Lozenge tone="discovery">Edited</Lozenge>
                <span className="mc-small mc-muted">
                  {' '}
                  by {f.edited.by}, {formatWhen(f.edited.at)}
                </span>
              </>
            ) : null}
          </span>
          <span className="mc-fieldrow__quote">
            {f.span ? <>Quote: “{f.quote}”</> : <>Quote not located in the note</>}
          </span>
        </span>
      )}
      {!editing ? (
        <button type="button" className="mc-btn mc-btn--subtle mc-btn--small" onClick={() => setEditing(true)} aria-label={`Fix ${f.label}`}>
          <Pencil size={14} /> Fix
        </button>
      ) : (
        <span />
      )}
    </li>
  );
}

export function ChangePanel({ issueKey }: { issueKey: string }) {
  const r = useResource(() => api.getChangePanel(issueKey), [issueKey]);
  const [active, setActive] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = r.data;
  const running = p && (p.status === 'queued' || p.status === 'running');

  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => void r.reload(), 700);
    return () => window.clearTimeout(t);
  }, [running, p, r.reload]);

  if (r.error && !p) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!p) return <Spinner />;

  const act = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      await r.reload();
      return true;
    } catch (e) {
      setErr(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const st = STATUS[p.status];

  return (
    <div className="mc-panel" data-testid="change-panel">
      <div className="mc-row mc-row--between">
        <div className="mc-row">
          <span className="mc-strong">Supplier change {p.requestKey}</span>
          <span data-testid="change-status">
            <Lozenge tone={st.tone}>{p.status === 'running' && p.stage ? `Running: ${p.stage}` : st.text}</Lozenge>
          </span>
        </div>
        <span className="mc-small mc-muted">Agents only. The requester sees a receipt and “Under review”.</span>
      </div>

      {p.repeats ? (
        <Banner tone="info" title="Already being checked">
          This request sent the same note as <JiraLink href={p.repeats.url}>{p.repeats.requestKey}</JiraLink>. It is checked once, there, and shown below.
        </Banner>
      ) : null}
      {p.status === 'none' ? <Banner tone="info" title="Not processed yet">May Contain has not read this request. It will as soon as the request is created through the Supplier change request type.</Banner> : null}

      {p.status === 'error' ? (
        <Banner tone="danger" title="Reading this note failed" role="alert">
          <div className="mc-stack">
            <span>{p.events[p.events.length - 1]?.summary ?? 'Nothing was held or passed.'}</span>
            <span>
              <button type="button" className="mc-btn" onClick={() => p.changeId && act(() => api.retryChange(p.changeId!))} disabled={busy}>
                <Refresh size={14} /> Retry
              </button>
            </span>
          </div>
        </Banner>
      ) : null}
      {running ? <Spinner label={p.status === 'queued' ? 'Queued' : `Reading the note${p.stage ? `: ${p.stage}` : ''}`} /> : null}
      {err ? <Banner tone="danger" role="alert" title="That did not work">{err}</Banner> : null}

      {p.gaps?.length ? <FinishReading p={p} act={act} busy={busy} /> : null}
      {p.handChecked ? (
        <p className="mc-p" data-testid="hand-checked">
          <Check size={16} /> Checked by hand by {p.handChecked.by}, {formatWhen(p.handChecked.at)}: {p.handChecked.reason}
        </p>
      ) : null}

      {p.note ? (
        <section className="mc-stack" aria-labelledby="mc-note-h">
          <h2 id="mc-note-h" className="mc-h4">
            The note
          </h2>
          {p.sender && !p.sender.verified ? (
            <p className="mc-p mc-small" data-testid="unverified-sender">
              <Lozenge tone="warning">Unverified sender</Lozenge> {p.sender.address} is not on the trusted supplier domains list in Settings. The note was still
              checked; confirm it with the supplier before acting on it.
            </p>
          ) : null}
          <HighlightedNote note={p.note} fields={p.fields} active={active} onActive={setActive} />
        </section>
      ) : null}

      {p.fields.length ? (
        <section className="mc-stack" aria-labelledby="mc-fields-h">
          <div className="mc-section-title">
            <h2 id="mc-fields-h" className="mc-h4">
              What the note says
            </h2>
            {p.llm ? (
              <span className="mc-small mc-muted">
                {p.llm.model === 'goods-in check' ? 'Copied from the label on the bag by the goods-in check, with no model' : `Read by ${p.llm.model} in ${(p.llm.ms / 1000).toFixed(1)} s${p.llm.fallback ? ' (fallback)' : ''}`}; every field
                checked against the note
              </span>
            ) : null}
          </div>
          <ul className="mc-fields" aria-label="Fields read from the note">
            {p.fields.map((f) => (
              <FieldRow key={f.path} f={f} changeId={p.changeId} active={active === f.path} onActive={setActive} onPanel={(np) => r.setData(np)} />
            ))}
          </ul>
        </section>
      ) : null}

      {p.dropped.length ? (
        <section className="mc-stack" aria-labelledby="mc-dropped-h">
          <h2 id="mc-dropped-h" className="mc-h4">
            Not found in the note
          </h2>
          <ul className="mc-stack" style={{ margin: 0, paddingLeft: 18 }}>
            {p.dropped.map((d) => (
              <li key={d.path} className="mc-subtle">
                <span className="mc-mono">{d.path}</span> = “{d.value}”: dropped. {d.why}
                {d.quote ? <> (claimed quote “{d.quote}”)</> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {p.unclear.length ? (
        <Banner tone="warning" title="Unclear">
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {p.unclear.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </Banner>
      ) : null}

      {p.diff.added.length || p.diff.removed.length || p.diff.unknown.length || p.status === 'passed' ? (
        <section className="mc-stack" aria-labelledby="mc-diff-h">
          <h2 id="mc-diff-h" className="mc-h4">
            Allergen difference
          </h2>
          {p.diff.added.length || p.diff.removed.length || p.diff.unknown.length ? (
            <dl className="mc-kv">
              {p.diff.added.length ? (
                <>
                  <dt>New</dt>
                  <dd className="mc-diff">
                    {p.diff.added.map((a) => (
                      <span key={a.allergen} className="mc-row" style={{ gap: 4 }}>
                        <AllergenChip allergen={a.allergen} label={a.allergenLabel} />
                        {a.hits[0] ? (
                          <span className="mc-small mc-muted">
                            rule <span className="mc-mono">{a.hits[0].ruleId}</span> on “{a.hits[0].matchedText}”
                          </span>
                        ) : null}
                      </span>
                    ))}
                  </dd>
                </>
              ) : null}
              {p.diff.removed.length ? (
                <>
                  <dt>Gone</dt>
                  <dd className="mc-diff">
                    {p.diff.removed.map((a) => (
                      <AllergenChip key={a.allergen} allergen={a.allergen} label={a.allergenLabel} />
                    ))}
                  </dd>
                </>
              ) : null}
              {p.diff.unknown.length ? (
                <>
                  <dt>Unknown</dt>
                  <dd className="mc-stack">
                    {p.diff.unknown.map((u) => (
                      <span key={u.term} className="mc-row" style={{ gap: 6 }}>
                        <AllergenChip allergen="?" label={u.term} />
                        <span className="mc-small mc-subtle">{u.reason}</span>
                      </span>
                    ))}
                  </dd>
                </>
              ) : null}
            </dl>
          ) : (
            <p className="mc-p mc-subtle">
              <Check size={14} /> {p.passReason ?? p.events.find((e) => e.stage === 'Rules')?.summary ?? 'No allergen difference'}.
            </p>
          )}
        </section>
      ) : null}

      {p.unscheduled?.length ? (
        <Banner tone="warning" title="New on the label, with no waiting print job to hold" role="status">
          <div className="mc-stack">
            <span>
              {p.unscheduled.map((u) => `${u.allergens.join(', ')} on ${u.product}`).join('; ')}. Update these labels: the label check opens the Label update. A print job added
              before that is held with this question.
            </span>
            {p.unscheduled.some((u) => u.atPrinter?.length) ? (
              <strong>Already sent to print, so Jira cannot hold it: {p.unscheduled.flatMap((u) => u.atPrinter ?? []).join(', ')}. Stop the print run by hand.</strong>
            ) : null}
          </div>
        </Banner>
      ) : null}

      {p.unlabelled?.length ? (
        <Banner tone="warning" title="Not checked: no current label on file" role="status">
          <div className="mc-stack" data-testid="unlabelled">
            {p.unlabelled.map((u) => (
              <span key={u.product}>
                {u.message}
                {u.printJobs.length ? ` Print job${u.printJobs.length === 1 ? '' : 's'} not checked: ${u.printJobs.join(', ')}.` : ''}
              </span>
            ))}
            <span>Then retry this change, so May Contain compares the label with the recipe.</span>
            {p.changeId ? (
              <span>
                <button type="button" className="mc-btn" onClick={() => act(() => api.retryChange(p.changeId!))} disabled={busy}>
                  <Refresh size={14} /> Retry
                </button>
              </span>
            ) : null}
          </div>
        </Banner>
      ) : null}

      {p.impact.length ? (
        <section className="mc-stack" aria-labelledby="mc-impact-h">
          <h2 id="mc-impact-h" className="mc-h4">
            Impact
          </h2>
          <div className="mc-table-wrap">
            <table className="mc-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Label</th>
                  <th scope="col">Contains line now</th>
                  <th scope="col">Print jobs</th>
                </tr>
              </thead>
              <tbody>
                {p.impact.map((row) => (
                  <tr key={row.gtin}>
                    <td>
                      {row.product}
                      <div className="mc-small mc-muted">{row.line}</div>
                    </td>
                    <td className="mc-nowrap">v{row.labelVersion}</td>
                    <td className="mc-mono mc-small">{row.containsLine}</td>
                    <td>
                      {row.printJobs.length ? (
                        <span className="mc-stack" style={{ gap: 4 }}>
                          {row.printJobs.map((j) => (
                            <span key={j.issueKey} className="mc-row" style={{ gap: 6 }}>
                              <JiraLink href={j.url}>{j.issueKey}</JiraLink>
                              <Lozenge tone={OUTCOME[j.outcome].tone}>{OUTCOME[j.outcome].text}</Lozenge>
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="mc-small mc-muted">None scheduled</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {p.events.length ? (
        <section className="mc-stack" aria-labelledby="mc-stages-h">
          <h2 id="mc-stages-h" className="mc-h4">
            Stages
          </h2>
          <ol className="mc-timeline">
            {p.events.map((e, i) => (
              <li key={`${e.stage}-${i}`} data-latest={i === p.events.length - 1 && running ? 'true' : undefined}>
                <span className="mc-timeline__dot" aria-hidden="true" />
                <span className="mc-strong mc-small">{e.stage}</span>
                <span className="mc-small">
                  {e.summary} <span className="mc-muted">· {formatWhen(e.at)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {p.changeId && !running && p.fields.length > 0 && p.status !== 'error' && p.status !== 'none' ? (
        <div className="mc-row">
          {p.confirmed ? (
            <span className="mc-row mc-subtle">
              <Check size={16} /> Extraction confirmed by {p.confirmed.by}, {formatWhen(p.confirmed.at)}
            </span>
          ) : (
            <button type="button" className="mc-btn mc-btn--primary" onClick={() => act(() => api.confirmExtraction(p.changeId!))} disabled={busy}>
              Confirm extraction
            </button>
          )}
          <span className="mc-small mc-muted">
            Something wrong? Use <span className="mc-strong">Fix</span> on a field <ArrowRight size={12} style={{ verticalAlign: -1 }} /> the checks re-run.
          </span>
        </div>
      ) : null}
    </div>
  );
}
