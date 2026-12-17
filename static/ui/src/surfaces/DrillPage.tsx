// Hold drill: practise an allergen change. The person a real hold would ask gets a question marked as practice;
// the page shows how long the answer took, which labels were found, and who a change would reach today.
import { useState, type FormEvent } from 'react';
import { drillQuestion, type DrillChoice, type DrillResult, type DrillRow, type DrillView, type ReadyRow } from '@shared/drill';
import { toCsv } from '@shared/registers';
import * as api from '../api';
import { Banner, ErrorState, JiraLink, Lozenge, Spinner, errorText, useResource } from '../components/ui';
import { ExportBar } from '../components/ExportBar';
import { formatWhen } from '../lib/format';
import { stamp } from '../lib/download';

type Nav = (path: string) => void;
const CHOICES: { id: DrillChoice; title: string; desc: string }[] = [
  { id: 'change_label', title: 'Change the label', desc: 'Stop the print job and declare the allergen first.' },
  { id: 'reject', title: 'Reject the ingredient', desc: 'Stop the print job and tell the supplier no.' },
  { id: 'not_affected', title: 'Not affected', desc: 'Let the label print as it is.' },
];
const HOW: Record<ReadyRow['how'], string> = {
  label_owner: 'Owns the label',
  line_backup: 'Backup for the line',
  default_backup: 'Site backup',
  setup_admin: 'Only the admin who set up the app',
  none: 'Nobody',
};

/** How long something took, in words. */
const took = (min: number): string => (min < 1 ? 'under a minute' : min < 60 ? `${Math.round(min)} min` : min < 1440 ? `${Math.round(min / 6) / 10} h` : `${Math.round(min / 144) / 10} days`);

function Score({ r }: { r: DrillResult }) {
  const all = r.found.length + r.missed.length;
  return (
    <span>
      {r.found.length} of {all} labels found
      {r.missed.length ? `; missed ${r.missed.join(', ')}` : ''}
      {r.extra.length ? `; ticked in error ${r.extra.join(', ')}` : ''}
      {r.stopped ? '' : '; the label would have printed undeclared'}
    </span>
  );
}

