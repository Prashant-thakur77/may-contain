// Recall watch, on the Supplier statements page. The FDA undeclared-allergen recalls reported in the
// 90 days before this release ship inside the app (no outside calls); the page lists those that name
// one of your suppliers or are for the same kind of ingredient you buy, and checks any recall notice
// you paste. Each match offers a request asking the supplier to reconfirm. A match is a reason to
// ask, not a finding.
import { useState, type FormEvent } from 'react';
import type { PastedRecallView, RecallMatch } from '@shared/recallWatch';
import { productName } from '@shared/recallWatch';
import * as api from '../api';
import { ErrorState, JiraLink, Lozenge, Spinner, errorText, useResource } from '../components/ui';

const recordUrl = (n: string) => `https://api.fda.gov/food/enforcement.json?search=recall_number:%22${encodeURIComponent(n)}%22`;
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'never');

function Matches({ matches, canRequest, pastedText, onAsked, testId }: { matches: RecallMatch[]; canRequest: boolean; pastedText?: string; onAsked?: (msg: string) => void; testId: string }) {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState<{ id: string; msg: string } | null>(null);
  const [asked, setAsked] = useState<Record<string, { key: string; url: string }>>({});
  const ask = async (m: RecallMatch) => {
    const id = `${m.recall.recallNumber}:${m.ingredient.id}`;
    setBusy(id);
    setErr(null);
    try {
      const out = await api.requestFromRecall({ ingredientId: m.ingredient.id, recallNumber: m.recall.recallNumber, text: pastedText });
      setAsked((a) => ({ ...a, [m.ingredient.id]: { key: out.requestKey, url: out.url } }));
      onAsked?.(`${out.requestKey} asks ${m.ingredient.supplierName || 'the supplier'} to reconfirm ${m.ingredient.name}.`);
    } catch (x) {
      setErr({ id, msg: errorText(x) });
    } finally {
      setBusy('');
    }
  };
  return (
    <div className="mc-table-wrap">
      <table className="mc-table" data-testid={testId}>
        <caption className="mc-sr-only">Recalls that touch your suppliers or ingredients</caption>
        <thead>
          <tr>
            <th scope="col">Recall</th>
            <th scope="col">What was recalled, and why</th>
            <th scope="col">Why it matched</th>
            <th scope="col">Your ingredient</th>
            <th scope="col">Not on your statement</th>
            <th scope="col">
              <span className="mc-sr-only">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {matches.map((m) => {
            const id = `${m.recall.recallNumber}:${m.ingredient.id}`;
            const req = asked[m.ingredient.id] ?? (m.requestKey ? { key: m.requestKey, url: '' } : null);
            return (
              <tr key={id} data-testid="recall-match">
                <td>
                  {m.recall.recallNumber === 'pasted' ? (
                    <span>Pasted notice</span>
                  ) : (
                    <div className="mc-stack mc-stack--sm">
                      <span>{m.recall.date}</span>
                      <a className="mc-link mc-mono mc-small" href={recordUrl(m.recall.recallNumber)} target="_blank" rel="noreferrer">
                        {m.recall.recallNumber}
                      </a>
                      <span className="mc-small mc-subtle">{m.recall.firm}</span>
                    </div>
                  )}
                </td>
                <td>
                  <div className="mc-stack mc-stack--sm">
                    <span>{productName(m.recall.product)}</span>
                    <q className="mc-small mc-subtle">{m.recall.reason.slice(0, 300)}</q>
                  </div>
                </td>
                <td>
                  <div className="mc-stack mc-stack--sm">
                    {m.why === 'supplier' ? <Lozenge tone="warning">Names your supplier</Lozenge> : <Lozenge tone="info">Same kind of ingredient</Lozenge>}
                    <span className="mc-small mc-subtle">
                      Matched: <span className="mc-mono">{m.matchedWords}</span>
                    </span>
                  </div>
                </td>
                <td>
                  <div className="mc-stack mc-stack--sm">
                    <span>
                      {m.ingredient.name} <span className="mc-mono mc-small">{m.ingredient.itemCode}</span>
                    </span>
                    <span className="mc-small mc-subtle">{m.ingredient.supplierName}</span>
                    {m.products.length ? <span className="mc-small">Used in {m.products.join(', ')}</span> : null}
                  </div>
                </td>
                <td>{m.notOnStatement.length ? m.notOnStatement.map((a) => a.label).join(', ') : <span className="mc-subtle">Already declared</span>}</td>
                <td>
                  {req ? (
                    req.url ? (
                      <JiraLink href={req.url}>Asked in {req.key}</JiraLink>
                    ) : (
                      <span className="mc-small">Asked in {req.key}</span>
                    )
                  ) : canRequest ? (
                    <button type="button" className="mc-btn" onClick={() => ask(m)} disabled={busy === id} aria-label={`Ask ${m.ingredient.supplierName || 'the supplier'} to reconfirm ${m.ingredient.name}`}>
                      Ask to reconfirm
                    </button>
                  ) : null}
                  {err?.id === id ? (
                    <p className="mc-small mc-warning-text" role="alert">
                      {err.msg}
                    </p>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PasteCheck({ canRequest, onAsked }: { canRequest: boolean; onAsked?: (msg: string) => void }) {
  const [text, setText] = useState('');
  const [checked, setChecked] = useState('');
  const [res, setRes] = useState<PastedRecallView | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      setRes(await api.checkRecallNotice(text));
      setChecked(text);
    } catch (x) {
      setRes(null);
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mc-stack">
      <form className="mc-stack" onSubmit={submit} aria-label="Recall notice check">
        <div className="mc-field">
          <label className="mc-label" htmlFor="mc-rw-paste">
            Check a recall notice
          </label>
          <p className="mc-small mc-subtle" id="mc-rw-paste-help">
            Paste a recall alert or email from any source: the product on the first line, then why it was recalled.
          </p>
          <textarea id="mc-rw-paste" aria-describedby="mc-rw-paste-help" className="mc-textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={'e.g. Ground cumin, 1 lb bags\nThe product may contain undeclared peanut.'} required />
        </div>
        <div className="mc-row">
          <button type="submit" className="mc-btn" disabled={busy} data-testid="recall-paste-run">
            Check against my ingredients
          </button>
        </div>
      </form>
      {err ? (
        <p className="mc-small mc-warning-text" role="alert">
          {err}
        </p>
      ) : null}
      <div aria-live="polite" data-testid="recall-paste-result">
        {res ? (
          res.matches.length ? (
            <Matches matches={res.matches} canRequest={canRequest} pastedText={checked} onAsked={onAsked} testId="recall-paste-matches" />
          ) : (
            <p className="mc-p">
              {res.allergens.length
                ? `The notice names ${res.allergens.map((a) => a.label.toLowerCase()).join(', ')}, but not one of your suppliers or the same kind of ingredient you buy.`
                : 'The notice names no allergen the rule table knows, so there is nothing to match.'}
            </p>
          )
        ) : null}
      </div>
    </div>
  );
}

export function RecallWatch({ onAsked }: { onAsked?: (msg: string) => void }) {
  const r = useResource(() => api.getRecallWatch(), []);
  const v = r.data;
  return (
    <section className="mc-card mc-stack" aria-labelledby="mc-rw-title" data-testid="recall-watch">
      <h2 className="mc-h2" id="mc-rw-title">
        Recall watch
      </h2>
      <p className="mc-p mc-subtle">
        FDA undeclared-allergen recalls that name one of your suppliers or are for the same kind of ingredient you buy. The recalls ship with this app version, so May Contain sends nothing out. A match is a reason to ask your supplier, not a finding about them.
      </p>
      {r.error && !v ? <ErrorState error={r.error} onRetry={r.reload} /> : null}
      {!v && !r.error ? <Spinner /> : null}
      {v ? (
        <>
          <p className="mc-small" data-testid="recall-watch-status">
            Checked {v.allergenRecalls} allergen recall{v.allergenRecalls === 1 ? '' : 's'} (of {v.recallsChecked} &ldquo;undeclared&rdquo; recalls reported in the {v.windowDays} days to {day(v.fetchedAt)}) · source: {v.source}
          </p>
          {v.matches.length ? (
            <Matches matches={v.matches} canRequest={v.canRequest} onAsked={onAsked} testId="recall-watch-matches" />
          ) : (
            <p className="mc-p" data-testid="recall-watch-none">
              None of these recalls names one of your suppliers or is for the same kind of ingredient you buy.
            </p>
          )}
          {v.recent.length ? (
            <details className="mc-stack">
              <summary>The newest allergen recalls checked ({v.recent.length})</summary>
              <ul className="mc-list mc-small" data-testid="recall-watch-recent">
                {v.recent.map((x) => (
                  <li key={x.recall.recallNumber}>
                    {x.recall.date} · {x.recall.firm ? `${x.recall.firm}: ` : ''}
                    {productName(x.recall.product)} · undeclared {x.allergens.map((a) => a.label.toLowerCase()).join(', ')}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <PasteCheck canRequest={v.canRequest} onAsked={onAsked} />
        </>
      ) : null}
    </section>
  );
}
