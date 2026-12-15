// What the check could not cover, and the three ways a person can finish it: add the missing text, set a field
// the reader missed, or say what they checked by hand. Until one of them happens the change is not a pass.
import { useState, type FormEvent, type ReactNode } from 'react';
import type { ChangePanel as Panel } from '@shared/types';
import * as api from '../api';
import { Banner, errorText } from '../components/ui';
import { Refresh } from '../components/icons';

const FIELDS: [string, string][] = [
  ['new_ingredient', 'New ingredient'],
  ['item_code', 'Item code'],
  ['item_name', 'Item name'],
  ['old_ingredient', 'Old ingredient'],
];

type Act = (fn: () => Promise<unknown>) => Promise<boolean>;

function Way({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open}>
      <summary className="mc-strong">{title}</summary>
      <div style={{ paddingTop: 8 }}>{children}</div>
    </details>
  );
}

export function FinishReading({ p, act, busy }: { p: Panel; act: Act; busy: boolean }) {
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const changes = [...new Set(p.fields.map((f) => f.path.match(/^changes\.(\d+)\./)?.[1]).filter((x): x is string => !!x))];
  const [which, setWhich] = useState(changes[0] ?? '0');
  const [field, setField] = useState(FIELDS[0]![0]);
  const [value, setValue] = useState('');
  const [err, setErr] = useState('');
  if (!p.changeId || !p.gaps?.length) return null;
  const id = p.changeId;
  const codes = p.gaps.map((g) => g.code);
  const needsText = codes.some((c) => ['unread', 'no_text'].includes(c));

  const send = (fn: () => Promise<unknown>, clear: () => void) => async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (await act(fn)) clear();
  };
  const next = String(changes.length);
  return (
    <Banner tone="warning" title="Not fully checked: a person has to finish this">
      <div className="mc-stack" data-testid="gaps">
        <ul className="mc-stack" style={{ margin: 0, paddingLeft: 18, gap: 4 }}>
          {p.gaps.map((g) => (
            <li key={g.text}>{g.text}</li>
          ))}
        </ul>
        <Way title="Add the missing text" open={needsText}>
          <form className="mc-field" onSubmit={send(() => api.addNoteText(id, text), () => setText(''))}>
            <label className="mc-label" htmlFor="mc-add-text">
              Words from the attachment, the email or the supplier
            </label>
            <textarea id="mc-add-text" className="mc-textarea" rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-describedby="mc-add-text-help" />
            <span id="mc-add-text-help" className="mc-help">
              Copy them as written. They are kept with the note under &ldquo;Added by hand&rdquo;, and the whole check runs again.
            </span>
            <span>
              <button type="submit" className="mc-btn" disabled={busy || text.trim().length < 3}>
                Add and check again
              </button>
            </span>
          </form>
        </Way>
        {p.note ? (
          <Way title="Set a field the reader missed">
            <form className="mc-stack" onSubmit={send(() => api.fixField(id, `changes.${which}.${field}`, value), () => setValue(''))}>
              <div className="mc-row" style={{ alignItems: 'flex-end' }}>
                {changes.length ? (
                  <div className="mc-field">
                    <label className="mc-label" htmlFor="mc-set-change">
                      Change
                    </label>
                    <select id="mc-set-change" className="mc-select" value={which} onChange={(e) => setWhich(e.target.value)}>
                      {changes.map((c) => (
                        <option key={c} value={c}>
                          Change {Number(c) + 1}
                        </option>
                      ))}
                      {changes.includes(next) ? null : <option value={next}>Another change</option>}
                    </select>
                  </div>
                ) : null}
                <div className="mc-field">
                  <label className="mc-label" htmlFor="mc-set-field">
                    Field
                  </label>
                  <select id="mc-set-field" className="mc-select" value={field} onChange={(e) => setField(e.target.value)}>
                    {FIELDS.map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mc-field mc-grow">
                  <label className="mc-label" htmlFor="mc-set-value">
                    Words from the note
                  </label>
                  <input id="mc-set-value" className="mc-input" value={value} onChange={(e) => setValue(e.target.value)} />
                </div>
                <button type="submit" className="mc-btn" disabled={busy || !value.trim()}>
                  Set and check again
                </button>
              </div>
            </form>
          </Way>
        ) : null}
        <Way title="I checked it by hand">
          <form
            className="mc-field"
            onSubmit={(e) => {
              if (reason.trim().length < 5) {
                e.preventDefault();
                setErr('Say what you checked; it is kept for audit.');
                return;
              }
              void send(() => api.checkedByHand(id, reason), () => setReason(''))(e);
            }}
          >
            <label className="mc-label" htmlFor="mc-hand">
              What did you check, and what did you find? (required)
            </label>
            <textarea id="mc-hand" className="mc-textarea" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(err)} aria-describedby="mc-hand-help" />
            <span id="mc-hand-help" className="mc-help">
              Saved with your name for audit and added to the request as a comment. Print jobs already on hold stay on hold.
            </span>
            {err ? (
              <span className="mc-error-text" role="alert">
                {err}
              </span>
            ) : null}
            <span>
              <button type="submit" className="mc-btn" disabled={busy}>
                Record and finish
              </button>
            </span>
          </form>
        </Way>
        <span>
          <button type="button" className="mc-btn mc-btn--subtle" onClick={() => void act(() => api.retryChange(id))} disabled={busy}>
            <Refresh size={14} /> Read the request again
          </button>
        </span>
      </div>
    </Banner>
  );
}
