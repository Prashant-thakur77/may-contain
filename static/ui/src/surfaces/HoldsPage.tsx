// Labels on hold: every held print job, live.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { HoldList, HoldRow } from '@shared/types';
import * as api from '../api';
import { subscribeHolds } from '../realtime';
import { allergenName, formatAge, formatWhen } from '../lib/format';
import { EvidenceCard } from '../components/EvidenceCard';
import { AllergenChip, Banner, ErrorState, JiraLink, Lozenge, Spinner, useResource } from '../components/ui';
import { CheckCircle, Warning } from '../components/icons';

export interface Filters {
  line: string;
  supplier: string;
  allergen: string;
}

export function FilterBar({ filters, value, onChange }: { filters: HoldList['filters']; value: Filters; onChange: (f: Filters) => void }) {
  const any = value.line || value.supplier || value.allergen;
  const sel = (id: keyof Filters, label: string, options: string[], fmt: (s: string) => string = (s) => s) => (
    <div className="mc-field">
      <label className="mc-label" htmlFor={`mc-f-${id}`}>
        {label}
      </label>
      <select id={`mc-f-${id}`} className="mc-select" value={value[id]} onChange={(e) => onChange({ ...value, [id]: e.target.value })}>
        <option value="">All</option>
        {[...new Set([...options, ...(value[id] ? [value[id]] : [])])].map((o) => (
          <option key={o} value={o}>
            {fmt(o)}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <div className="mc-filters" role="search" aria-label="Filter holds">
      {sel('line', 'Line', filters.lines)}
      {sel('supplier', 'Supplier', filters.suppliers)}
      {sel('allergen', 'Allergen', filters.allergens, allergenName)}
      {any ? (
        <button type="button" className="mc-btn mc-btn--subtle" onClick={() => onChange({ line: '', supplier: '', allergen: '' })}>
          Clear filters
        </button>
      ) : null}
    </div>
  );
}

/** No rule found an owner: say so, and link to Settings where a backup owner is set. */
export function NoOwnerNote({ settingsUrl }: { settingsUrl?: string }) {
  return (
    <span data-testid="no-owner">
      No owner found: set a backup in{' '}
      {settingsUrl ? (
        <JiraLink href={settingsUrl} newTab>
          Settings
        </JiraLink>
      ) : (
        'Settings'
      )}
      . A Jira admin can answer meanwhile.
    </span>
  );
}

function OwnerText({ h }: { h: HoldRow }) {
  if (h.escalated && h.backup) {
    return (
      <>
        {h.owner.displayName} <span className="mc-muted">and backup</span> {h.backup.displayName}{' '}
        <Lozenge tone="warning">Escalated</Lozenge>
      </>
    );
  }
  if (h.noOwner && !h.owner.accountId) return <Lozenge tone="warning">No owner</Lozenge>;
  return <>{h.owner.displayName}</>;
}

export function HoldCard({ h, isNew, settingsUrl }: { h: HoldRow; isNew?: boolean; settingsUrl?: string }) {
  const unknown = h.kind === 'unknown';
  return (
    <li className={`mc-hold${isNew ? ' mc-hold--new' : ''}`} data-kind={h.kind} data-state={h.state} data-testid="hold-row">
      <div className="mc-stack">
        <div className="mc-row">
          <AllergenChip allergen={h.allergen} label={unknown ? 'Unknown: ask the supplier' : h.allergenLabel} />
          {h.state === 'awaiting_label' ? <Lozenge>Label update open</Lozenge> : null}
        </div>
        <h2 className="mc-hold__title">
          <JiraLink href={h.issueUrl} className="mc-link">
            {h.product}
          </JiraLink>{' '}
          <span className="mc-muted mc-small">{h.issueKey}</span>
        </h2>
        <dl className="mc-hold__meta">
          <div>
            <dt>Held for</dt>
            <dd>{formatAge(h.ageMinutes)}</dd>
          </div>
          <div>
            <dt>Ask</dt>
            <dd>
              <OwnerText h={h} />
            </dd>
          </div>
          <div>
            <dt>Line</dt>
            <dd>{h.line}</dd>
          </div>
          <div>
            <dt>Supplier</dt>
            <dd>{h.supplier}</dd>
          </div>
        </dl>
        {h.noOwner ? (
          <Banner tone="warning">
            <NoOwnerNote settingsUrl={settingsUrl} />
            {h.owner.accountId ? ` Sent meanwhile to ${h.owner.displayName}, who set up May Contain.` : ''}
          </Banner>
        ) : (
          <p className="mc-p mc-small mc-subtle">{h.ownerReason}</p>
        )}
        <div className="mc-row">
          <JiraLink href={h.issueUrl} className="mc-btn mc-btn--small">
            Answer on {h.issueKey}
          </JiraLink>
          <JiraLink href={h.requestUrl} className="mc-btn mc-btn--small mc-btn--subtle">
            Supplier request {h.requestKey}
          </JiraLink>
        </div>
      </div>
      <EvidenceCard evidence={h.evidence} compact stamp={h.state === 'awaiting_label' ? 'awaiting' : unknown ? 'unknown' : 'held'} headingLevel={3} />
    </li>
  );
}

export function PassList({ passes }: { passes: HoldList['passes'] }) {
  return (
    <ul className="mc-passes">
      {passes.map((p) => (
        <li key={p.changeId} className="mc-pass">
          <CheckCircle size={18} />
          <span className="mc-grow">
            <span className="mc-strong">{p.reason}</span>
            <span className="mc-small mc-muted">
              {' '}
              · <JiraLink href={p.requestUrl}>{p.requestKey}</JiraLink> · {formatWhen(p.at)}
            </span>
          </span>
          <Lozenge tone="success">Passed</Lozenge>
        </li>
      ))}
    </ul>
  );
}

/** Supplier changes nobody can rely on yet: not fully read, or stopped by an error. */
export function WaitingList({ waiting }: { waiting: HoldList['waiting'] }) {
  return (
    <section className="mc-stack" aria-labelledby="mc-waiting-h" data-testid="waiting">
      <h2 id="mc-waiting-h" className="mc-h3">
        Supplier changes to finish ({waiting.length})
      </h2>
      <p className="mc-p mc-subtle">May Contain could not check these completely. They are not passes.</p>
      <ul className="mc-passes">
        {waiting.map((w) => (
          <li key={w.changeId} className="mc-pass">
            <Warning size={18} />
            <span className="mc-grow">
              <JiraLink href={w.requestUrl} className="mc-link">
                {w.requestKey}
              </JiraLink>{' '}
              {w.reason} <span className="mc-small mc-muted">· {formatWhen(w.at)}</span>
            </span>
            <Lozenge tone={w.status === 'error' ? 'danger' : 'warning'}>{w.status === 'error' ? 'Error' : 'Needs input'}</Lozenge>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HoldsPage({ nav }: { nav?: (path: string) => void } = {}) {
  const [filters, setFilters] = useState<Filters>({ line: '', supplier: '', allergen: '' });
  const r = useResource(() => api.listHolds({ ...filters }), [filters.line, filters.supplier, filters.allergen]);
  const known = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [announce, setAnnounce] = useState('');
  const [showPasses, setShowPasses] = useState(false);

  useEffect(() => subscribeHolds(() => void r.reload()), [r.reload]);

  // Spot holds that arrived after the first load: they slide in with the stamp and are announced.
  useEffect(() => {
    if (!r.data) return;
    const ids = r.data.holds.map((h) => h.id);
    if (known.current === null) {
      known.current = new Set(ids);
      return;
    }
    const added = r.data.holds.filter((h) => !known.current!.has(h.id));
    ids.forEach((id) => known.current!.add(id));
    if (added.length) {
      setFresh((f) => new Set([...f, ...added.map((h) => h.id)]));
      setAnnounce(added.map((h) => `${h.product} on hold: ${h.kind === 'unknown' ? 'unknown ingredient' : allergenName(h.allergen).toLowerCase()}`).join('. '));
    }
  }, [r.data]);

  const oldest = useMemo(() => (r.data?.holds.length ? Math.max(...r.data.holds.map((h) => h.ageMinutes)) : 0), [r.data]);
  const data = r.data;
  const filtered = filters.line || filters.supplier || filters.allergen;

  return (
    <div className="mc-stack mc-stack--lg">
      <div className="mc-page-head" style={{ marginBottom: 0 }}>
        <div className="mc-stack">
          <h1 className="mc-h1">Labels on hold</h1>
          <p className="mc-p mc-subtle">Live. Every print job waiting for an answer, and who must give it.
            {nav ? (
              <>
                {' '}
                <button type="button" className="mc-link" onClick={() => nav('/drill')}>
                  Practise with a hold drill
                </button>
              </>
            ) : null}
          </p>
        </div>
        {data ? (
          <p className="mc-p mc-subtle" aria-hidden={!data.holds.length}>
            {data.holds.length ? (
              <>
                <span className="mc-strong" style={{ color: 'inherit' }}>
                  {data.holds.length} on hold
                </span>{' '}
                · oldest {formatAge(oldest)}
              </>
            ) : null}
          </p>
        ) : null}
      </div>
      <div className="mc-sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="holds-live">
        {announce}
      </div>
      {data && !data.enforced ? (
        <Banner tone="warning" title="Holds are advisory on this project">
          The Send to print validator is not on this project&apos;s workflow, so Jira will not block a held job. A Jira admin can add it in three steps (Settings → Add the Send to print validator by hand).
        </Banner>
      ) : null}
      {r.error && !data ? <ErrorState error={r.error} onRetry={r.reload} /> : null}
      {!data && !r.error ? <Spinner /> : null}
      {data ? (
        <>
          {data.waiting.length ? <WaitingList waiting={data.waiting} /> : null}
          {data.holds.length || filtered ? <FilterBar filters={data.filters} value={filters} onChange={setFilters} /> : null}
          {data.holds.length ? (
            <ul className="mc-holds" aria-label="Held print jobs">
              {data.holds.map((h) => (
                <HoldCard key={h.id} h={h} isNew={fresh.has(h.id)} settingsUrl={data.settingsUrl} />
              ))}
            </ul>
          ) : (
            <div className="mc-empty" data-testid="holds-empty">
              <span className="mc-empty__icon">
                <CheckCircle size={40} />
              </span>
              <h2 className="mc-h2">{filtered ? 'No holds match these filters' : 'No holds'}</h2>
              {data.passes.length ? (
                <p className="mc-p mc-subtle">
                  The last {data.passes.length} change{data.passes.length === 1 ? '' : 's'} passed:{' '}
                  <button type="button" className="mc-link" aria-expanded={showPasses} aria-controls="mc-passes" onClick={() => setShowPasses((x) => !x)}>
                    {showPasses ? 'hide why' : 'see why'}
                  </button>
                </p>
              ) : (
                <p className="mc-p mc-subtle">No supplier changes yet. When a supplier note adds an allergen a printed label does not declare, its print jobs are held and listed here. Send a note from Start to try it.</p>
              )}
              {showPasses ? (
                <div id="mc-passes" style={{ width: '100%', maxWidth: 640, textAlign: 'left' }}>
                  <PassList passes={data.passes} />
                </div>
              ) : null}
            </div>
          )}
          {data.holds.length && data.passes.length ? (
            <section className="mc-stack" aria-labelledby="mc-recent-passes">
              <h2 id="mc-recent-passes" className="mc-h3">
                Recent changes that passed
              </h2>
              <PassList passes={data.passes} />
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
