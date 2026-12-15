// Admin settings: market, refined-oil policy, escalation, backup owners, trusted domains,
// custom synonyms (audited), self-test, and the demo builder.
import { useEffect, useState } from 'react';
import type { FilmState, Market, PersonMatch, SelfTest, Settings, StartView as StartData } from '@shared/types';
import * as api from '../api';
import { allergenName, formatWhen } from '../lib/format';
import { Banner, ErrorState, Spinner, errorText, useResource } from '../components/ui';
import { CheckCircle, ErrorIcon, Trash, Warning } from '../components/icons';
import { DemoBlock } from './StartView';

const MARKETS: { id: Market; label: string }[] = [
  { id: 'US', label: 'United States (FDA, 9 major allergens)' },
  { id: 'EU', label: 'European Union (14 allergens, emphasis in the list)' },
  { id: 'UK', label: 'United Kingdom (14 allergens, FSA)' },
  { id: 'CA', label: 'Canada (priority allergens)' },
  { id: 'ANZ', label: 'Australia and New Zealand (PEAL)' },
];
const ALLERGENS = ['milk', 'egg', 'fish', 'crustacean', 'mollusc', 'tree_nut', 'peanut', 'wheat', 'gluten', 'soy', 'sesame', 'celery', 'mustard', 'lupin', 'sulphite'];

