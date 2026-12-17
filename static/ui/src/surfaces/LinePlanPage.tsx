// Line plan: the run order on a shared line that needs the fewest full allergen cleans, and whose labels a
// supplier change reaches even though their own recipes did not change.
import { useMemo, useState } from 'react';
import { bestOrder, runPlan, type LinePlanView, type LineProduct, type Trace } from '@shared/linePlan';
import { toCsv } from '@shared/registers';
import * as api from '../api';
import { AllergenChip, Banner, ErrorState, Lozenge, Spinner, errorText, useResource } from '../components/ui';
import { ExportBar } from '../components/ExportBar';
import { printableHtml, stamp } from '../lib/download';

type Nav = (path: string) => void;
const idOf = (t: Trace) => (t.vague ? '?' : t.key.split(':')[0]!);
const list = (ts: readonly { label: string }[]) => ts.map((t) => (t.label.startsWith('"') ? t.label : t.label.toLowerCase())).join(', ');
const cleansText = (n: number) => `${n} full clean${n === 1 ? '' : 's'}`;

function NewToLineCard({ v, nav }: { v: LinePlanView; nav?: Nav }) {
  return (
    <>
      {v.newToLine.map((n) => (
        <Banner key={`${n.line}-${n.trace.key}`} tone="warning" title={`${n.trace.label} is new to the ${n.line} line`}>
          <div className="mc-stack" data-testid="new-to-line">
            <p className="mc-p">
              {n.requestKey ? `${n.requestKey} brings it` : 'A supplier change brings it'} with {n.from}. {n.neighbours.length === 1 ? 'One other product runs' : `${n.neighbours.length} other products run`} there without it. Their recipes did not change, so no label is held, but someone should review cross-contact for each:
            </p>
            <ul className="mc-list mc-small">
              {n.neighbours.map((p) => (
                <li key={p.id}>
                  <strong>{p.name}</strong>: {p.palLine ? <>prints &quot;{p.palLine}&quot;{p.warned ? `, which already names ${n.trace.label.toLowerCase()}` : `, which does not name ${n.trace.label.toLowerCase()}`}</> : 'prints no precautionary line'}
                </li>
              ))}
            </ul>
            {nav ? (
              <div>
                <button type="button" className="mc-link" onClick={() => nav('/labels')}>
                  Record the decision in the precautionary register
                </button>
              </div>
            ) : null}
          </div>
        </Banner>
      ))}
    </>
  );
}

