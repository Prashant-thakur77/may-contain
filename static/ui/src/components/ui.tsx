import { useCallback, useEffect, useRef, useState, type ReactNode, type MouseEvent } from 'react';
import { ApiError } from '../api';
import { isForge } from '../env';
import { openUrl } from '../lib/nav';
import { allergenName } from '../lib/format';
import { AllergenIcon, CheckCircle, ErrorIcon, Info, Warning } from './icons';

export type Tone = 'neutral' | 'danger' | 'warning' | 'success' | 'info' | 'discovery';

export function Lozenge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`mc-loz mc-loz--${tone}`}>{children}</span>;
}

export function Banner({ tone = 'info', title, children, role }: { tone?: Exclude<Tone, 'neutral' | 'discovery'>; title?: ReactNode; children?: ReactNode; role?: string }) {
  const Icon = tone === 'danger' ? ErrorIcon : tone === 'warning' ? Warning : tone === 'success' ? CheckCircle : Info;
  return (
    <div className={`mc-banner mc-banner--${tone}`} role={role}>
      <Icon size={20} />
      <div className="mc-grow">
        {title ? <p className="mc-banner__title">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
    </div>
  );
}

export function AllergenChip({ allergen, label }: { allergen: string; label?: string }) {
  const text = label ?? allergenName(allergen);
  return (
    <span className={`mc-chip${allergen === '?' ? ' mc-chip--unknown' : ''}`}>
      <AllergenIcon allergen={allergen} size={16} />
      {text}
    </span>
  );
}

export function Stamp({ tone = 'danger', small, children = 'On hold' }: { tone?: 'danger' | 'warning' | 'success' | 'muted'; small?: boolean; children?: ReactNode }) {
  return (
    <span className={`mc-stamp${tone === 'danger' ? '' : ` mc-stamp--${tone}`}${small ? ' mc-stamp--sm' : ''}`} aria-hidden="true">
      {children}
    </span>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="mc-row mc-subtle">
      <span className="mc-spinner" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

/** A link to Jira or another app page. Inside Forge it goes through the bridge router. */
export function JiraLink({ href, children, newTab, className = 'mc-link' }: { href: string; children: ReactNode; newTab?: boolean; className?: string }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!isForge()) return;
    e.preventDefault();
    void openUrl(href, newTab);
  };
  const external = /^https?:/.test(href) && !isForge();
  return (
    <a className={className} href={href} onClick={onClick} target={newTab || external ? '_blank' : undefined} rel={newTab || external ? 'noreferrer' : undefined}>
      {children}
    </a>
  );
}

export function errorText(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return String(e);
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const forbidden = error instanceof ApiError && error.code === 'forbidden';
  return (
    <Banner tone="danger" title={forbidden ? 'You do not have access to this' : 'Something went wrong'} role="alert">
      <div className="mc-stack">
        <span>{errorText(error)}</span>
        {onRetry && !forbidden ? (
          <span>
            <button type="button" className="mc-btn mc-btn--small" onClick={onRetry}>
              Try again
            </button>
          </span>
        ) : null}
      </div>
    </Banner>
  );
}

/** Load data once and on demand. `reload` keeps the old data visible while it refetches. */
export function useResource<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(undefined);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const reload = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    try {
      const d = await loadRef.current();
      if (my === seq.current) {
        setData(d);
        setError(undefined);
      }
    } catch (e) {
      if (my === seq.current) setError(e);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, loading, reload, setData };
}

export function Section({ title, children, actions, id, level = 2 }: { title: ReactNode; children: ReactNode; actions?: ReactNode; id?: string; level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <section className="mc-stack" aria-labelledby={id}>
      <div className="mc-section-title">
        <H id={id} className={level === 2 ? 'mc-h3' : 'mc-h4'}>
          {title}
        </H>
        {actions}
      </div>
      {children}
    </section>
  );
}
