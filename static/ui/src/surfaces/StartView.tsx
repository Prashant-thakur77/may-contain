// Start: set up for your own data or build the Hartwell Bakehouse demo, follow the getting-started
// checklist, send supplier changes, and remove the demo (all of it, or only its data).
import { useEffect, useRef, useState } from 'react';
import type { ChangePanel, DemoState, SampleNote, SetupCounts, StartView as StartData } from '@shared/types';
import * as api from '../api';
import { subscribeHolds } from '../realtime';
import { isForge } from '../env';
import { openUrl } from '../lib/nav';
import { Banner, ErrorState, JiraLink, Lozenge, Spinner, errorText, useResource } from '../components/ui';
import { ArrowRight, Check, CheckCircle, Circle, Download, Phone, Send, Skip, Trash, ErrorIcon, Hold } from '../components/icons';

export type Nav = (route: string) => void;

function StepIcon({ state }: { state: DemoState['steps'][number]['state'] }) {
  if (state === 'done') return <Check size={18} />;
  if (state === 'doing') return <span className="mc-spinner" />;
  if (state === 'skipped') return <Skip size={18} />;
  if (state === 'error') return <ErrorIcon size={18} />;
  return <Circle size={18} />;
}

const STEP_WORD: Record<string, string> = { done: 'done', doing: 'in progress', todo: 'to do', skipped: 'skipped', error: 'failed' };

function DemoProgress({ demo }: { demo: DemoState }) {
  const done = demo.steps.filter((s) => s.state === 'done' || s.state === 'skipped').length;
  return (
    <div className="mc-stack">
      <ol className="mc-steps" aria-label="Demo build steps">
        {demo.steps.map((s) => (
          <li key={s.id} className="mc-step" data-state={s.state}>
            <span className="mc-step__icon">
              <StepIcon state={s.state} />
            </span>
            <span>
              {s.label}
              <span className="mc-sr-only">: {STEP_WORD[s.state]}</span>
              {s.detail ? <span className="mc-small mc-muted"> · {s.detail}</span> : null}
            </span>
          </li>
        ))}
      </ol>
      <p className="mc-sr-only" role="status" aria-live="polite">
        {demo.status === 'building' ? `Building: ${done} of ${demo.steps.length} steps done` : demo.status === 'ready' ? 'Ready' : ''}
      </p>
    </div>
  );
}