function Planner({ line, products, note }: { line: string; products: LineProduct[]; note: string }) {
  const best = useMemo(() => bestOrder(products), [products]);
  const [order, setOrder] = useState<string[]>(() => best.map((p) => p.id));
  const [minutes, setMinutes] = useState('');
  const [said, setSaid] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const byId = new Map(products.map((p) => [p.id, p]));
  const run = order.map((id) => byId.get(id)).filter((p): p is LineProduct => !!p);
  const plan = runPlan(run);
  const fewest = runPlan(bestOrder(run)).cleans;
  const byName = runPlan(products.filter((p) => order.includes(p.id))).cleans;
  const mins = Math.max(0, Math.round(Number(minutes)) || 0);

  const move = (i: number, by: number) => {
    const next = [...order];
    const [id] = next.splice(i, 1);
    next.splice(i + by, 0, id!);
    setOrder(next);
    setMsg(null);
    setSaid(`${byId.get(id!)!.name} is now number ${i + by + 1}. This order needs ${cleansText(runPlan(next.map((x) => byId.get(x)!)).cleans)}.`);
  };
  const toggle = (id: string) => {
    setOrder(order.includes(id) ? order.filter((x) => x !== id) : bestOrder([...run, byId.get(id)!]).map((p) => p.id));
    setMsg(null);
  };
  const record = async () => {
    setBusy(true);
    try {
      const r = await api.saveLinePlan({ line, order });
      setMsg({ tone: 'ok', text: `Recorded in the audit record: ${line}, ${run.length} products, ${cleansText(r.cleans)}.` });
    } catch (e) {
      setMsg({ tone: 'bad', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const rows = () => plan.steps.flatMap((s, i) => [...(s.clean ? [['', 'FULL CLEAN', `Remove: ${list(s.left)}`, '', '']] : []), [String(i + 1), s.name, byId.get(s.id)!.traces.map((t) => t.label).join(', ') || 'None found', byId.get(s.id)!.containsLine, '']]);
  const header = ['Run', 'Product', 'Allergens in the recipe', 'Printed Contains line', 'Done by, time'];
  return (
    <div className="mc-stack mc-stack--xl">
      <section className="mc-card mc-stack" aria-labelledby="mc-run-title">
        <div className="mc-row mc-row--between">
          <h2 className="mc-h2" id="mc-run-title">
            {line}: run order
          </h2>
          <ExportBar
            label="Export the run sheet"
            filename={`run-sheet-${line.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${stamp()}`}
            csv={() => toCsv(header, rows())}
            printable={() => printableHtml(`Run sheet: ${line}`, [`${run.length} products, ${cleansText(plan.cleans)}. Starts from a clean line.`], [{ header, rows: rows() }], [note])}
          />
        </div>
        <p className="mc-p" data-testid="plan-summary" data-cleans={plan.cleans} data-fewest={fewest}>
          <strong>This order needs {cleansText(plan.cleans)}.</strong>{' '}
          {plan.cleans > fewest ? `The fewest possible for these products is ${fewest}.` : 'No order of these products needs fewer.'} {byName > plan.cleans ? `In name order it would be ${byName}.` : ''}
          {mins && byName > plan.cleans ? ` At ${mins} minutes a clean, that is ${(byName - plan.cleans) * mins} minutes less than name order.` : ''}
        </p>
        {run.length ? (
          <ol className="mc-run" aria-label={`Run order for ${line}`}>
            {plan.steps.map((s, i) => {
              const p = byId.get(s.id)!;
              return (
                <li key={s.id} className="mc-run__item" data-testid="run-step">
                  {s.clean ? (
                    <div className="mc-run__clean" data-testid="run-clean">
                      <strong>Full clean.</strong> Left on the line and not in {s.name}: {list(s.left)}
                    </div>
                  ) : null}
                  <div className="mc-run__row">
                    <span className="mc-run__n" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div className="mc-grow">
                      <div className="mc-run__name">{p.name}</div>
                      <div className="mc-row mc-run__chips">
                        {p.traces.map((t) => (
                          <AllergenChip key={t.key} allergen={idOf(t)} label={t.label} />
                        ))}
                        {!p.traces.length ? <span className="mc-small mc-subtle">No allergen found in the recipe</span> : null}
                      </div>
                      {p.incoming.length ? (
                        <p className="mc-small mc-warning-text">
                          Includes {list(p.incoming)} from {p.incoming[0]!.requestKey || 'a supplier change'}, not on the label yet
                        </p>
                      ) : null}
                    </div>
                    <div className="mc-row mc-noprint">
                      <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Run ${p.name} earlier`}>
                        Earlier
                      </button>
                      <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" onClick={() => move(i, 1)} disabled={i === run.length - 1} aria-label={`Run ${p.name} later`}>
                        Later
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mc-p mc-subtle">Choose at least one product to run.</p>
        )}
        <p className="mc-sr-only" role="status" aria-live="polite">
          {said}
        </p>
        <div className="mc-row">
          <button type="button" className="mc-btn" onClick={() => setOrder(bestOrder(run).map((p) => p.id))} disabled={plan.cleans === fewest} data-testid="use-best">
            Use an order with the fewest cleans
          </button>
          <button type="button" className="mc-btn mc-btn--primary" onClick={() => void record()} disabled={busy || !run.length} data-testid="record-plan">
            Record this plan
          </button>
          <span className={`mc-small ${msg?.tone === 'bad' ? 'mc-warning-text' : 'mc-subtle'}`} role="status" data-testid="plan-msg">
            {msg?.text}
          </span>
        </div>
      </section>
      <section className="mc-card mc-stack" aria-labelledby="mc-run-pick">
        <h2 className="mc-h3" id="mc-run-pick">
          Products in this run
        </h2>
        <fieldset className="mc-run__pick">
          <legend className="mc-sr-only">Products to run on {line}</legend>
          {products.map((p) => (
            <label key={p.id} className="mc-check-label">
              <input type="checkbox" checked={order.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}
              {p.incoming.length ? <Lozenge tone="warning">Change pending</Lozenge> : null}
            </label>
          ))}
        </fieldset>
        <div className="mc-field mc-run__mins">
          <label className="mc-label" htmlFor="mc-run-mins">
            Minutes your full clean takes (optional)
          </label>
          <input id="mc-run-mins" className="mc-input" type="number" min={0} max={1440} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
      </section>
    </div>
  );
}

export function LinePlanPage({ nav }: { nav?: Nav }) {
  const r = useResource<LinePlanView>(() => api.getLinePlan(), []);
  const [picked, setPicked] = useState('');
  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} />;
  const v = r.data;
  if (!v) return <Spinner />;
  const line = v.lines.find((l) => l.line === picked) ?? v.lines.find((l) => v.newToLine.some((n) => n.line === l.line)) ?? [...v.lines].sort((a, b) => b.products.length - a.products.length)[0];
  if (!line)
    return (
      <div className="mc-empty" data-testid="line-plan-empty">
        <h1 className="mc-h2">Line plan</h1>
        <p className="mc-p mc-subtle">There are no products with a recipe yet. Build the demo, or import your products and recipes first.</p>
      </div>
    );
  return (
    <div className="mc-stack mc-stack--xl" data-testid="line-plan">
      <div className="mc-stack">
        <h1 className="mc-h1">Line plan</h1>
        <p className="mc-lead">Products on one line share what is left on it. See the run order that needs the fewest full allergen cleans, and which neighbours a supplier change reaches.</p>
      </div>
      <NewToLineCard v={v} nav={nav} />
      <div className="mc-row" role="group" aria-label="Production line">
        {v.lines.map((l) => (
          <button key={l.line} type="button" className={`mc-btn mc-btn--small${l.line === line.line ? ' mc-btn--primary' : ''}`} aria-pressed={l.line === line.line} onClick={() => setPicked(l.line)}>
            {l.line} ({l.products.length})
          </button>
        ))}
      </div>
      <Planner key={line.line} line={line.line} products={line.products} note={v.note} />
      <p className="mc-small mc-subtle">{v.note}</p>
    </div>
  );
}