/** Choose a person by name. The account id is what is saved; nobody has to type one. */
function PersonInput({ id, label, value, names, onChange }: { id: string; label: string; value: string; names: Record<string, string>; onChange: (v: string, name?: string) => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<PersonMatch[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const name = value ? names[value] ?? 'Someone not found on this site' : '';
  const search = async () => {
    setBusy(true);
    setErr('');
    try {
      setFound(await api.findPeople(q));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="mc-box mc-stack" style={{ margin: 0 }}>
      <legend className="mc-label">{label}</legend>
      <p className="mc-p" id={`${id}-who`}>
        {value ? <span className="mc-strong">{name}</span> : <span className="mc-muted">Not set: the default backup is asked</span>}
      </p>
      <div className="mc-row">
        <label className="mc-sr-only" htmlFor={id}>
          Search by name: {label}
        </label>
        <input
          id={id}
          className="mc-input"
          style={{ maxWidth: 220 }}
          value={q}
          placeholder="Search by name"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (q.trim().length >= 2) void search();
            }
          }}
        />
        <button type="button" className="mc-btn mc-btn--small" disabled={busy || q.trim().length < 2} onClick={() => void search()}>
          Find
        </button>
        {value ? (
          <button type="button" className="mc-btn mc-btn--small mc-btn--subtle" onClick={() => onChange('')}>
            Clear
          </button>
        ) : null}
      </div>
      {err ? <span className="mc-small mc-warning-text" role="alert">{err}</span> : null}
      {found ? (
        found.length ? (
          <ul className="mc-people" aria-label={`People matching ${q}`}>
            {found.map((p) => (
              <li key={p.accountId}>
                <button
                  type="button"
                  className="mc-btn mc-btn--small"
                  onClick={() => {
                    onChange(p.accountId, p.displayName);
                    setFound(null);
                    setQ('');
                  }}
                >
                  Choose {p.displayName}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <span className="mc-small mc-muted" role="status">
            Nobody on this site matches &ldquo;{q}&rdquo;.
          </span>
        )
      ) : null}
    </fieldset>
  );
}

/** The film data: a busier demo for screenshots and video. Shown once the demo is ready. */
function FilmBlock() {
  const film = useResource(() => api.getFilmState());
  const [others, setOthers] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const f: FilmState | undefined = film.data;
  useEffect(() => {
    if (f?.status !== 'building') return;
    const t = window.setInterval(() => void film.reload(), 3000);
    return () => window.clearInterval(t);
  }, [f?.status, film.reload]);
  return (
    <div className="mc-box mc-stack" data-testid="film-block">
      <h3 className="mc-strong" style={{ margin: 0 }}>
        Film data for screenshots
      </h3>
      <p className="mc-subtle" style={{ margin: 0 }}>
        Adds 28 more products and 12 print jobs, then sends five supplier notes through the normal pipeline. Nine jobs go on hold, dated from 2
        minutes to 3 days ago, so the hold page looks like a working week. These holds send no May Contain notifications. Remove demo deletes all of
        it.
      </p>
      <label className="mc-check" htmlFor="mc-film-others">
        <input id="mc-film-others" type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} disabled={f?.status === 'building'} />
        <span className="mc-stack" style={{ gap: 2 }}>
          <span>Use up to three other people on this site as label owners</span>
          <span className="mc-subtle">Jira itself may email them when a print job is assigned to them.</span>
        </span>
      </label>
      {f?.status === 'building' ? (
        <p role="status" className="mc-row" style={{ margin: 0 }}>
          <Spinner /> {f.detail}
        </p>
      ) : f?.status === 'ready' ? (
        <p role="status" className="mc-row" style={{ margin: 0 }}>
          <CheckCircle /> Film data added: {f.products} products, {f.detail}.
        </p>
      ) : f?.status === 'error' ? (
        <Banner tone="danger">{f.error}</Banner>
      ) : null}
      {err ? <Banner tone="danger">{errorText(err)}</Banner> : null}
      <div>
        <button
          type="button"
          className="mc-btn"
          disabled={f?.status === 'building' || f?.status === 'ready'}
          onClick={async () => {
            setErr(null);
            try {
              film.setData(await api.buildFilm(others));
            } catch (e) {
              setErr(e);
            }
          }}
        >
          Add film data
        </button>
      </div>
    </div>
  );
}

function SettingsForm({ initial }: { initial: Settings }) {
  const [s, setS] = useState<Settings>(initial);
  const [domains, setDomains] = useState(initial.trustedSupplierDomains.join('\n'));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [names, setNames] = useState<Record<string, string>>(initial.names ?? {});
  const lines = [...new Set([...(initial.lines ?? []), ...Object.keys(s.backupOwners)])];
  const pick = (v: string, name?: string) => {
    if (v && name) setNames((n) => ({ ...n, [v]: name }));
  };

  return (
    <form
      className="mc-stack mc-stack--xl"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setMsg(null);
        try {
          const saved = await api.saveSettings({
            ...s,
            trustedSupplierDomains: domains
              .split(/[\s,]+/)
              .map((d) => d.trim().toLowerCase())
              .filter(Boolean),
          });
          setS({ ...saved, lines: initial.lines });
          setMsg({ tone: 'success', text: 'Settings saved.' });
        } catch (e2) {
          setMsg({ tone: 'danger', text: errorText(e2) });
        } finally {
          setSaving(false);
        }
      }}
    >
      <section className="mc-stack mc-stack--lg" aria-labelledby="mc-rules-h">
        <h2 id="mc-rules-h" className="mc-h3">
          Rules
        </h2>
        <div className="mc-field" style={{ maxWidth: 420 }}>
          <label className="mc-label" htmlFor="mc-market">
            Market
          </label>
          <select id="mc-market" className="mc-select" value={s.market} onChange={(e) => setS({ ...s, market: e.target.value as Market })}>
            {MARKETS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <span className="mc-help">Decides which allergens count and how a fix is proposed (a Contains line in the US, emphasis in the list in the EU and UK).</span>
        </div>
        <div className="mc-box mc-stack">
          <label className="mc-check" htmlFor="mc-oils">
            <input id="mc-oils" type="checkbox" checked={s.declareRefinedOils} onChange={(e) => setS({ ...s, declareRefinedOils: e.target.checked })} />
            <span className="mc-stack" style={{ gap: 2 }}>
              <span className="mc-strong">Declare refined oils</span>
              <span className="mc-subtle">
                US law exempts highly refined soybean and peanut oil, but many makers declare them anyway. On: refined oils raise a hold, so fewer real
                declarations are missed, but more jobs are held for oils the law does not require on the label. Off: they are recorded as a note only.
                The Results page shows both sides of this trade-off on real labels.
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className="mc-stack mc-stack--lg" aria-labelledby="mc-owners-h">
        <h2 id="mc-owners-h" className="mc-h3">
          Owners and escalation
        </h2>
        <div className="mc-field" style={{ maxWidth: 240 }}>
          <label className="mc-label" htmlFor="mc-esc">
            Escalate an unanswered question after (minutes)
          </label>
          <input
            id="mc-esc"
            className="mc-input"
            type="number"
            min={5}
            step={5}
            value={s.escalationMinutes}
            onChange={(e) => setS({ ...s, escalationMinutes: Number(e.target.value) })}
            aria-describedby="mc-esc-help"
          />
          <span id="mc-esc-help" className="mc-help">
            {s.escalationMinutes >= 60 ? `${Math.round((s.escalationMinutes / 60) * 10) / 10} hours. ` : ''}After this, the backup is asked as well.
          </span>
        </div>
        <div className="mc-form-grid">
          <PersonInput
            id="mc-backup-default"
            label="Default backup"
            value={s.defaultBackup}
            names={names}
            onChange={(v, n) => {
              pick(v, n);
              setS({ ...s, defaultBackup: v });
            }}
          />
          {lines.map((line) => (
            <PersonInput
              key={line}
              id={`mc-backup-${line.replace(/[^A-Za-z0-9_-]/g, '-')}`}
              label={`Backup owner: ${line}`}
              value={s.backupOwners[line] ?? ''}
              names={names}
              onChange={(v, n) => {
                pick(v, n);
                setS({ ...s, backupOwners: { ...s.backupOwners, [line]: v } });
              }}
            />
          ))}
        </div>
        {!lines.length ? <p className="mc-p mc-small mc-muted">A backup owner for each product line can be chosen here once products are imported.</p> : null}
        <p className="mc-p mc-small mc-muted">
          Who is asked: the label version&apos;s owner, then its last approver, then a recent contributor found through Teamwork Graph, then the line&apos;s backup,
          then the default backup. Choose a default backup so every question has someone to ask. Save settings to keep your choices.
        </p>
      </section>

      <section className="mc-stack" aria-labelledby="mc-domains-h">
        <h2 id="mc-domains-h" className="mc-h3">
          Trusted supplier domains
        </h2>
        <div className="mc-field" style={{ maxWidth: 480 }}>
          <label className="mc-label" htmlFor="mc-domains">
            One domain per line
          </label>
          <textarea id="mc-domains" className="mc-textarea mc-input--mono" rows={5} value={domains} onChange={(e) => setDomains(e.target.value)} />
          <span className="mc-help">Notes from other senders are still read, but are marked “sender not verified” on the request.</span>
        </div>
      </section>

      {msg ? (
        <Banner tone={msg.tone} role={msg.tone === 'danger' ? 'alert' : 'status'}>
          {msg.text}
        </Banner>
      ) : null}
      <span>
        <button type="submit" className="mc-btn mc-btn--primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </span>
    </form>
  );
}

function Synonyms() {
  const r = useResource(() => api.listSynonyms());
  const [allergen, setAllergen] = useState('tree_nut');
  const [term, setTerm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="mc-stack mc-stack--lg" aria-labelledby="mc-syn-h">
      <div className="mc-stack">
        <h2 id="mc-syn-h" className="mc-h3">
          Custom synonyms
        </h2>
        <p className="mc-p mc-subtle">Your own names for an allergen, on top of the rule table. Every hit they cause is tagged “custom”, and every change is audited.</p>
      </div>
      {r.error ? <ErrorState error={r.error} onRetry={r.reload} /> : null}
      {r.data ? (
        r.data.length ? (
          <div className="mc-table-wrap">
            <table className="mc-table">
              <thead>
                <tr>
                  <th scope="col">Term</th>
                  <th scope="col">Allergen</th>
                  <th scope="col">Added by</th>
                  <th scope="col">
                    <span className="mc-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.data.map((x) => (
                  <tr key={x.id}>
                    <td className="mc-mono">{x.term}</td>
                    <td>{allergenName(x.allergen)}</td>
                    <td>
                      {x.addedBy} <span className="mc-muted mc-small">· {formatWhen(x.addedAt)}</span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="mc-btn mc-btn--subtle mc-btn--small"
                        aria-label={`Remove ${x.term}`}
                        onClick={async () => {
                          await api.removeSynonym(x.id);
                          void r.reload();
                        }}
                      >
                        <Trash size={14} /> Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mc-p mc-muted">No custom synonyms.</p>
        )
      ) : null}
      <form
        className="mc-row mc-row--top"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          try {
            await api.addSynonym(allergen, term);
            setTerm('');
            void r.reload();
          } catch (e2) {
            setErr(errorText(e2));
          }
        }}
      >
        <div className="mc-field" style={{ minWidth: 200 }}>
          <label className="mc-label" htmlFor="mc-syn-term">
            Term
          </label>
          <input id="mc-syn-term" className="mc-input" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. gianduja" />
        </div>
        <div className="mc-field" style={{ minWidth: 180 }}>
          <label className="mc-label" htmlFor="mc-syn-allergen">
            Means
          </label>
          <select id="mc-syn-allergen" className="mc-select" value={allergen} onChange={(e) => setAllergen(e.target.value)}>
            {ALLERGENS.map((a) => (
              <option key={a} value={a}>
                {allergenName(a)}
              </option>
            ))}
          </select>
        </div>
        <div className="mc-field">
          <span className="mc-label" aria-hidden="true">
            &nbsp;
          </span>
          <button type="submit" className="mc-btn" disabled={!term.trim()}>
            Add synonym
          </button>
        </div>
      </form>
      {err ? <span className="mc-error-text" role="alert">{err}</span> : null}
    </section>
  );
}

