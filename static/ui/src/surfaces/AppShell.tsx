// The global page (layout: blank): its own header with the logo and tabs, routed through AppHistory.
import { useEffect, useState } from 'react';
import type { AppHistory, Loc } from '../lib/history';
import * as api from '../api';
import { subscribeHolds } from '../realtime';
import { Logo } from '../components/Logo';
import { isForge, mockUrl } from '../env';
import { StartView } from './StartView';
import { HoldsPage } from './HoldsPage';
import { ResultsPage } from './ResultsPage';
import { ScanRoute } from './ScanRoute';
import { LabelCheckPage } from './LabelCheckPage';
import { ImportPage } from './ImportPage';
import { StatementsPage } from './StatementsPage';
import { AuditPage } from './AuditPage';
import { MatrixPage } from './MatrixPage';
import { DrillPage } from './DrillPage';
import { LinePlanPage } from './LinePlanPage';
import { GoodsInPage } from './GoodsInPage';

const TABS = [
  { path: '/', label: 'Start' },
  { path: '/holds', label: 'Labels on hold' },
  { path: '/goods-in', label: 'Goods in' },
  { path: '/labels', label: 'Label check' },
  { path: '/matrix', label: 'Allergen matrix' },
  { path: '/line-plan', label: 'Line plan' },
  { path: '/statements', label: 'Supplier statements' },
  { path: '/audit', label: 'Audit record' },
  { path: '/import', label: 'Import' },
  { path: '/scan', label: 'Scan a packet' },
  { path: '/results', label: 'Results' },
];

function useHoldCount() {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      api
        .listHolds({})
        .then((d) => live && setN(d.holds.length))
        .catch(() => undefined);
    void load();
    const unsub = subscribeHolds(() => void load());
    return () => {
      live = false;
      unsub();
    };
  }, []);
  return n;
}

export function AppShell({ history }: { history: AppHistory }) {
  const [loc, setLoc] = useState<Loc>(history.location);
  useEffect(() => history.listen(setLoc), [history]);
  const count = useHoldCount();
  const nav = (path: string) => {
    history.push(path);
    window.scrollTo?.(0, 0);
    window.setTimeout(() => document.getElementById('mc-main')?.focus(), 0);
  };
  const path = loc.pathname.replace(/\/+$/, '') || '/';
  const q = new URLSearchParams(loc.search);

  let page;
  if (path === '/holds') page = <HoldsPage nav={nav} />;
  else if (path === '/drill') page = <DrillPage nav={nav} />;
  else if (path === '/scan') page = <ScanRoute gtin={q.get('gtin') ?? undefined} job={q.get('job') ?? undefined} />;
  else if (path === '/results') page = <ResultsPage />;
  else if (path === '/goods-in') page = <GoodsInPage nav={nav} />;
  else if (path === '/line-plan') page = <LinePlanPage nav={nav} />;
  else if (path === '/labels') page = <LabelCheckPage nav={nav} />;
  else if (path === '/matrix') page = <MatrixPage nav={nav} />;
  else if (path === '/audit') page = <AuditPage nav={nav} />;
  else if (path === '/statements') page = <StatementsPage nav={nav} />;
  else if (path === '/import') page = <ImportPage key={q.get('kind') ?? ''} nav={nav} initialKind={q.get('kind') ?? undefined} />;
  else page = <StartView nav={nav} />;

  return (
    <div className="mc-shell">
      <a className="mc-skip mc-link" href="#mc-main">
        Skip to content
      </a>
      <header className="mc-header">
        <div className="mc-header__inner">
          <Logo tagline="Holds a label's print job when a supplier change adds an allergen" />
          <nav aria-label="May Contain">
            <ul className="mc-tabs">
              {TABS.map((t) => (
                <li key={t.path}>
                  <a
                    className="mc-tab"
                    href={isForge() ? t.path : mockUrl('mc-app', t.path === '/' ? {} : { route: t.path })}
                    aria-current={path === t.path || (path === '/drill' && t.path === '/holds') ? 'page' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      nav(t.path);
                    }}
                  >
                    {t.label}
                    {t.path === '/holds' && count ? (
                      <span className="mc-tab__count" aria-label={`${count} on hold`}>
                        {count}
                      </span>
                    ) : null}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="mc-main" className="mc-main" tabIndex={-1}>
        {page}
      </main>
    </div>
  );
}
