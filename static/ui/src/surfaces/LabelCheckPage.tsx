// Label check: every current label against today's recipe, plus the register of precautionary lines and claims.
import { useMemo, useState } from 'react';
import type { FindingView, LabelCheckRow, LabelCheckView, PalRegisterView, PalRow } from '@shared/registerTypes';
import { labelCheckCsv, toCsv } from '@shared/registers';
import * as api from '../api';
import { Banner, ErrorState, JiraLink, Lozenge, Spinner, errorText, useResource } from '../components/ui';
import { ExportBar, StatusPill } from '../components/ExportBar';
import { LawFor, MarketContext } from '../components/LawFor';
import { ProofCheck } from './ProofCheck';
import { CheckCircle, ErrorIcon, Info, Warning } from '../components/icons';
import { printableHtml, stamp } from '../lib/download';

type Nav = (path: string) => void;

function SeverityIcon({ s }: { s: FindingView['severity'] }) {
  if (s === 'red') return <ErrorIcon size={18} />;
  if (s === 'amber') return <Warning size={18} />;
  return <Info size={18} />;
}

export function Finding({ f }: { f: FindingView }) {
  return (
    <li className={`mc-finding mc-finding--${f.severity}`}>
      <span className="mc-finding__icon">
        <SeverityIcon s={f.severity} />
        <span className="mc-sr-only">{f.severity === 'red' ? 'Must fix: ' : f.severity === 'amber' ? 'Check: ' : 'Note: '}</span>
      </span>
      <div className="mc-stack" style={{ gap: 2 }}>
        <span>{f.message}</span>
        {f.matched.length ? (
          <span className="mc-small">
            Matched:{' '}
            {f.matched.map((m, i) => (
              <span key={i}>
                {i ? '; ' : ''}
                <mark className="mc-match">{m.words}</mark>
                {m.ingredient ? <span className="mc-subtle"> in {m.ingredient}</span> : null}
              </span>
            ))}
          </span>
        ) : null}
        <span className="mc-small mc-muted">
          Rule <code className="mc-mono">{f.ruleId}</code>
          {f.citation.url ? (
            <>
              {' '}
              · <JiraLink href={f.citation.url} newTab>{f.citation.label}</JiraLink>
              <LawFor url={f.citation.url} />
            </>
          ) : null}
        </span>
      </div>
    </li>
  );
}

// Findings a new label version fixes. A vague ingredient is a question for the supplier; a missing reason
// is recorded in the register below.
const LABEL_KINDS = new Set(['missing', 'pal_only', 'not_in_recipe', 'pal_on_ingredient', 'pal_blanket', 'free_from_conflict', 'gluten_free_source', 'no_label']);
const DECLARATION_KINDS = new Set(['missing', 'pal_only', 'not_in_recipe']);

