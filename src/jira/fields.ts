// The app's two read-only Jira fields, "Allergen hold" and "Label version" (jira:customField modules).
// Their keys include the environment name, so they are found by module key. A missing field never
// blocks a hold: the issue property and the workflow validator are what enforce it.
import { jira, jiraStatus } from './client';
import { perSite } from '../env';

const MODULES = { hold: 'mc-field-hold', labelVersion: 'mc-field-label-version' } as const;
type Which = keyof typeof MODULES;
const cache = perSite<Partial<Record<Which, string>>>();

export async function appFieldIds(): Promise<Partial<Record<Which, string>>> {
  const hit = cache.get();
  if (hit?.hold && hit.labelVersion) return hit;
  const fields: any[] = await jira('GET', '/rest/api/3/field');
  const out: Partial<Record<Which, string>> = {};
  for (const [k, mod] of Object.entries(MODULES) as [Which, string][]) {
    const f = fields.find((x) => String(x.schema?.custom ?? '').endsWith(`/static/${mod}`) || String(x.key ?? '').endsWith(`__${mod}`));
    if (f) out[k] = f.id;
  }
  cache.set(out);
  return out;
}

/** Set (or clear, with null) one app field on one issue. Returns false if the field is not there. */
export async function setAppField(which: Which, issueId: string, value: string | null): Promise<boolean> {
  try {
    const id = (await appFieldIds())[which];
    if (!id) return false;
    const r = await jiraStatus('PUT', `/rest/api/3/app/field/${id}/value`, { updates: [{ issueIds: [Number(issueId)], value }] });
    return r.status < 300;
  } catch (e) {
    console.warn('app field update failed', which, String(e).slice(0, 200));
    return false;
  }
}

/** Put both fields on every screen the project uses, so they show on the print job. */
export async function addFieldsToProjectScreens(projectId: string): Promise<{ screenId: string; tabId: string; fieldId: string }[]> {
  const ids = await appFieldIds();
  const added: { screenId: string; tabId: string; fieldId: string }[] = [];
  const itss = await jira('GET', `/rest/api/3/issuetypescreenscheme/project?projectId=${projectId}`);
  const schemeId = itss.values?.[0]?.issueTypeScreenScheme?.id;
  if (!schemeId) return added;
  const maps = await jira('GET', `/rest/api/3/issuetypescreenscheme/mapping?issueTypeScreenSchemeId=${schemeId}`);
  const screenSchemeIds = [...new Set((maps.values ?? []).map((v: any) => v.screenSchemeId))];
  const screenIds = new Set<string>();
  for (const ssId of screenSchemeIds) {
    const ss = await jira('GET', `/rest/api/3/screenscheme?id=${ssId}`);
    for (const s of ss.values ?? []) for (const v of Object.values(s.screens ?? {})) screenIds.add(String(v));
  }
  for (const screenId of screenIds) {
    const tabs = await jira('GET', `/rest/api/3/screens/${screenId}/tabs`);
    const tabId = String(tabs?.[0]?.id ?? '');
    if (!tabId) continue;
    const present = new Set(((await jira('GET', `/rest/api/3/screens/${screenId}/tabs/${tabId}/fields`)) ?? []).map((f: any) => f.id));
    for (const fieldId of Object.values(ids)) {
      if (!fieldId || present.has(fieldId)) continue;
      const r = await jiraStatus('POST', `/rest/api/3/screens/${screenId}/tabs/${tabId}/fields`, { fieldId });
      if (r.status < 300) added.push({ screenId, tabId, fieldId });
    }
  }
  return added;
}

export async function removeFieldsFromScreens(added: { screenId: string; tabId: string; fieldId: string }[]): Promise<void> {
  for (const a of added) await jiraStatus('DELETE', `/rest/api/3/screens/${a.screenId}/tabs/${a.tabId}/fields/${a.fieldId}`).catch(() => undefined);
}
