// What is loaded on this site, and the way to take one wrong item out. Nothing is removed while a recipe, a
// question, a label fix or an unprinted job still needs it; the row says which.
import { useState } from 'react';
import type { InventoryItem, InventoryView } from '@shared/registerTypes';
import * as api from '../api';
import { errorText, useResource } from '../components/ui';

const SHOWN = 25;
const KIND = { ingredient: 'Ingredient', product: 'Product' } as const;

export function LoadedItems() {
  const r = useResource(() => api.getInventory(), []);
  const [after, setAfter] = useState<InventoryView | null>(null);
  const [find, setFind] = useState('');
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [said, setSaid] = useState('');
  const view = after ?? r.data;
  if (!view || !view.items.length) return null;
  const q = find.trim().toLowerCase();
  const hits = view.items.filter((i) => !q || `${i.name} ${i.code}`.toLowerCase().includes(q));
  const rows = all || q ? hits : hits.slice(0, SHOWN);
  const remove = async (i: InventoryItem) => {
    setBusy(true);
    setErr('');
    try {
      setAfter(await api.removeItem(i.kind, i.id));
      setSaid(`${i.name} removed.`);
      setAsking('');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const count = (kind: 'ingredient' | 'product') => {
    const n = view.items.filter((i) => i.kind === kind).length;
    return `${n} ${kind}${n === 1 ? '' : 's'}`;
  };
  return (
    <section className="mc-stack" aria-labelledby="mc-loaded-h" data-testid="loaded-items">
      <h2 className="mc-h2" id="mc-loaded-h">
        What is loaded
      </h2>
      <p className="mc-p mc-subtle">
        {count('ingredient')} and {count('product')}. To correct one, import it again. To take out one
        you no longer use, remove it here: past answers and the audit record stay.
      </p>
      <div className="mc-field">
        <label className="mc-label" htmlFor="mc-loaded-find">
          Find by name, item code or GTIN
        </label>
        <input id="mc-loaded-find" className="mc-input" type="search" value={find} onChange={(e) => setFind(e.target.value)} />
      </div>
      <div className="mc-sr-only" role="status" aria-live="polite">
        {said}
      </div>
      {err ? (
        <p className="mc-small mc-warning-text" role="alert">
          {err}
        </p>
      ) : null}
      <div className="mc-table-wrap">
        <table className="mc-table">
          <caption className="mc-sr-only">Ingredients and products loaded on this site</caption>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Code</th>
              <th scope="col">Used</th>
              <th scope="col">Remove</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id}>
                <th scope="row">
                  {i.name}
                  <span className="mc-muted mc-small"> · {KIND[i.kind]}</span>
                </th>
                <td className="mc-mono">{i.code}</td>
                <td>{i.detail}</td>
                <td>
                  {i.blocked ? (
                    <span className="mc-small mc-subtle">{i.blocked}</span>
                  ) : !view.canRemove ? (
                    <span className="mc-small mc-subtle">A Jira admin can remove it.</span>
                  ) : asking === i.id ? (
                    <span className="mc-row">
                      <button type="button" className="mc-btn mc-btn--small mc-btn--danger" disabled={busy} onClick={() => void remove(i)} aria-label={`Yes, remove ${i.name}`} autoFocus>
                        Yes, remove
                      </button>
                      <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" disabled={busy} onClick={() => setAsking('')} aria-label={`Keep ${i.name}`}>
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="mc-btn mc-btn--small" onClick={() => setAsking(i.id)} aria-label={`Remove ${i.name}`}>
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length ? <p className="mc-p mc-muted">Nothing matches.</p> : null}
      {hits.length > rows.length ? (
        <span>
          <button type="button" className="mc-btn mc-btn--small" onClick={() => setAll(true)}>
            Show all {hits.length}
          </button>
        </span>
      ) : null}
    </section>
  );
}
