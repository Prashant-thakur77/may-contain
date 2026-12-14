import { useEffect, useState } from 'react';
import type { AppContext } from './env';
import { createAppHistory, type AppHistory } from './lib/history';
import { AppShell } from './surfaces/AppShell';
import { StartView } from './surfaces/StartView';
import { AnswerPanel } from './surfaces/AnswerPanel';
import { ChangePanel } from './surfaces/ChangePanel';
import { Glance } from './surfaces/Glance';
import { SettingsPage } from './surfaces/SettingsPage';
import { Banner, Spinner } from './components/ui';
import { LogoMark } from './components/Logo';

function GlobalPage() {
  const [history, setHistory] = useState<AppHistory | null>(null);
  useEffect(() => {
    void createAppHistory().then(setHistory);
  }, []);
  return history ? <AppShell history={history} /> : <Spinner />;
}

function NeedsIssue() {
  return <Banner tone="info">Open this from a work item.</Banner>;
}

/** In mock mode, panels are shown inside a frame the size of a Jira issue panel. */
function MockFrame({ ctx, children }: { ctx: AppContext; children: React.ReactNode }) {
  if (!ctx.mock) return <>{children}</>;
  const label: Record<string, string> = {
    'mc-answer': 'Issue panel on a Label print job',
    'mc-change': 'Issue panel on a Supplier change request',
    'mc-glance': 'Issue context',
  };
  return (
    <div className={`mc-mock-frame${ctx.surface === 'mc-glance' ? ' mc-mock-frame--glance' : ''}`}>
      <p className="mc-mock-frame__label">
        <LogoMark size={16} /> Preview · {label[ctx.surface]} · {ctx.issueKey}
      </p>
      {children}
    </div>
  );
}

export function App({ ctx }: { ctx: AppContext }) {
  switch (ctx.surface) {
    case 'mc-answer':
      return <MockFrame ctx={ctx}>{ctx.issueKey ? <AnswerPanel issueKey={ctx.issueKey} /> : <NeedsIssue />}</MockFrame>;
    case 'mc-change':
      return <MockFrame ctx={ctx}>{ctx.issueKey ? <ChangePanel issueKey={ctx.issueKey} /> : <NeedsIssue />}</MockFrame>;
    case 'mc-glance':
      return <MockFrame ctx={ctx}>{ctx.issueKey ? <Glance issueKey={ctx.issueKey} /> : <NeedsIssue />}</MockFrame>;
    case 'mc-setup':
      return (
        <main className="mc-main" id="mc-main">
          <SettingsPage />
        </main>
      );
    case 'mc-start':
      return (
        <main className="mc-main" id="mc-main">
          <StartView />
        </main>
      );
    default:
      return <GlobalPage />;
  }
}