function AnswerForm({ d, v, onDone }: { d: DrillRow; v: DrillView; onDone: (r: DrillResult & { minutes: number }) => void }) {
  const [choice, setChoice] = useState<DrillChoice | ''>('');
  const [picked, setPicked] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!choice) return setErr('Choose what you would do with the label.');
    setBusy(true);
    setErr('');
    try {
      onDone(await api.answerDrill({ id: d.id, choice, products: picked }));
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="mc-stack" onSubmit={submit} aria-label="Your drill answer" data-testid="drill-form">
      <p className="mc-p">
        <strong>{drillQuestion(d)}</strong>
      </p>
      <fieldset className="mc-choices">
        <legend className="mc-label">The {d.product} label</legend>
        {CHOICES.map((c) => (
          <label key={c.id} className="mc-choice" data-checked={choice === c.id}>
            <input type="radio" name="drill-choice" value={c.id} checked={choice === c.id} onChange={() => setChoice(c.id)} />
            <span>
              <span className="mc-choice__title">{c.title}</span>
              <span className="mc-choice__desc">{c.desc}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="mc-run__pick">
        <legend className="mc-label">Tick every product whose label would need the change</legend>
        {v.products.map((p) => (
          <label key={p.id} className="mc-check-label">
            <input type="checkbox" checked={picked.includes(p.id)} onChange={() => setPicked(picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id])} /> {p.label}
          </label>
        ))}
      </fieldset>
      {err ? (
        <p className="mc-small mc-warning-text" role="alert">
          {err}
        </p>
      ) : null}
      <div>
        <button type="submit" className="mc-btn mc-btn--primary" disabled={busy} data-testid="drill-answer">
          Answer the drill
        </button>
      </div>
    </form>
  );
}

export function DrillPage({ nav }: { nav?: Nav }) {
  const r = useResource<DrillView>(() => api.getDrills(), []);
  const [ingredientId, setIngredientId] = useState<string | null>(null);
  const [allergen, setAllergen] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<(DrillResult & { minutes: number }) | null>(null);
  const v = r.data;
  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!v) return <Spinner />;
  const ing = ingredientId ?? v.suggestion?.ingredientId ?? '';
  const alg = allergen ?? v.suggestion?.allergen ?? '';
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      await r.reload();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  if (!v.products.length)
    return (
      <div className="mc-empty" data-testid="drill-empty">
        <h1 className="mc-h2">Hold drill</h1>
        <p className="mc-p mc-subtle">There are no products with a recipe to practise on yet. Build the demo, or import your data first.</p>
      </div>
    );
  const weak = v.ready.filter((x) => x.how === 'setup_admin' || x.how === 'none' || x.ownerGone);
  const rows = [...v.open, ...v.history];
  const csv = () => toCsv(['Work item', 'Started', 'Ingredient', 'Allergen', 'Label', 'Asked', 'Why', 'State', 'Minutes', 'Labels found', 'Missed', 'Ticked in error', 'Label stopped'], rows.map((d) => [d.issue.key, d.startedAt, d.ingredient, d.allergenLabel, d.product, d.owner, d.ownerReason, d.state, d.minutes ?? '', d.result?.found.join('; ') ?? '', d.result?.missed.join('; ') ?? '', d.result?.extra.join('; ') ?? '', d.result ? (d.result.stopped ? 'yes' : 'no') : '']));
  return (
    <div className="mc-stack mc-stack--xl" data-testid="drill-page">
      <div className="mc-stack">
        {nav ? (
          <button type="button" className="mc-link" style={{ alignSelf: 'flex-start' }} onClick={() => nav('/holds')}>
            Labels on hold
          </button>
        ) : null}
        <h1 className="mc-h1">Hold drill</h1>
        <p className="mc-lead">A fire drill for allergen changes. Send a made-up change to the person a real one would reach, and see how long the answer takes. Nothing is held.</p>
      </div>
      {v.history.length ? <section className="mc-stats" aria-label="Drill results so far">
        <div>
          <span className="mc-stats__n" data-testid="drill-median">
            {v.stats.medianMinutes === null ? '-' : took(v.stats.medianMinutes)}
          </span>
          <span className="mc-small mc-subtle">median time to an answer</span>
        </div>
        <div>
          <span className="mc-stats__n">{v.stats.answered}</span>
          <span className="mc-small mc-subtle">answered, {v.stats.full} with every label right</span>
        </div>
        <div>
          <span className="mc-stats__n">{v.stats.missed}</span>
          <span className="mc-small mc-subtle">closed without an answer</span>
        </div>
      </section> : null}
      <div aria-live="polite">
        {done ? (
          <Banner tone={done.full ? 'success' : 'warning'} title={done.full ? `Every label found in ${took(done.minutes)}` : `Answered in ${took(done.minutes)}`}>
            <p className="mc-p" data-testid="drill-result">
              <Score r={done} />.
            </p>
          </Banner>
        ) : null}
        {err ? (
          <p className="mc-small mc-warning-text" role="alert">
            {err}
          </p>
        ) : null}
      </div>
      {v.open.length ? (
        v.open.map((d) => (
          <section key={d.id} className="mc-card mc-stack" aria-labelledby={`drill-${d.id}`} data-testid="drill-open">
            <div className="mc-row">
              <Lozenge tone="warning">Practice</Lozenge>
              {d.overdue ? <Lozenge tone="danger">Over {took(v.targetMinutes)}</Lozenge> : null}
              <span className="mc-small mc-subtle">
                <JiraLink href={d.issue.url}>{d.issue.key}</JiraLink> · started {formatWhen(d.startedAt)} by {d.startedBy}
              </span>
            </div>
            <h2 className="mc-h2" id={`drill-${d.id}`}>
              {d.yours ? 'You are asked' : `Waiting for ${d.owner}`}
            </h2>
            <p className="mc-p mc-subtle">
              {d.ingredient} and {d.allergenLabel.toLowerCase()}, on the {d.product} label. {d.ownerReason.replace(/\.$/, '')}.
            </p>
            {d.yours ? <AnswerForm d={d} v={v} onDone={(x) => { setDone(x); void r.reload(); }} /> : null}
            <div>
              <button type="button" className="mc-btn mc-btn--subtle mc-btn--small" disabled={busy} onClick={() => void act(() => api.missDrill(d.id))}>
                Close it as missed
              </button>
            </div>
          </section>
        ))
      ) : (
        <form
          className="mc-card mc-stack"
          aria-label="Start a hold drill"
          onSubmit={(e) => {
            e.preventDefault();
            setDone(null);
            void act(() => api.startDrill({ ingredientId: ing, allergen: alg }));
          }}
        >
          <h2 className="mc-h2">Start a drill</h2>
          <div className="mc-row">
            <div className="mc-field">
              <label className="mc-label" htmlFor="mc-drill-ing">
                Suppose this ingredient
              </label>
              <select id="mc-drill-ing" className="mc-select" value={ing} onChange={(e) => setIngredientId(e.target.value)} required>
                <option value="">Choose an ingredient</option>
                {v.ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="mc-field">
              <label className="mc-label" htmlFor="mc-drill-alg">
                now contains
              </label>
              <select id="mc-drill-alg" className="mc-select" value={alg} onChange={(e) => setAllergen(e.target.value)} required>
                <option value="">Choose an allergen</option>
                {v.allergens.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mc-row">
            <button type="submit" className="mc-btn mc-btn--primary" disabled={busy || !ing || !alg} data-testid="drill-start">
              Start the drill
            </button>
            <span className="mc-small mc-subtle">Creates one work item marked DRILL, assigns it and sends that person a notification.</span>
          </div>
        </form>
      )}
      <section className="mc-stack" aria-labelledby="mc-ready">
        <h2 className="mc-h2" id="mc-ready">
          Who a change would reach today
        </h2>
        <p className="mc-p" data-testid="ready-summary">
          {weak.length
            ? `${weak.length} of ${v.ready.length} labels have a weak spot: nobody named but the admin who set up the app, or an owner whose account is closed. Set owners and backups in Settings.`
            : `All ${v.ready.length} labels have a named owner or backup with an active account.`}{' '}
          Recent approvers and contributors in Jira are tried before the backups when a real change comes.
        </p>
        <div className="mc-table-wrap">
          <table className="mc-table" aria-labelledby="mc-ready">
            <thead>
              <tr>
                <th scope="col">Label</th>
                <th scope="col">Line</th>
                <th scope="col">Person</th>
                <th scope="col">Why</th>
              </tr>
            </thead>
            <tbody>
              {v.ready.map((x) => (
                <tr key={x.productId} data-testid="ready-row">
                  <th scope="row">{x.product}</th>
                  <td>{x.line}</td>
                  <td>{x.who || '-'}</td>
                  <td>
                    {HOW[x.how]} {x.ownerGone ? <Lozenge tone="danger">Owner&apos;s account is closed</Lozenge> : x.how === 'none' || x.how === 'setup_admin' ? <Lozenge tone="warning">Set a backup</Lozenge> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {v.history.length ? (
        <section className="mc-stack" aria-labelledby="mc-drills">
          <div className="mc-row mc-row--between">
            <h2 className="mc-h2" id="mc-drills">
              Past drills
            </h2>
            <ExportBar label="Export the drills" filename={`hold-drills-${stamp()}`} csv={csv} />
          </div>
          <div className="mc-table-wrap">
            <table className="mc-table" aria-labelledby="mc-drills">
              <thead>
                <tr>
                  <th scope="col">Drill</th>
                  <th scope="col">Made-up change</th>
                  <th scope="col">Asked</th>
                  <th scope="col">Time</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {v.history.map((d) => (
                  <tr key={d.id} data-testid="drill-row">
                    <th scope="row">
                      <JiraLink href={d.issue.url}>{d.issue.key}</JiraLink>
                      <div className="mc-small mc-muted">{formatWhen(d.startedAt)}</div>
                    </th>
                    <td>
                      {d.ingredient}: {d.allergenLabel.toLowerCase()}
                    </td>
                    <td>{d.owner}</td>
                    <td>{took(d.minutes ?? 0)}</td>
                    <td>{d.result ? <Score r={d.result} /> : 'No answer'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