function SelfTests() {
  const [res, setRes] = useState<SelfTest | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="mc-stack mc-stack--lg" aria-labelledby="mc-self-h">
      <div className="mc-row mc-row--between">
        <h2 id="mc-self-h" className="mc-h3">
          Self-test
        </h2>
        <button
          type="button"
          className="mc-btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              setRes(await api.runSelfTests());
            } catch (e) {
              setErr(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Checking…' : res ? 'Run again' : 'Run self-test'}
        </button>
      </div>
      {err ? <Banner tone="danger" role="alert">{err}</Banner> : null}
      <div aria-live="polite">
        {res ? (
          <ul className="mc-checks" data-testid="self-tests">
            {res.checks.map((c) => (
              <li key={c.id}>
                <span className={`mc-check-${c.state}`}>
                  {c.state === 'ok' ? <CheckCircle size={18} /> : c.state === 'warn' ? <Warning size={18} /> : <ErrorIcon size={18} />}
                </span>
                <span className="mc-strong">
                  {c.label}
                  <span className="mc-sr-only">: {c.state === 'ok' ? 'OK' : c.state === 'warn' ? 'warning' : 'failed'}</span>
                </span>
                <span className="mc-subtle">{c.detail}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mc-p mc-muted">Checks Forge SQL, Assets, Teamwork Graph, the Send to print validator and the model.</p>
        )}
        <details className="mc-stack" id="mc-validator-guide" data-testid="validator-guide">
          <summary className="mc-p">Add the Send to print validator by hand</summary>
          <p className="mc-p mc-small mc-muted">
            The demo adds it for you. On your own print workflow, or if the check above says it is missing, a Jira admin can add it:
          </p>
          <ol className="mc-stack mc-small" style={{ margin: 0, paddingLeft: 18 }}>
            <li>Open the print job project&apos;s workflow (Project settings → Workflows → Edit).</li>
            <li>Select the transition into your &quot;Send to print&quot; status, then Rules → Add rule → Validate details.</li>
            <li>Choose &quot;May Contain - no open allergen question&quot;, save, and publish the workflow.</li>
          </ol>
        </details>
      </div>
    </section>
  );
}

export function SettingsPage() {
  const settings = useResource(() => api.getSettings());
  const start = useResource(() => api.getStart());
  return (
    <div className="mc-settings" data-testid="settings-page">
      <div className="mc-stack">
        <h1 className="mc-h1">May Contain settings</h1>
        <p className="mc-p mc-subtle">Rules, owners and setup. Changes apply to the next supplier change; open questions keep the rules they were asked under.</p>
      </div>
      {settings.error && !settings.data ? <ErrorState error={settings.error} onRetry={settings.reload} /> : null}
      {settings.data ? <SettingsForm initial={settings.data} /> : <Spinner />}
      <hr className="mc-divider" style={{ margin: 0 }} />
      <Synonyms />
      <hr className="mc-divider" style={{ margin: 0 }} />
      <SelfTests />
      <hr className="mc-divider" style={{ margin: 0 }} />
      <section className="mc-stack mc-stack--lg" aria-labelledby="mc-demo-h">
        <h2 id="mc-demo-h" className="mc-h3">
          {start.data?.mode === 'own' ? 'Setup' : 'Hartwell Bakehouse demo'}
        </h2>
        {start.data?.mode === 'own' ? (
          <p className="mc-p mc-subtle">
            This site is set up for your own data
            {start.data.projects ? ` in the Supplier changes (${start.data.projects.sup}) and Label print (${start.data.projects.lp}) projects` : ''}. To start over,
            uninstall May Contain and delete those projects in Jira.
          </p>
        ) : start.data?.mode === 'none' ? (
          <p className="mc-p mc-subtle">Nothing is set up yet. Open May Contain from the Apps menu and choose your own data or the demo on its Start page.</p>
        ) : start.data ? (
          <DemoBlock
            data={start.data}
            compact
            onSettled={() => void start.reload()}
            onChange={(d) => start.setData((prev: StartData | undefined) => (prev ? { ...prev, demo: d } : prev))}
          />
        ) : start.error ? (
          <ErrorState error={start.error} onRetry={start.reload} />
        ) : (
          <Spinner />
        )}
        {start.data?.mode === 'demo' && start.data.demo.status === 'ready' ? <FilmBlock /> : null}
      </section>
    </div>
  );
}