/** The demo builder block: shared by Start and Settings. */
export function DemoBlock({ data, onChange, compact, onSettled }: { data: StartData; onChange: (d: DemoState) => void; compact?: boolean; onSettled?: () => void }) {
  const demo = data.demo;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<null | 'remove' | 'keep'>(null);
  const [removedLeftovers, setRemovedLeftovers] = useState<string[] | null>(null);
  const own = data.mode === 'own';

  // Poll while the build or removal runs (Realtime 'demo' events speed this up).
  useEffect(() => {
    if (demo.status !== 'building' && demo.status !== 'removing') return;
    let live = true;
    const tick = async () => {
      try {
        const d = await api.getDemoState();
        if (!live) return;
        onChange(d);
        if (d.status === 'none' && demo.status === 'removing') setRemovedLeftovers(d.leftovers ?? []);
        if (d.status !== 'building' && d.status !== 'removing') onSettled?.();
      } catch {
        /* keep polling */
      }
    };
    const t = window.setInterval(tick, isForge() ? 1500 : 400);
    const unsub = subscribeHolds((e) => e.type === 'demo' && void tick());
    return () => {
      live = false;
      window.clearInterval(t);
      unsub();
    };
  }, [demo.status, onChange, onSettled]);

  const build = async () => {
    setBusy(true);
    setErr(null);
    setRemovedLeftovers(null);
    try {
      onChange(await api.buildDemo());
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    setErr(null);
    try {
      const d = confirming === 'keep' ? await api.keepProjects() : await api.removeDemo();
      onChange(d);
      setConfirming(null);
      if (d.status !== 'building' && d.status !== 'removing') onSettled?.();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const showSteps = demo.status !== 'none' || compact;
  return (
    <div className="mc-stack mc-stack--lg">
      {err ? <Banner tone="danger" title="That did not work" role="alert">{err}</Banner> : null}
      {demo.status === 'error' && demo.leftovers?.length ? (
        <div className="mc-stack">
          <Banner tone="warning" title="Removal not finished">
            {demo.error}
            <ul className="mc-p" style={{ margin: 0, paddingLeft: 18 }}>
              {demo.leftovers.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </Banner>
          <span>
            <button type="button" className="mc-btn" onClick={remove} disabled={busy || !data.canAdmin}>
              <Trash /> Remove demo again
            </button>
          </span>
        </div>
      ) : own && demo.status === 'error' ? (
        <div className="mc-stack">
          <Banner tone="danger" title="The setup stopped">{demo.error}</Banner>
          <span>
            <button type="button" className="mc-btn mc-btn--primary" onClick={() => void setupOwnAnd(onChange, setErr, setBusy)} disabled={busy || !data.canAdmin}>
              Try the setup again
            </button>
          </span>
        </div>
      ) : own ? null : demo.status === 'none' || demo.status === 'error' ? (
        <div className="mc-stack">
          {!data.canAdmin ? (
            <Banner tone="warning" title="Ask a Jira admin to click this">
              Building the demo creates two projects, so it needs Jira admin rights. Everything else in May Contain works without them.
            </Banner>
          ) : null}
          {demo.status === 'error' && demo.error ? <Banner tone="danger" title="The build stopped">{demo.error}</Banner> : null}
          <div className="mc-row">
            <button type="button" className="mc-btn mc-btn--primary mc-btn--large" onClick={build} disabled={busy || !data.canAdmin}>
              {demo.status === 'error' ? 'Try the build again' : 'Build the Hartwell Bakehouse demo'}
            </button>
            {!compact ? <span className="mc-small mc-muted">About 40 seconds. Nothing outside the new projects is changed.</span> : null}
          </div>
        </div>
      ) : null}

      {own && demo.status === 'ready' && demo.leftovers?.length ? (
        <Banner tone="warning" title="Demo data removed, with leftovers">
          {demo.error}
          <ul className="mc-p" style={{ margin: 0, paddingLeft: 18 }}>
            {demo.leftovers.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </Banner>
      ) : null}
      {removedLeftovers ? (
        removedLeftovers.length ? (
          <Banner tone="warning" title="Demo removed, with leftovers">
            <ul className="mc-p" style={{ margin: 0, paddingLeft: 18 }}>
              {removedLeftovers.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </Banner>
        ) : (
          <Banner tone="success" title="Demo removed">Everything the demo created is gone.</Banner>
        )
      ) : null}

      {showSteps && demo.steps.length ? (
        <div className="mc-box">
          <div className="mc-row mc-row--between" style={{ marginBottom: 8 }}>
            <h3 className="mc-h4">{own ? 'What the setup creates' : 'What the demo builds'}</h3>
            {demo.status === 'building' ? <Lozenge tone="info">{own ? 'Setting up' : 'Building'}</Lozenge> : null}
            {demo.status === 'removing' ? <Lozenge tone="neutral">Removing</Lozenge> : null}
          </div>
          <DemoProgress demo={demo} />
          {demo.status === 'ready' ? (
            <div className="mc-stack" style={{ marginTop: 12 }}>
              <p className="mc-ready">
                <CheckCircle size={22} /> Ready
              </p>
              <div className="mc-row">
                {demo.links.map((l) => (
                  <JiraLink key={l.url} href={l.url} className="mc-btn mc-btn--small">
                    {l.label}
                  </JiraLink>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {demo.status === 'ready' && !own ? (
        <div className="mc-stack">
          {demo.error ? (
            <Banner tone="warning" title="Remove demo was refused" role="status">
              {demo.error}
            </Banner>
          ) : null}
          {!confirming ? (
            <div className="mc-row">
              <button type="button" className="mc-btn" onClick={() => setConfirming('keep')} disabled={!data.canAdmin}>
                Keep the projects, remove the demo data
              </button>
              <button type="button" className="mc-btn mc-btn--subtle" onClick={() => setConfirming('remove')} disabled={!data.canAdmin}>
                <Trash /> Remove demo
              </button>
            </div>
          ) : (
            <div className="mc-box mc-stack" role="group" aria-labelledby="mc-remove-q">
              <p id="mc-remove-q" className="mc-p mc-strong">
                {confirming === 'keep' ? 'Remove the demo data and keep the projects?' : 'Remove everything the demo created?'}
              </p>
              <p className="mc-p mc-subtle">
                {confirming === 'keep'
                  ? 'The demo print jobs, supplier change requests, bakery products, recipes, labels and its Assets schema go. The Supplier changes and Label print projects, the request type and the Send to print guard stay, ready for your own data. Anything you imported stays.'
                  : 'Both projects go, with every request and print job in them, and the demo bakery data and settings. If you imported anything, this is refused: use "Keep the projects, remove the demo data", which keeps what you imported.'}
              </p>
              <p className="mc-p mc-subtle">This cannot be undone. The audit record of answers is kept either way.</p>
              <div className="mc-row">
                <button type="button" className="mc-btn mc-btn--danger" onClick={remove} disabled={busy}>
                  {confirming === 'keep' ? 'Remove the demo data' : 'Remove demo'}
                </button>
                <button type="button" className="mc-btn mc-btn--subtle" onClick={() => setConfirming(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

async function setupOwnAnd(onChange: (d: DemoState) => void, setErr: (e: string | null) => void, setBusy: (b: boolean) => void) {
  setBusy(true);
  setErr(null);
  try {
    onChange(await api.setupOwn());
  } catch (e) {
    setErr(errorText(e));
  } finally {
    setBusy(false);
  }
}

interface Sent {
  requestKey: string;
  requestUrl: string;
  label: string;
  panel?: ChangePanel;
}

function SendResult({ sent, nav, holdsUrl }: { sent: Sent; nav?: Nav; holdsUrl: string }) {
  const p = sent.panel;
  const final = p && ['held', 'passed', 'needs_input', 'error'].includes(p.status);
  const held = p?.impact.flatMap((r) => r.printJobs.filter((j) => j.outcome === 'held').map((j) => ({ ...j, product: r.product }))) ?? [];
  return (
    <div className="mc-box mc-stack" aria-live="polite" data-testid="send-result">
      <div className="mc-row">
        <JiraLink href={sent.requestUrl} className="mc-link mc-strong">
          {sent.requestKey}
        </JiraLink>
        <span className="mc-subtle">{sent.label}</span>
        {!final ? <Spinner label={p?.stage ? `Running: ${p.stage}` : 'Queued'} /> : null}
        {p?.status === 'held' ? <Lozenge tone="danger">Held</Lozenge> : null}
        {p?.status === 'passed' ? <Lozenge tone="success">Passed</Lozenge> : null}
        {p?.status === 'needs_input' ? <Lozenge tone="warning">Needs input</Lozenge> : null}
        {p?.status === 'error' ? <Lozenge tone="danger">Error</Lozenge> : null}
      </div>
      {p?.repeats ? (
        <p className="mc-p" data-testid="send-repeat">
          The same note is already on <JiraLink href={p.repeats.url}>{p.repeats.requestKey}</JiraLink>, so it was not checked twice. This is its result.
        </p>
      ) : null}
      {p?.status === 'held' ? (
        <div className="mc-stack">
          <p className="mc-p">
            <Hold size={16} style={{ verticalAlign: -3, marginRight: 4 }} />
            {held.length} print job{held.length === 1 ? '' : 's'} on hold: {held.map((h) => `${h.product} (${h.issueKey})`).join(', ')}.
          </p>
          <span>
            {nav ? (
              <button type="button" className="mc-btn mc-btn--primary" onClick={() => nav('/holds')}>
                See Labels on hold <ArrowRight />
              </button>
            ) : (
              <JiraLink href={holdsUrl} className="mc-btn mc-btn--primary">
                See Labels on hold <ArrowRight />
              </JiraLink>
            )}
          </span>
        </div>
      ) : null}
      {p?.status === 'passed' ? (
        <p className="mc-p">
          <CheckCircle size={16} style={{ verticalAlign: -3, marginRight: 4, color: 'inherit' }} />
          {p.passReason ?? p.events.find((e) => e.stage === 'Rules')?.summary ?? 'Passed'}. Nothing is held.
        </p>
      ) : null}
      {p?.status === 'needs_input' ? <p className="mc-p">{p.gaps?.[0]?.text ?? p.unclear[0] ?? 'The note needs more detail.'} Finish it on the request’s Supplier change panel.</p> : null}
    </div>
  );
}

function SupplierChanges({ data, nav }: { data: StartData; nav?: Nav }) {
  const [selected, setSelected] = useState<string>(data.samples[0]?.id ?? '');
  const [own, setOwn] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent[]>([]);
  const latest = useRef<Sent[]>([]);
  latest.current = sent;
  const sample = data.samples.find((s) => s.id === selected);
  const harmless = data.samples.find((s) => s.id === 'harmless');

  // Follow each sent request until it is held or passed.
  useEffect(() => {
    const open = sent.filter((s) => !s.panel || ['queued', 'running', 'none'].includes(s.panel.status));
    if (!open.length) return;
    let live = true;
    const tick = async () => {
      const updated = await Promise.all(
        latest.current.map(async (s) => {
          if (s.panel && !['queued', 'running', 'none'].includes(s.panel.status)) return s;
          try {
            return { ...s, panel: await api.getChangePanel(s.requestKey) };
          } catch {
            return s;
          }
        }),
      );
      if (live) setSent(updated);
    };
    const t = window.setTimeout(tick, isForge() ? 2000 : 500);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [sent]);

  const send = async (p: { sampleId?: string; text?: string }, label: string) => {
    setSending(true);
    setErr(null);
    try {
      const r = await api.sendSupplierChange(p);
      setSent((xs) => [{ requestKey: r.requestKey, requestUrl: r.requestUrl, label }, ...xs].slice(0, 4));
      if (p.text) setOwn('');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="mc-stack mc-stack--lg" aria-labelledby="mc-send-h">
      <div className="mc-stack">
        <h2 id="mc-send-h" className="mc-h2">
          Send a supplier change
        </h2>
        <p className="mc-p mc-subtle">
          Each note becomes a real request in the Supplier changes service project. May Contain reads it, checks every allergen against the labels, and holds
          only the print jobs that need an answer.
          {data.mode === 'own' ? ' Suppliers can also write in themselves through the project’s portal or email channel.' : ''}
        </p>
      </div>
      {err ? <Banner tone="danger" role="alert" title="Not sent">{err}</Banner> : null}
      {data.samples.length ? (
      <div className="mc-samples" role="group" aria-label="Sample supplier notes">
        {data.samples.map((s: SampleNote) => (
          <button key={s.id} type="button" className="mc-sample" aria-pressed={s.id === selected} onClick={() => setSelected(s.id)}>
            <span className="mc-strong">{s.title}</span>
            <span className="mc-sample__from">From: {s.from}</span>
            <span className="mc-sample__expect">{s.expect}</span>
          </button>
        ))}
      </div>
      ) : null}
      {sample ? (
        <div className="mc-stack">
          <pre className="mc-note-preview" aria-label={`Note text: ${sample.title}`} tabIndex={0}>
            {sample.text}
          </pre>
          <div className="mc-row">
            <button type="button" className="mc-btn mc-btn--primary" onClick={() => send({ sampleId: sample.id }, sample.title)} disabled={sending}>
              <Send /> Send this note
            </button>
            {harmless && harmless.id !== sample.id ? (
              <button type="button" className="mc-btn" onClick={() => send({ sampleId: harmless.id }, harmless.title)} disabled={sending}>
                Send a harmless change
              </button>
            ) : null}
            {sent.length ? null : <span className="mc-small mc-muted">Expected: {sample.expect}</span>}
          </div>
        </div>
      ) : null}
      {sent.length ? (
        <div className="mc-stack">
          {sent.map((s) => (
            <SendResult key={s.requestKey} sent={s} nav={nav} holdsUrl={data.appUrls.holds} />
          ))}
        </div>
      ) : null}
      <form
        className="mc-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (own.trim()) void send({ text: own }, 'Your note');
        }}
      >
        <div className="mc-field">
          <label className="mc-label" htmlFor="mc-own-note">
            {data.samples.length ? 'Or write your own note' : 'Paste a supplier note'}
          </label>
          <textarea
            id="mc-own-note"
            className="mc-textarea"
            rows={4}
            value={own}
            onChange={(e) => setOwn(e.target.value)}
            placeholder="e.g. From 1 March, Ostrander Seasonings item OST-644 will include mustard powder."
          />
          <span className="mc-help">Name a supplier and an item code or ingredient. Anything the note does not say is left out, never guessed.</span>
        </div>
        <span>
          <button type="submit" className="mc-btn" disabled={sending || !own.trim()}>
            Send my note
          </button>
        </span>
      </form>
    </section>
  );
}

/** An own-data site with nothing imported can still try the demo in its two projects. */
function TryDemoHere({ onChange }: { onChange: (d: DemoState) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const build = async () => {
    setBusy(true);
    setErr(null);
    try {
      onChange(await api.buildDemo());
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mc-box mc-stack" aria-labelledby="mc-try-h" data-testid="try-demo-here">
      <h2 id="mc-try-h" className="mc-h4">
        Nothing imported yet? Try the demo here
      </h2>
      <p className="mc-p mc-subtle">
        Builds the Hartwell Bakehouse demo in these two projects, so you can send a note and see a hold before you bring in your own data. Remove it again from this page when you are done.
      </p>
      {err ? <Banner tone="danger" title="That did not work" role="alert">{err}</Banner> : null}
      <span>
        <button type="button" className="mc-btn" onClick={() => void build()} disabled={busy}>
          Build the Hartwell Bakehouse demo
        </button>
      </span>
    </section>
  );
}

/** The getting-started checklist for a site set up with its own data. */
function GettingStarted({ data, go }: { data: StartData; go: (route: string, url: string) => void }) {
  const c: SetupCounts = data.counts;
  const importUrl = (kind: string) => data.appUrls.holds.replace(/\/holds$/, `/import?kind=${kind}`);
  const imp = (kind: string) => () => go(`/import?kind=${kind}`, importUrl(kind));
  const items: { id: string; title: string; done: boolean; status: string; help: string; action?: { label: string; run: () => void } }[] = [
    {
      id: 'projects',
      title: 'Jira projects',
      done: !!data.projects,
      status: data.projects ? `Supplier changes (${data.projects.sup}) and Label print (${data.projects.lp})` : 'Not set up',
      help: 'Supplier notes arrive as requests in Supplier changes. Print jobs in Label print are what May Contain holds.',
    },
    {
      id: 'ingredients',
      title: 'Ingredients and supplier statements',
      done: c.ingredients > 0,
      status: c.ingredients ? `${c.ingredients} on file` : 'None yet',
      help: 'One row per supplier item, with the ingredient statement as printed on the spec sheet.',
      action: { label: 'Import ingredients', run: imp('ingredients') },
    },
    {
      id: 'products',
      title: 'Products',
      done: c.products > 0,
      status: c.products ? `${c.products} on file` : 'None yet',
      help: 'One row per finished product: barcode (GTIN), name and product line.',
      action: { label: 'Import products', run: imp('products') },
    },
    {
      id: 'recipes',
      title: 'Recipes',
      done: c.products > 0 && c.recipes >= c.products,
      status: c.products ? `${c.recipes} of ${c.products} products have a recipe` : 'Import products first',
      help: 'Which supplier items go into each product, in label order.',
      action: { label: 'Import recipes', run: imp('recipes') },
    },
    {
      id: 'labels',
      title: 'Current labels',
      done: c.products > 0 && c.labels >= c.products,
      status: c.products ? `${c.labels} of ${c.products} products have a current label` : 'Import products first',
      help: 'The printed ingredient list and Contains line on the shelf today. A change is compared with these.',
      action: { label: 'Import labels', run: imp('labels') },
    },
    {
      id: 'printjobs',
      title: 'Print jobs',
      done: c.printJobs > 0,
      status: c.printJobs ? `${c.printJobs} waiting to print` : 'None yet',
      help: 'Upcoming print runs. Only a print job can be held; a product without one is checked and reported, never held.',
      action: { label: 'Import print jobs', run: imp('printjobs') },
    },
  ];
  const left = items.filter((x) => !x.done).length;
  return (
    <section className="mc-stack mc-stack--lg" aria-labelledby="mc-gs-h" data-testid="getting-started">
      <div className="mc-stack">
        <h2 id="mc-gs-h" className="mc-h2">
          Getting started
        </h2>
        <p className="mc-p mc-subtle">
          {left ? `${items.length - left} of ${items.length} done. Import in this order: each file refers to the one before it.` : 'Your data is in. Run the label check, then send a supplier note to see it work.'}{' '}
          Each import has a template, a sample and a list of its columns; nothing is written while a row has a problem.
        </p>
      </div>
      <ol className="mc-checklist">
        {items.map((x) => (
          <li key={x.id} className="mc-box mc-checklist__item" data-done={x.done || undefined}>
            <span className={x.done ? 'mc-check-ok' : 'mc-muted'} aria-hidden="true">
              {x.done ? <CheckCircle size={20} /> : <Circle size={20} />}
            </span>
            <span className="mc-stack" style={{ gap: 2 }}>
              <span className="mc-strong">
                {x.title}
                <span className="mc-sr-only">: {x.done ? 'done' : 'to do'}</span>
              </span>
              <span className="mc-small">{x.status}</span>
              <span className="mc-small mc-subtle">{x.help}</span>
            </span>
            {x.action ? (
              <button type="button" className={`mc-btn mc-btn--small${!x.done && items.find((y) => !y.done)?.id === x.id ? ' mc-btn--primary' : ''}`} onClick={x.action.run}>
                {x.action.label}
              </button>
            ) : data.projects ? (
              <span className="mc-row">
                <JiraLink href={data.projects.supUrl} className="mc-btn mc-btn--small">
                  Supplier changes
                </JiraLink>
                <JiraLink href={data.projects.lpUrl} className="mc-btn mc-btn--small">
                  Label print
                </JiraLink>
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="mc-samples">
        <div className="mc-box mc-stack">
          <h3 className="mc-h4">Settings</h3>
          <p className="mc-p mc-subtle">Choose your market, and a backup owner for each product line: they are asked when a label has no owner, and when the owner does not answer in time.</p>
          <span>
            <button type="button" className="mc-btn mc-btn--small" onClick={() => void openUrl(data.appUrls.settings)}>
              Open Settings <ArrowRight />
            </button>
          </span>
        </div>
        <div className="mc-box mc-stack">
          <h3 className="mc-h4">Label check</h3>
          <p className="mc-p mc-subtle">Compares every current label with today&apos;s recipe, so you start from labels that match before the first supplier change.</p>
          <span>
            <button type="button" className="mc-btn mc-btn--small" onClick={() => go('/labels', data.appUrls.holds.replace(/\/holds$/, '/labels'))}>
              Run the label check <ArrowRight />
            </button>
          </span>
        </div>
        <div className="mc-box mc-stack">
          <h3 className="mc-h4">Let suppliers write in</h3>
          <p className="mc-p mc-subtle">
            In the Supplier changes project, add the Supplier change request type to a portal group (Project settings → Request types), or turn on its email
            channel. Notes from email can take a few minutes to arrive.
          </p>
        </div>
      </div>
    </section>
  );
}

/** The two ways in on a fresh site. */
function Choose({ data, onChange }: { data: StartData; onChange: (d: DemoState) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mc-stack mc-stack--lg">
      {!data.canAdmin ? (
        <Banner tone="warning" title="Ask a Jira admin to set this up">
          Both choices create Jira projects, so they need Jira admin rights. Once set up, anyone can answer the questions May Contain asks them.
        </Banner>
      ) : null}
      {err ? <Banner tone="danger" title="That did not work" role="alert">{err}</Banner> : null}
      <div className="mc-samples mc-samples--two">
        <section className="mc-box mc-stack" aria-labelledby="mc-own-h" data-testid="choose-own">
          <h2 id="mc-own-h" className="mc-h3">
            Use your own data
          </h2>
          <p className="mc-p">
            Creates two Jira projects and nothing else: <b>Supplier changes</b>, where supplier notes arrive as requests, and <b>Label print</b>, where print
            jobs wait and Send to print is blocked while a question is open. Then you import your ingredients, products, recipes, labels and print jobs from
            CSV files.
          </p>
          <span>
            <button type="button" className="mc-btn mc-btn--primary mc-btn--large" onClick={() => void setupOwnAnd(onChange, setErr, setBusy)} disabled={busy || !data.canAdmin}>
              Set up with my own data
            </button>
          </span>
          <span className="mc-small mc-muted">About 20 seconds. Needs Jira Service Management (its Free plan is enough).</span>
        </section>
        <section className="mc-box mc-stack" aria-labelledby="mc-demo-h2">
          <h2 id="mc-demo-h2" className="mc-h3">
            Try the demo first
          </h2>
          <p className="mc-p">
            Builds Hartwell Bakehouse, a fictional bakery with suppliers, recipes, labels and this week&apos;s print jobs, so you can watch a hold happen in
            two minutes. Later, remove it all, or keep its two projects and remove only the bakery data.
          </p>
          <DemoBlock data={data} onChange={onChange} />
        </section>
      </div>
    </div>
  );
}

export function StartView({ nav }: { nav?: Nav }) {
  const r = useResource(() => api.getStart());
  if (r.error && !r.data) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!r.data) return <Spinner />;
  const data = r.data;
  const ready = data.demo.status === 'ready';
  const go = (route: string, url: string) => (nav ? nav(route) : void openUrl(url));
  const setDemo = (d: DemoState) => r.setData((prev) => (prev ? { ...prev, demo: d } : prev));
  const settled = () => void r.reload();
  const fresh = data.mode === 'none' && (data.demo.status === 'none' || data.demo.status === 'error');
  const own = data.mode === 'own';

  return (
    <div className="mc-stack mc-stack--xl">
      <div className="mc-hero">
        <div className="mc-stack mc-stack--lg">
          <p className="mc-eyebrow">{own ? 'Your bakery' : fresh ? 'Get started' : 'Hartwell Bakehouse · a fictional bakery'}</p>
          <h1 className="mc-hero__title">Catch the label before it prints.</h1>
          <p className="mc-lead">
            {own
              ? 'When a supplier note adds an allergen your label does not declare, May Contain holds that product’s print jobs and asks one named person. Bring in your data below, then send a note.'
              : fresh
                ? 'When a supplier note adds an allergen your label does not declare, May Contain holds that product’s print jobs in Jira and asks one named person. Start with your own data, or try it on a demo bakery first.'
                : 'One click builds a small bakery on this site: a supplier-change service desk, its suppliers, ingredients, recipes and labels, and a Label print project with this week’s print jobs. One click removes it all.'}
          </p>
          {fresh || (own && ready && !data.demo.leftovers?.length) ? null : <DemoBlock data={data} onChange={setDemo} onSettled={settled} />}
        </div>
        <aside className="mc-card mc-stack" aria-labelledby="mc-how-h">
          <h2 id="mc-how-h" className="mc-h3">
            How a hold works
          </h2>
          <ol className="mc-stack" style={{ margin: 0, paddingLeft: 20 }}>
            <li>A supplier&apos;s note arrives as a service request.</li>
            <li>The note is read into fields, and every field must quote the note word for word.</li>
            <li>Fixed rules compare allergens before and after the change. A model never decides an allergen.</li>
            <li>Each affected print job is held, and one named person is asked.</li>
            <li>Jira blocks Send to print until that person answers.</li>
          </ol>
          <hr className="mc-divider" style={{ margin: '4px 0' }} />
          <p className="mc-small mc-muted mc-p">
            Not a recall tool and not cross-contact management: it covers allergen declarations before the label prints.
          </p>
        </aside>
      </div>

      {fresh ? <Choose data={data} onChange={(d) => (setDemo(d), d.status === 'building' ? void r.reload() : undefined)} /> : null}

      {own && ready ? (
        <>
          <hr className="mc-divider" />
          {data.canAdmin && !(data.counts.ingredients || data.counts.products || data.counts.labels || data.counts.printJobs) ? (
            <TryDemoHere onChange={setDemo} />
          ) : null}
          <GettingStarted data={data} go={go} />
          <hr className="mc-divider" />
          <SupplierChanges data={data} nav={nav} />
        </>
      ) : null}

      {!own && ready ? (
        <>
          <hr className="mc-divider" />
          <SupplierChanges data={data} nav={nav} />
          <hr className="mc-divider" />
          <section className="mc-stack mc-stack--lg" aria-labelledby="mc-next-h">
            <h2 id="mc-next-h" className="mc-h2">
              Then try
            </h2>
            <div className="mc-samples">
              <div className="mc-box mc-stack">
                <h3 className="mc-h4">Labels on hold</h3>
                <p className="mc-p mc-subtle">Every held print job, live, with the quoted evidence and the one person who must answer.</p>
                <span>
                  <button type="button" className="mc-btn" onClick={() => go('/holds', data.appUrls.holds)}>
                    Open Labels on hold <ArrowRight />
                  </button>
                </span>
              </div>
              <div className="mc-box mc-stack">
                <h3 className="mc-h4">Packet check</h3>
                <p className="mc-p mc-subtle">Point a phone at a packet, or at the printed sample card, and see what the label is missing.</p>
                <div className="mc-row">
                  <a className="mc-btn" href="./sample-card.pdf" download target="_blank" rel="noreferrer">
                    <Download /> Download the sample card
                  </a>
                  <button type="button" className="mc-btn mc-btn--subtle" onClick={() => go('/scan', data.appUrls.scan)}>
                    <Phone /> Scan a packet
                  </button>
                </div>
              </div>
              <div className="mc-box mc-stack">
                <h3 className="mc-h4">Results</h3>
                <p className="mc-p mc-subtle">How the rules score on real food labels against a keyword list, including where they miss.</p>
                <span>
                  <button type="button" className="mc-btn" onClick={() => go('/results', data.appUrls.results)}>
                    See the results <ArrowRight />
                  </button>
                </span>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
