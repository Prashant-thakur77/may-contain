// Start: build the Hartwell Bakehouse demo, send supplier changes, remove it all.
import { useEffect, useRef, useState } from 'react';
import type { ChangePanel, DemoState, SampleNote, StartView as StartData } from '@shared/types';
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
export function DemoBlock({ data, onChange, compact }: { data: StartData; onChange: (d: DemoState) => void; compact?: boolean }) {
  const demo = data.demo;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removedLeftovers, setRemovedLeftovers] = useState<string[] | null>(null);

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
  }, [demo.status, onChange]);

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
      onChange(await api.removeDemo());
      setConfirming(false);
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
      ) : demo.status === 'none' || demo.status === 'error' ? (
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
            <h3 className="mc-h4">What the demo builds</h3>
            {demo.status === 'building' ? <Lozenge tone="info">Building</Lozenge> : null}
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

      {demo.status === 'ready' ? (
        <div className="mc-stack">
          {!confirming ? (
            <span>
              <button type="button" className="mc-btn mc-btn--subtle" onClick={() => setConfirming(true)} disabled={!data.canAdmin}>
                <Trash /> Remove demo
              </button>
            </span>
          ) : (
            <div className="mc-box mc-stack" role="group" aria-labelledby="mc-remove-q">
              <p id="mc-remove-q" className="mc-p mc-strong">
                Remove everything the demo created?
              </p>
              <p className="mc-p mc-subtle">
                Projects, requests, print jobs, master data and the demo settings go. Anything you edited by hand is kept and listed.
              </p>
              <div className="mc-row">
                <button type="button" className="mc-btn mc-btn--danger" onClick={remove} disabled={busy}>
                  Remove demo
                </button>
                <button type="button" className="mc-btn mc-btn--subtle" onClick={() => setConfirming(false)}>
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
      {p?.status === 'needs_input' ? <p className="mc-p">{p.unclear[0] ?? 'The note needs more detail.'}</p> : null}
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
        </p>
      </div>
      {err ? <Banner tone="danger" role="alert" title="Not sent">{err}</Banner> : null}
      <div className="mc-samples" role="group" aria-label="Sample supplier notes">
        {data.samples.map((s: SampleNote) => (
          <button key={s.id} type="button" className="mc-sample" aria-pressed={s.id === selected} onClick={() => setSelected(s.id)}>
            <span className="mc-strong">{s.title}</span>
            <span className="mc-sample__from">From: {s.from}</span>
            <span className="mc-sample__expect">{s.expect}</span>
          </button>
        ))}
      </div>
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
            <span className="mc-small mc-muted">Expected: {sample.expect}</span>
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
            Or write your own note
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

export function StartView({ nav }: { nav?: Nav }) {
  const r = useResource(() => api.getStart());
  if (r.error && !r.data) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!r.data) return <Spinner />;
  const data = r.data;
  const ready = data.demo.status === 'ready';
  const go = (route: string, url: string) => (nav ? nav(route) : void openUrl(url));
  const setDemo = (d: DemoState) => r.setData((prev) => (prev ? { ...prev, demo: d } : prev));

  return (
    <div className="mc-stack mc-stack--xl">
      <div className="mc-hero">
        <div className="mc-stack mc-stack--lg">
          <p className="mc-eyebrow">Hartwell Bakehouse · a fictional bakery</p>
          <h1 className="mc-hero__title">Catch the label before it prints.</h1>
          <p className="mc-lead">
            One click builds a small bakery on this site: a supplier-change service desk, its suppliers, ingredients, recipes and labels, and a Label print
            project with this week&apos;s print jobs. One click removes it all.
          </p>
          <DemoBlock data={data} onChange={setDemo} />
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

      {ready ? (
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
