// Issue context glance: compact status plus the packet check link (also shown in the Jira mobile app).
import * as api from '../api';
import { ErrorState, JiraLink, Spinner, useResource } from '../components/ui';
import { ArrowRight, CheckCircle, Hold, Info } from '../components/icons';

export function Glance({ issueKey }: { issueKey: string }) {
  const r = useResource(() => api.getGlance(issueKey), [issueKey]);
  if (r.error && !r.data) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!r.data) return <Spinner />;
  const g = r.data;
  const Icon = g.status === 'held' ? Hold : g.status === 'clear' ? CheckCircle : Info;
  return (
    <div className="mc-panel mc-panel--glance">
      <div className="mc-glance" data-status={g.status} data-testid="glance">
        <p className="mc-glance__line mc-p">
          <Icon size={18} />
          <span>{g.text}</span>
        </p>
        {g.scanUrl ? (
          <JiraLink href={g.scanUrl} newTab className="mc-link mc-row" >
            Check packet <ArrowRight size={14} />
          </JiraLink>
        ) : null}
      </div>
    </div>
  );
}