function LabelRow({ r, canFix, onChanged }: { r: LabelCheckRow; canFix: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const open = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.openLabelFix(r.productId);
      setMsg({ tone: 'success', text: `${res.existing ? 'Already open' : 'Opened'}: Label update ${res.issueKey}.` });
      onChanged();
    } catch (e) {
      setMsg({ tone: 'danger', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const done = async () => {
    if (!r.labelFix) return;
    setBusy(true);
    try {
      await api.completeLabelFix(r.labelFix.issueKey);
      setMsg({ tone: 'success', text: `${r.labelFix.issueKey} done: the new label version is current.` });
      onChanged();
    } catch (e) {
      setMsg({ tone: 'danger', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const shown = r.findings.filter((f) => f.severity !== 'info' || r.status !== 'green');
  const fixable = r.findings.some((f) => LABEL_KINDS.has(f.kind));
  const declarationChanges = r.findings.some((f) => DECLARATION_KINDS.has(f.kind));
  const asks = r.findings.filter((f) => f.kind === 'unknown');
  const needsReason = r.findings.some((f) => f.kind === 'pal_no_reason');
  return (
    <li className={`mc-check mc-check--${r.status}`} data-testid="check-row" data-status={r.status}>
      <div className="mc-row mc-row--between mc-row--top">
        <div className="mc-stack" style={{ gap: 2 }}>
          <h3 className="mc-h3">{r.product}</h3>
          <span className="mc-small mc-subtle">
            {r.line} · GTIN {r.gtin} · label v{r.labelVersion}
          </span>
        </div>
        <StatusPill status={r.status} />
      </div>
      <dl className="mc-ev__contains mc-check__lines">
        <dt>Printed</dt>
        <dd className="mc-ev__printed">{r.containsLine || 'No Contains line'}</dd>
        {r.palLine ? (
          <>
            <dt>May contain</dt>
            <dd className="mc-ev__printed">{r.palLine}</dd>
          </>
        ) : null}
        {r.claims ? (
          <>
            <dt>Claim</dt>
            <dd className="mc-ev__printed">{r.claims}</dd>
          </>
        ) : null}
        {declarationChanges ? (
          <>
            <dt>From today&apos;s recipe</dt>
            <dd>{r.proposedContainsLine || 'Nothing to declare'}</dd>
          </>
        ) : null}
      </dl>
      {r.fromNotes?.length ? (
        <p className="mc-p mc-small" data-testid="from-notes">
          Includes supplier note {r.fromNotes.map((n) => `${n.requestKey} (${n.summary})`).join(', ')}: announced, and not on this label yet. The next print job is held until it is.
        </p>
      ) : null}
      {shown.length ? (
        <ul className="mc-findings" aria-label={`What the rules found on ${r.product}`}>
          {shown.map((f, i) => (
            <Finding key={i} f={f} />
          ))}
        </ul>
      ) : null}
      {r.openHolds.length ? (
        <p className="mc-small">
          Open supplier change:{' '}
          {r.openHolds.map((h, i) => (
            <span key={h.issueKey + h.allergen}>
              {i ? ', ' : ''}
              {h.issueKey} on hold ({h.allergen === '?' ? 'unknown part' : h.allergen.replace('_', ' ')})
            </span>
          ))}
          . The label check reads today&apos;s recipe; the hold covers the change.
        </p>
      ) : null}
      {r.status !== 'green' && !fixable ? (
        <p className="mc-small mc-subtle mc-noprint">
          {asks.length ? `Next step: ask the supplier for the breakdown of ${asks.map((f) => `"${f.term}"`).join(', ')} (Supplier statements → Request reconfirmation). ` : ''}
          {needsReason ? 'Next step: record the reason for the precautionary line in the register below.' : ''}
        </p>
      ) : null}
      {r.status !== 'green' && (fixable || r.labelFix) ? (
        <div className="mc-row mc-noprint">
          {r.labelFix ? (
            <>
              <Lozenge tone="info">Label update open</Lozenge>
              {r.labelFix.url ? <JiraLink href={r.labelFix.url}>{r.labelFix.issueKey}</JiraLink> : <span>{r.labelFix.issueKey}</span>}
              {canFix ? (
                <button type="button" className="mc-btn mc-btn--small" disabled={busy} onClick={() => void done()}>
                  Mark label update done
                </button>
              ) : null}
            </>
          ) : canFix ? (
            <button type="button" className="mc-btn mc-btn--small mc-btn--primary" disabled={busy} onClick={() => void open()}>
              Open a Label update
            </button>
          ) : (
            <span className="mc-small mc-subtle">Ask a coordinator to open a Label update.</span>
          )}
        </div>
      ) : null}
      {msg ? (
        <p className={`mc-small ${msg.tone === 'danger' ? 'mc-error-text' : 'mc-subtle'}`} role={msg.tone === 'danger' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      ) : null}
    </li>
  );
}

function printable(v: LabelCheckView): string {
  return printableHtml(
    `Label check, ${stamp()}`,
    [`${v.rows.length} current labels compared with today's recipe (${v.market} market): ${v.counts.red} to fix, ${v.counts.amber} to check, ${v.counts.green} matching.`, 'This covers allergen declarations only, not the rest of labelling law.'],
    [
      {
        header: ['Product', 'Label', 'Status', 'Printed Contains line', 'What the rules found', 'Rule and source'],
        rows: v.rows.map((r) => [r.product, `v${r.labelVersion}`, r.status === 'red' ? 'Fix the label' : r.status === 'amber' ? 'Check' : 'Matches recipe', r.containsLine, r.findings.map((f) => f.message).join(' ') || 'Nothing found', r.findings.map((f) => `${f.ruleId} (${f.citation.label})`).join('; ')]),
      },
    ],
  );
}

function PalEditor({ row, onSaved, onCancel }: { row: PalRow; onSaved: (v: PalRegisterView) => void; onCancel: () => void }) {
  const [reason, setReason] = useState(row.reason);
  const [source, setSource] = useState(row.source);
  const [claims, setClaims] = useState(row.claims);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const id = `pal-${row.productId}`;
  return (
    <form
      className="mc-stack mc-box"
      aria-label={`Precautionary label reason for ${row.product}`}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
          onSaved(await api.savePalEntry({ productId: row.productId, reason, source, claims }));
        } catch (x) {
          setErr(errorText(x));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="mc-field">
        <label className="mc-label" htmlFor={`${id}-reason`}>
          Why the precautionary line is there
        </label>
        <textarea id={`${id}-reason`} className="mc-textarea" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Bakes on oven line 2 straight after a pecan product" />
      </div>
      <div className="mc-field">
        <label className="mc-label" htmlFor={`${id}-source`}>
          Cross-contact source (shared line, equipment or ingredient)
        </label>
        <input id={`${id}-source`} className="mc-input" value={source} onChange={(e) => setSource(e.target.value)} />
      </div>
      <div className="mc-field">
        <label className="mc-label" htmlFor={`${id}-claims`}>
          Printed claims
        </label>
        <input id={`${id}-claims`} className="mc-input" value={claims} onChange={(e) => setClaims(e.target.value)} placeholder="e.g. Gluten-free" />
      </div>
      {err ? (
        <p className="mc-error-text" role="alert">
          {err}
        </p>
      ) : null}
      <div className="mc-row">
        <button type="submit" className="mc-btn mc-btn--primary mc-btn--small" disabled={busy}>
          Save to the register
        </button>
        <button type="button" className="mc-btn mc-btn--subtle mc-btn--small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function PalRegister({ canEdit, onSaved }: { canEdit: boolean; onSaved?: () => void }) {
  const r = useResource(() => api.getPalRegister(), []);
  const [editing, setEditing] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const v = r.data;
  return (
    <section className="mc-stack" aria-labelledby="mc-pal-title" data-testid="pal-register">
      <div className="mc-section-title">
        <h2 id="mc-pal-title" className="mc-h2">
          Precautionary labels and claims
        </h2>
        {v ? (
          <ExportBar
            label="Export the register"
            filename={`pal-register-${stamp()}`}
            csv={() => toCsv(['Product', 'Line', 'Label version', 'Precautionary line', 'Claims', 'Reason on record', 'Cross-contact source', 'Status', 'What the rules found'], v.rows.map((x) => [x.product, x.line, x.labelVersion, x.palLine, x.claims, x.reason, x.source, x.status, x.findings.map((f) => f.message).join(' ')]))}
          />
        ) : null}
      </div>
      <p className="mc-p mc-subtle">
        &quot;May contain&quot; is for cross-contact you cannot control, not for an ingredient. Each line needs a reason on record: the shared line or the source of the cross-contact.
      </p>
      <div className="mc-sr-only" role="status" aria-live="polite">
        {announce}
      </div>
      {r.error && !v ? <ErrorState error={r.error} onRetry={r.reload} /> : null}
      {!v && !r.error ? <Spinner /> : null}
      {v && !v.rows.length ? <p className="mc-p mc-subtle">No label on file has a precautionary line or a claim.</p> : null}
      {v && v.rows.length ? (
        <div className="mc-table-wrap">
          <table className="mc-table">
            <caption className="mc-sr-only">Precautionary lines and claims with their recorded reasons</caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Printed</th>
                <th scope="col">Reason on record</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="mc-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {v.rows.map((x) => (
                <tr key={x.productId} data-testid="pal-row">
                  <th scope="row">
                    {x.product}
                    <div className="mc-small mc-muted">
                      {x.line} · v{x.labelVersion}
                    </div>
                  </th>
                  <td>
                    {x.palLine ? <div>{x.palLine}</div> : null}
                    {x.claims ? <div className="mc-small">Claim: {x.claims}</div> : null}
                  </td>
                  <td>
                    {editing === x.productId ? (
                      <PalEditor
                        row={x}
                        onCancel={() => setEditing(null)}
                        onSaved={(nv) => {
                          r.setData(nv);
                          setEditing(null);
                          setAnnounce(`Saved the reason for ${x.product}.`);
                          onSaved?.();
                        }}
                      />
                    ) : x.reason ? (
                      <div className="mc-stack" style={{ gap: 2 }}>
                        <span>{x.reason}</span>
                        {x.source ? <span className="mc-small mc-subtle">Source: {x.source}</span> : null}
                        {x.updatedBy ? <span className="mc-small mc-muted">Recorded by {x.updatedBy}</span> : null}
                      </div>
                    ) : x.palLine ? (
                      <span className="mc-warning-text">No reason on record</span>
                    ) : (
                      <span className="mc-muted">No precautionary line</span>
                    )}
                    {editing !== x.productId && x.findings.length ? (
                      <ul className="mc-findings mc-findings--tight">
                        {x.findings.map((f, i) => (
                          <Finding key={i} f={f} />
                        ))}
                      </ul>
                    ) : null}
                  </td>
                  <td>
                    <StatusPill status={x.status} />
                  </td>
                  <td>
                    {canEdit && editing !== x.productId ? (
                      <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" onClick={() => setEditing(x.productId)}>
                        Record reason<span className="mc-sr-only"> for {x.product}</span>
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {v && v.withoutPal.length ? <p className="mc-small mc-muted">No precautionary line or claim: {v.withoutPal.join(', ')}.</p> : null}
    </section>
  );
}

export function LabelCheckPage({ nav }: { nav?: Nav }) {
  const [view, setView] = useState<LabelCheckView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [show, setShow] = useState<'all' | 'red' | 'amber'>('all');
  const [line, setLine] = useState('');
  const [showGreen, setShowGreen] = useState(false);
  const [palKey, setPalKey] = useState(0);

  const run = async (quiet = false) => {
    setBusy(true);
    setError(null);
    try {
      const v = await api.getLabelCheck();
      setView(v);
      if (!quiet) setAnnounce(v.empty ? 'No labels on file yet.' : `Checked ${v.rows.length} labels: ${v.counts.red} to fix, ${v.counts.amber} to check, ${v.counts.green} match the recipe.`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const lines = useMemo(() => [...new Set(view?.rows.map((r) => r.line) ?? [])].sort(), [view]);
  const rows = (view?.rows ?? []).filter((r) => !line || r.line === line);
  const flagged = rows.filter((r) => r.status !== 'green' && (show === 'all' || r.status === show));
  const green = rows.filter((r) => r.status === 'green');

  return (
    <MarketContext.Provider value={view?.market}>
    <div className="mc-stack mc-stack--xl" data-testid="label-check-page">
      <div className="mc-page-head" style={{ marginBottom: 0 }}>
        <div className="mc-stack">
          <h1 className="mc-h1">Label check</h1>
          <p className="mc-lead">Every current label against today&apos;s recipe: the Contains line, the &quot;may contain&quot; line and any free-from claim. It checks allergen declarations only, not the rest of labelling law.</p>
        </div>
      </div>
      <div className="mc-row mc-noprint">
        <button type="button" className="mc-btn mc-btn--primary mc-btn--large" onClick={() => void run()} disabled={busy} data-testid="run-label-check">
          {view ? 'Check all labels again' : 'Check all labels'}
        </button>
        {busy ? <Spinner label="Checking every label" /> : null}
        {view && !busy ? <span className="mc-small mc-subtle">Checked {new Date(view.checkedAt).toLocaleTimeString()} · {view.market} rules</span> : null}
      </div>
      <div className="mc-sr-only" role="status" aria-live="polite" data-testid="check-live">
        {announce}
      </div>
      {error ? <ErrorState error={error} onRetry={() => void run()} /> : null}
      {!view && !busy && !error ? (
        <div className="mc-empty">
          <span className="mc-empty__icon">
            <CheckCircle size={40} />
          </span>
          <h2 className="mc-h2">One click checks every label</h2>
          <p className="mc-p mc-subtle" style={{ maxWidth: '60ch' }}>
            Red: an allergen in the recipe is missing from the Contains line, is only in &quot;may contain&quot;, or a free-from claim is contradicted. Amber: something to ask or tidy, such as a vague ingredient that needs a breakdown. Green: the printed line matches today&apos;s recipe.
          </p>
        </div>
      ) : null}
      {view && view.empty ? (
        <div className="mc-empty" data-testid="check-empty">
          <span className="mc-empty__icon">
            <Info size={40} />
          </span>
          <h2 className="mc-h2">No labels on file yet</h2>
          <p className="mc-p mc-subtle">Import your ingredients, products, recipes and current labels from CSV files, in that order, or build the demo from Start.</p>
          {nav ? (
            <div className="mc-row">
              <button type="button" className="mc-btn" onClick={() => nav('/')}>
                Go to Start
              </button>
              <button type="button" className="mc-btn" onClick={() => nav('/import')}>
                Import a CSV
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {view && !view.empty ? (
        <>
          <div className="mc-metrics" role="group" aria-label="Summary">
            <div className="mc-metric">
              <span className="mc-metric__value">{view.counts.red}</span>
              <span className="mc-metric__label">To fix</span>
            </div>
            <div className="mc-metric">
              <span className="mc-metric__value">{view.counts.amber}</span>
              <span className="mc-metric__label">To check</span>
            </div>
            <div className="mc-metric">
              <span className="mc-metric__value">{view.counts.green}</span>
              <span className="mc-metric__label">Match the recipe</span>
            </div>
          </div>
          <div className="mc-row mc-row--between">
            <div className="mc-filters" role="search" aria-label="Filter labels">
              <div className="mc-field">
                <label className="mc-label" htmlFor="mc-lc-show">
                  Show
                </label>
                <select id="mc-lc-show" className="mc-select" value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
                  <option value="all">To fix and to check</option>
                  <option value="red">To fix</option>
                  <option value="amber">To check</option>
                </select>
              </div>
              <div className="mc-field">
                <label className="mc-label" htmlFor="mc-lc-line">
                  Line
                </label>
                <select id="mc-lc-line" className="mc-select" value={line} onChange={(e) => setLine(e.target.value)}>
                  <option value="">All</option>
                  {lines.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <ExportBar label="Export the label check" filename={`label-check-${stamp()}`} csv={() => labelCheckCsv({ rows })} printable={() => printable({ ...view, rows })} />
          </div>
          {flagged.length ? (
            <ul className="mc-checks-list" aria-label="Labels to fix or check">
              {flagged.map((r) => (
                <LabelRow
                  key={r.productId}
                  r={r}
                  canFix={view.canFix}
                  onChanged={() => {
                    void run(true);
                    setPalKey((k) => k + 1);
                  }}
                />
              ))}
            </ul>
          ) : (
            <Banner tone="success" title="Nothing to fix here">
              Every label in this view matches today&apos;s recipe.
            </Banner>
          )}
          {green.length ? (
            <section className="mc-stack" aria-labelledby="mc-green-title">
              <h2 id="mc-green-title" className="mc-h3">
                {green.length} label{green.length === 1 ? '' : 's'} match today&apos;s recipe{' '}
                <button type="button" className="mc-link mc-small" aria-expanded={showGreen} aria-controls="mc-green-list" onClick={() => setShowGreen((x) => !x)}>
                  {showGreen ? 'hide' : 'show'}
                </button>
              </h2>
              {showGreen ? (
                <ul id="mc-green-list" className="mc-checks-list">
                  {green.map((r) => (
                    <LabelRow key={r.productId} r={r} canFix={false} onChanged={() => undefined} />
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}
          <PalRegister key={palKey} canEdit={view.canFix} onSaved={() => void run(true)} />
          <ProofCheck products={view.rows.map((r) => ({ id: r.productId, name: r.product })).sort((a, b) => a.name.localeCompare(b.name))} />
        </>
      ) : null}
    </div>
    </MarketContext.Provider>
  );
}
