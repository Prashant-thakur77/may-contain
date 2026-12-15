// Answer panel on a Label print job: one question per open hold, three answers.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { AnswerChoice, AnswerPanel as Panel, AnswerResult, AnswerRow, HoldDetail } from '@shared/types';
import * as api from '../api';
import { subscribeHolds } from '../realtime';
import { formatWhen } from '../lib/format';
import { EvidenceCard } from '../components/EvidenceCard';
import { QrCode } from '../components/QrCode';
import { AllergenChip, Banner, ErrorState, JiraLink, Lozenge, Spinner, errorText, useResource } from '../components/ui';
import { CheckCircle, ErrorIcon, External, Phone, Refresh } from '../components/icons';
import { parseEmphasis } from '@may-contain/rules';
import { NoOwnerNote } from './HoldsPage';

const CHOICES: { id: AnswerChoice; title: string; desc: string }[] = [
  { id: 'change_label', title: 'Change the label', desc: 'Declare it. Opens a Label update with the new line.' },
  { id: 'reject', title: 'Reject the ingredient', desc: 'Tell the supplier no. The job prints on the current recipe.' },
  { id: 'not_affected', title: 'Not affected', desc: 'This job does not use the change. A reason is required.' },
];

const CHOICE_WORD: Record<AnswerRow['choice'], string> = {
  change_label: 'Change the label',
  reject: 'Rejected the ingredient',
  not_affected: 'Not affected',
  reopen: 'Re-opened',
  override: 'Override',
};

function statusTone(status: string): 'danger' | 'success' | 'neutral' {
  const s = status.toLowerCase();
  if (s.includes('hold')) return 'danger';
  if (s.includes('ready') || s.includes('print')) return 'success';
  return 'neutral';
}

/** An emphasised list (**WORD**) shown with the marked words in bold. */
export function EmphasisPreview({ text }: { text: string }) {
  const { text: plain, spans } = parseEmphasis(text);
  const parts: ReactNode[] = [];
  let at = 0;
  spans.forEach(([s, e], i) => {
    if (s > at) parts.push(plain.slice(at, s));
    parts.push(<strong key={i}>{plain.slice(s, e)}</strong>);
    at = e;
  });
  parts.push(plain.slice(at));
  return <span className="mc-mono mc-small">{parts}</span>;
}

