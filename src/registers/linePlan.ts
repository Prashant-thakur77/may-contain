// Line plan on the server: the site's products by line, and a record of the plan someone chose.
import * as repo from '../db/repo';
import { UserError } from '../answers';
import { linePlan, runPlan, type LinePlanView } from '../shared/linePlan';
import { loadSiteData } from './data';
import { requireCoordinator } from './labelCheck';

export async function getLinePlan(): Promise<LinePlanView> {
  return linePlan(await loadSiteData());
}

/** Record a chosen run order. The cleans are worked out again here, never taken from the browser. */
export async function saveLinePlan(accountId: string, p: { line?: unknown; order?: unknown }): Promise<{ cleans: number }> {
  await requireCoordinator(accountId, 'record a line plan');
  const line = (await getLinePlan()).lines.find((l) => l.line === String(p.line ?? ''));
  if (!line) throw new UserError('not_found', 'That line is not in May Contain.');
  const ids = Array.isArray(p.order) ? [...new Set(p.order.map(String))] : [];
  const run = ids.map((id) => line.products.find((x) => x.id === id));
  if (!run.length || run.some((x) => !x)) throw new UserError('bad_order', 'The products on this line changed. Reload the page and plan again.');
  const plan = runPlan(run.map((x) => x!));
  await repo.insertAudit('line_plan', accountId, { line: line.line, cleans: plan.cleans, steps: plan.steps.map((s) => ({ product: s.name, ...(s.clean ? { cleanFirst: s.left.map((t) => t.label) } : {}) })) });
  return { cleans: plan.cleans };
}