function AnswerForm({ hold, onDone }: { hold: HoldDetail; onDone: () => void }) {
  const emphasis = hold.fixForm === 'emphasis';
  const [choice, setChoice] = useState<AnswerChoice | null>(null);
  const [containsLine, setContainsLine] = useState(hold.proposedContainsLine);
  const [ingredients, setIngredients] = useState(hold.proposedIngredients);
  const [precautionary, setPrecautionary] = useState('');
  const [reason, setReason] = useState('');
  const [laterJobs, setLaterJobs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [refused, setRefused] = useState<AnswerResult['refused'] | null>(null);
  const base = `mc-a-${hold.id}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!choice) return;
    if (choice !== 'change_label' && !reason.trim()) {
      setErr(choice === 'reject' ? 'Say why the ingredient is rejected. The supplier sees this.' : 'A reason is required. It is kept for audit.');
      return;
    }
    setBusy(true);
    setErr(null);
    setRefused(null);
    try {
      const res = await api.answerHold({
        holdId: hold.id,
        choice,
        reason: reason.trim() || undefined,
        containsLine: choice === 'change_label' && !emphasis ? containsLine : undefined,
        ingredients: choice === 'change_label' && emphasis ? ingredients : undefined,
        precautionary: choice === 'change_label' && precautionary.trim() ? precautionary : undefined,
        laterJobs: choice === 'not_affected' && laterJobs ? true : undefined,
      });
      if (res.refused) {
        setRefused(res.refused);
        window.setTimeout(() => document.getElementById(`${base}-refusal`)?.focus(), 0);
      } else onDone();
    } catch (e2) {
      setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="mc-stack mc-stack--lg" onSubmit={submit} aria-label={`Answer for ${hold.product}`}>
      <div className="mc-choices" role="group" aria-label="Your answer">
        {CHOICES.map((c) => (
          <button
            key={c.id}
            type="button"
            className="mc-choice"
            aria-pressed={choice === c.id}
            onClick={() => {
              setChoice(c.id);
              setErr(null);
              setRefused(null);
            }}
          >
            <span className="mc-choice__title">{c.title}</span>
            <span className="mc-choice__desc">{c.desc}</span>
          </button>
        ))}
      </div>

      {choice === 'change_label' ? (
        <div className="mc-stack">
          {hold.alsoDeclares?.length ? (
            <p className="mc-p" data-testid="also-declares">
              This job also has an open question about <strong>{hold.alsoDeclares.join(', ')}</strong>. One label answers them all, so the proposal below declares every one.
            </p>
          ) : null}
          {emphasis ? (
            <div className="mc-field">
              <label className="mc-label" htmlFor={`${base}-line`}>
                New ingredient list, allergens emphasised
              </label>
              <textarea
                id={`${base}-line`}
                className="mc-textarea mc-input--mono"
                rows={4}
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
                aria-describedby={`${base}-line-help`}
              />
              <span id={`${base}-line-help`} className="mc-help">
                {hold.fixNote ?? 'Emphasise each allergen inside the ingredient list.'} Each allergen word is marked **like this**; keep the marks on every allergen.
              </span>
              <span className="mc-help" data-testid="emphasis-preview">
                Preview: <EmphasisPreview text={ingredients} />
              </span>
            </div>
          ) : (
            <div className="mc-field">
              <label className="mc-label" htmlFor={`${base}-line`}>
                New Contains line
              </label>
              <input id={`${base}-line`} className="mc-input mc-input--mono" value={containsLine} onChange={(e) => setContainsLine(e.target.value)} />
              <span className="mc-help">Proposed from the recipe after the change. Edit it if your label style differs.</span>
            </div>
          )}
          <div className="mc-field">
            <label className="mc-label" htmlFor={`${base}-pal`}>
              Precautionary line (optional)
            </label>
            <input
              id={`${base}-pal`}
              className="mc-input mc-input--mono"
              value={precautionary}
              onChange={(e) => setPrecautionary(e.target.value)}
              placeholder="e.g. MAY CONTAIN TREE NUTS."
            />
            <span className="mc-help">Only for cross-contact. It can never replace declaring an ingredient.</span>
          </div>
        </div>
      ) : null}

      {choice === 'reject' || choice === 'not_affected' ? (
        <div className="mc-field">
          <label className="mc-label" htmlFor={`${base}-reason`}>
            {choice === 'reject' ? 'Reason for the supplier (required)' : 'Why is this job not affected? (required)'}
          </label>
          <textarea
            id={`${base}-reason`}
            className="mc-textarea"
            rows={3}
            value={reason}
            aria-required="true"
            aria-invalid={Boolean(err)}
            aria-describedby={`${base}-reason-help`}
            onChange={(e) => setReason(e.target.value)}
          />
          <span id={`${base}-reason-help`} className="mc-help">
            {choice === 'reject'
              ? `A public reply with this reason goes to the supplier on ${hold.requestKey}. The print job is released on the current recipe.`
              : 'Saved with your name and the time, for audit. It cannot be deleted.'}
          </span>
        </div>
      ) : null}

      {choice === 'not_affected' ? (
        <div className="mc-field">
          <label className="mc-row" style={{ gap: 8 }}>
            <input type="checkbox" checked={laterJobs} onChange={(e) => setLaterJobs(e.target.checked)} aria-describedby={`${base}-later-help`} />
            Same answer for later print jobs of {hold.product}
          </label>
          <span id={`${base}-later-help`} className="mc-help">
            Leave it off if only this job is unaffected (old stock, say). The next print job is then asked again, until the label declares it.
          </span>
        </div>
      ) : null}

      {refused ? (
        <div className="mc-refusal" role="alert" id={`${base}-refusal`} tabIndex={-1} data-testid="refusal">
          <p className="mc-refusal__title">
            <ErrorIcon size={20} /> Refused: that label would still be wrong
          </p>
          <p className="mc-refusal__reason">{refused.reason}</p>
          <p className="mc-p mc-small">
            Source:{' '}
            <JiraLink href={refused.citation.url} newTab>
              {refused.citation.label}
            </JiraLink>
          </p>
          <span>
            <button
              type="button"
              className="mc-btn"
              onClick={() => {
                setContainsLine(hold.proposedContainsLine);
                setIngredients(hold.proposedIngredients);
                setPrecautionary('');
                setRefused(null);
                window.setTimeout(() => document.getElementById(`${base}-line`)?.focus(), 0);
              }}
            >
              {emphasis ? 'Use the proposed list' : `Use the proposed line: ${hold.proposedContainsLine}`}
            </button>
          </span>
        </div>
      ) : null}

      {err ? <Banner tone="danger" role="alert" title="Not saved">{err}</Banner> : null}

      {choice ? (
        <span>
          <button type="submit" className="mc-btn mc-btn--primary" disabled={busy}>
            {choice === 'change_label' ? 'Change the label' : choice === 'reject' ? 'Reject the ingredient' : 'Mark not affected'}
          </button>
        </span>
      ) : null}
    </form>
  );
}

function Reopen({ hold, onDone }: { hold: HoldDetail; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const id = `mc-reopen-${hold.id}`;
  if (!open)
    return (
      <span>
        <button type="button" className="mc-btn mc-btn--subtle mc-btn--small" onClick={() => setOpen(true)}>
          <Refresh size={14} /> Re-open
        </button>
      </span>
    );
  return (
    <form
      className="mc-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api.reopenHold(hold.id, reason);
          onDone();
        } catch (e2) {
          setErr(errorText(e2));
        }
      }}
    >
      <div className="mc-field">
        <label className="mc-label" htmlFor={id}>
          Why re-open? (required)
        </label>
        <input id={id} className="mc-input" value={reason} onChange={(e) => setReason(e.target.value)} required />
      </div>
      {err ? <span className="mc-error-text">{err}</span> : null}
      <div className="mc-row">
        <button type="submit" className="mc-btn" disabled={!reason.trim()}>
          Re-open the question
        </button>
        <button type="button" className="mc-btn mc-btn--subtle" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function HoldQuestion({ hold, panel, onChange }: { hold: HoldDetail; panel: Panel; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const last = panel.history.find((a) => a.holdId === hold.id && a.choice !== 'reopen');
  const isOpen = hold.state === 'open' || hold.state === 'escalated';
  const stamp = hold.state === 'awaiting_label' ? 'awaiting' : hold.state === 'answered' ? 'released' : hold.kind === 'unknown' ? 'unknown' : 'held';
  const headId = `mc-q-${hold.id}`;

  const complete = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.completeLabelUpdate(hold.id);
      onChange();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mc-stack mc-stack--lg" aria-labelledby={headId} data-testid="hold-question" data-state={hold.state}>
      <div className="mc-stack">
        <div className="mc-row">
          <AllergenChip allergen={hold.allergen} label={hold.kind === 'unknown' ? 'Unknown: ask the supplier' : hold.allergenLabel} />
          {hold.escalated ? <Lozenge tone="warning">Escalated</Lozenge> : null}
        </div>
        <h2 id={headId} className="mc-question">
          {hold.question}
        </h2>
        {hold.noOwner ? (
          <Banner tone="warning" title="No owner found">
            <NoOwnerNote settingsUrl={panel.settingsUrl} />
            {hold.owner.accountId ? ` Sent meanwhile to ${hold.owner.displayName}, who set up May Contain.` : ''}
            {hold.escalated && hold.backup ? ` Escalated to backup ${hold.backup.displayName}.` : ''}
          </Banner>
        ) : (
          <p className="mc-p mc-subtle">
            {hold.ownerReason}
            {hold.escalated && hold.backup ? ` Escalated to backup ${hold.backup.displayName}.` : ''}
          </p>
        )}
      </div>

      <EvidenceCard
        evidence={hold.evidence}
        before={hold.beforeIngredients}
        after={hold.afterIngredients}
        printedContains={panel.label.containsLine}
        proposedContains={hold.kind === 'unknown' || hold.fixForm === 'emphasis' ? undefined : last?.newContainsLine || hold.proposedContainsLine}
        hits={hold.ruleHits}
        stamp={stamp}
        labelVersion={panel.job.labelVersion}
      />

      {isOpen && panel.canAnswer ? <AnswerForm hold={hold} onDone={onChange} /> : null}
      {isOpen && !panel.canAnswer ? (
        <Banner tone="info" title={hold.owner.accountId ? `Waiting for ${hold.owner.displayName}` : 'Waiting for a Jira admin'}>
          {hold.owner.accountId ? `Only the named owner${hold.backup ? ' or the backup' : ''} can answer this question.` : 'No owner was found, so only a Jira admin can answer this question until a backup is set.'}
        </Banner>
      ) : null}

      {hold.state === 'awaiting_label' && hold.labelUpdate ? (
        <div className="mc-box mc-stack" data-testid="label-update">
          <p className="mc-p">
            <span className="mc-strong">Label update </span>
            <JiraLink href={hold.labelUpdate.url} newTab>
              {hold.labelUpdate.issueKey} <External size={12} />
            </JiraLink>{' '}
            is open
            {last?.newIngredients ? (
              <>
                {' '}
                with the new ingredient list <EmphasisPreview text={last.newIngredients} />
              </>
            ) : last?.newContainsLine ? (
              <>
                {' '}
                with the new line <span className="mc-mono">{last.newContainsLine}</span>
              </>
            ) : (
              '.'
            )}
          </p>
          <p className="mc-p mc-subtle">{panel.job.issueKey} stays held until the label update is done and the new label version is attached.</p>
          {err ? <span className="mc-error-text">{err}</span> : null}
          <div className="mc-row">
            <button type="button" className="mc-btn mc-btn--primary" onClick={complete} disabled={busy}>
              Mark label update done
            </button>
            <Reopen hold={hold} onDone={onChange} />
          </div>
        </div>
      ) : null}

      {hold.state === 'answered' ? (
        <div className="mc-stack">
          <Banner tone="success" title={last ? `Answered: ${CHOICE_WORD[last.choice]}` : 'Answered'}>
            {last ? (
              <>
                {last.account.displayName}, {formatWhen(last.createdAt)}. {last.reason}
                {hold.labelUpdate?.done ? ` Label update ${hold.labelUpdate.issueKey} is done.` : ''}
              </>
            ) : null}
          </Banner>
          <Reopen hold={hold} onDone={onChange} />
        </div>
      ) : null}
    </section>
  );
}

function History({ rows, holds }: { rows: AnswerRow[]; holds: HoldDetail[] }) {
  if (!rows.length) return <p className="mc-p mc-muted">No answers yet.</p>;
  return (
    <ol className="mc-history">
      {rows.map((a) => {
        const h = holds.find((x) => x.id === a.holdId);
        return (
          <li key={a.id}>
            <span className="mc-history__dot" aria-hidden="true" />
            <span className="mc-stack" style={{ gap: 2 }}>
              <span>
                <span className="mc-strong">{a.account.displayName}</span> · {CHOICE_WORD[a.choice]}
                {h ? <span className="mc-muted"> · {h.allergenLabel}</span> : null}
                <span className="mc-muted mc-small"> · {formatWhen(a.createdAt)}</span>
              </span>
              {a.reason ? <span className="mc-subtle">{a.reason}</span> : null}
              {a.newContainsLine ? <span className="mc-mono mc-small">{a.newContainsLine}</span> : null}
              {a.newIngredients ? <EmphasisPreview text={a.newIngredients} /> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** A print job May Contain does not know: a person says which product it prints, and the job is checked. */
function ChooseProduct({ panel, onDone }: { panel: Panel; onDone: () => void }) {
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const products = panel.choose ?? [];
  return (
    <form
      className="mc-stack mc-stack--lg"
      data-testid="choose-product"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!id) return;
        setBusy(true);
        setErr(null);
        try {
          await api.linkPrintJob(panel.job.issueKey, id);
          onDone();
        } catch (e2) {
          setErr(errorText(e2));
          setBusy(false);
        }
      }}
    >
      <Banner tone="warning" title="Not checked yet: which product does this job print?">
        May Contain does not know this print job, so no supplier change has been checked for it. Choose the product, and it is checked straight away.
      </Banner>
      {products.length ? (
        <>
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-choose-product">
              Product
            </label>
            <select id="mc-choose-product" className="mc-select" value={id} onChange={(e) => setId(e.target.value)} required>
              <option value="">Choose a product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.gtin})
                </option>
              ))}
            </select>
            <span className="mc-help">Put the product name or its barcode number in the summary of a print job, and May Contain links it for you.</span>
          </div>
          {err ? (
            <Banner tone="danger" role="alert" title="Not linked">
              {err}
            </Banner>
          ) : null}
          <span>
            <button type="submit" className="mc-btn mc-btn--primary" disabled={busy || !id}>
              Link and check this job
            </button>
          </span>
        </>
      ) : (
        <p className="mc-p">No products are loaded yet. Import your products first, on the Import page of the May Contain app.</p>
      )}
    </form>
  );
}

function absolute(url: string): string {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return url;
  }
}

export function AnswerPanel({ issueKey }: { issueKey: string }) {
  const r = useResource(() => api.getAnswerPanel(issueKey), [issueKey]);
  useEffect(() => subscribeHolds(() => void r.reload()), [r.reload]);
  if (r.error && !r.data) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!r.data) return <Spinner />;
  const p = r.data;
  if (p.notPrintJob) return <p className="mc-p mc-subtle" data-testid="not-print-job">This is not a print job, so there is nothing to answer here. May Contain asks its questions on Print job work items.</p>;
  if (p.choose)
    return (
      <div className="mc-panel" data-testid="answer-panel">
        <ChooseProduct panel={p} onDone={r.reload} />
      </div>
    );
  const live = p.holds.filter((h) => h.state !== 'answered');
  const answered = p.holds.filter((h) => h.state === 'answered');

  return (
    <div className="mc-panel" data-testid="answer-panel">
      <div className="mc-row mc-row--between">
        <div className="mc-row">
          <span className="mc-strong">{p.job.product}</span>
          <span className="mc-muted mc-small">
            {p.job.issueKey} · label v{p.job.labelVersion}
          </span>
        </div>
        <span data-testid="job-status">
          <Lozenge tone={statusTone(p.job.status)}>{p.job.status}</Lozenge>
        </span>
      </div>

      {!p.enforced && live.length ? (
        <Banner tone="warning" title="Holds are advisory on this project">
          Jira will not block Send to print here. Answer anyway: the answer is what the audit keeps.
        </Banner>
      ) : null}

      {!live.length ? (
        <Banner tone="success" title="No open questions">
          {p.holds.length ? `${p.job.issueKey} can go to print on label v${p.job.labelVersion}.` : 'No supplier change affects this print job.'}
        </Banner>
      ) : null}

      {live.map((h) => (
        <HoldQuestion key={h.id} hold={h} panel={p} onChange={r.reload} />
      ))}

      {answered.length ? (
        <details open={!live.length}>
          <summary className="mc-link" style={{ cursor: 'pointer' }}>
            {answered.length} answered question{answered.length === 1 ? '' : 's'}
          </summary>
          <div className="mc-stack mc-stack--lg" style={{ marginTop: 12 }}>
            {answered.map((h) => (
              <HoldQuestion key={h.id} hold={h} panel={p} onChange={r.reload} />
            ))}
          </div>
        </details>
      ) : null}

      <hr className="mc-divider" style={{ margin: '4px 0' }} />
      <div className="mc-grid-2" style={{ gap: 24 }}>
        <section className="mc-stack" aria-labelledby="mc-history-h">
          <h2 id="mc-history-h" className="mc-h4">
            Answer history
          </h2>
          <History rows={p.history} holds={p.holds} />
        </section>
        <section className="mc-stack" aria-labelledby="mc-scan-h">
          <h2 id="mc-scan-h" className="mc-h4">
            Check the packet
          </h2>
          <div className="mc-qr">
            <QrCode url={absolute(p.scanUrl)} size={112} label={`QR code: open the packet check for ${p.job.product}`} />
            <div className="mc-stack">
              <span className="mc-row">
                <Phone size={16} /> Scan with your phone
              </span>
              <span className="mc-small mc-muted">It reads the barcode and the printed ingredients, and shows what this packet is missing.</span>
              <JiraLink href={p.scanUrl}>No phone? Open the packet check</JiraLink>
            </div>
          </div>
        </section>
      </div>
      {!live.length && !p.holds.length ? (
        <p className="mc-p mc-small mc-muted">
          <CheckCircle size={14} style={{ verticalAlign: -2 }} /> May Contain watches every supplier change for this product.
        </p>
      ) : null}
    </div>
  );
}
