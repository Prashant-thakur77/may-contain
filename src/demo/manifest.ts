// Every id the demo builder creates is recorded here, so "Remove demo" can delete exactly that.
import { kvs } from '@forge/kvs';
import type { DemoState, FilmState } from '../shared/types';

export interface DemoManifest {
  version: 1;
  /** demo: the Hartwell Bakehouse demo (the default for older manifests); own: the projects only, for the site's own data. */
  mode?: 'demo' | 'own';
  suffix: string; // appended to scheme/workflow names when an old copy exists
  ownerAccountId?: string;
  /** The project keys this build uses (see KEY_PAIRS). */
  keys?: { sup: string; lp: string };
  sup?: { projectId: string; serviceDeskId: string; created: boolean; requestTypeId?: string; issueTypeId?: string; requestTypeCreated?: boolean; requestTypeFallback?: string };
  lp?: { projectId: string; created: boolean; printJobTypeId: string; labelUpdateTypeId: string };
  workflows?: { print: string; update: string };
  /**
   * What this build has begun to create. Jira can make something and still answer with a gateway error, so a
   * thing found later under one of these names is this build's own, and "Remove demo" deletes it.
   */
  started?: string[];
  workflowIds: string[];
  statusesCreated: string[];
  issueTypesCreated: string[];
  issueTypeSchemeId?: string;
  workflowSchemeId?: string;
  assets?: { workspaceId: string; schemaId: string; created: boolean; typeIds: Record<string, string>; objectIds: string[] };
  masterData: 'assets' | 'sql';
  issues: string[]; // print jobs and other issues we created
  requests: string[]; // supplier-change requests we created
  sqlSeeded: boolean;
  screenFields?: { screenId: string; tabId: string; fieldId: string }[];
  /** Schemes and workflows Jira generated for the app's projects, noted before the projects are deleted. */
  generated?: { kind: 'workflowscheme' | 'issuetypescheme' | 'issuetypescreenscheme' | 'workflow' | 'screenscheme' | 'screens'; id: string; name: string }[];
}

const KEY = 'demo:manifest';
const STATE_KEY = 'demo:state';

export function emptyManifest(): DemoManifest {
  return { version: 1, suffix: '', workflowIds: [], statusesCreated: [], issueTypesCreated: [], masterData: 'sql', issues: [], requests: [], sqlSeeded: false };
}

export async function loadManifest(): Promise<DemoManifest | null> {
  return ((await kvs.get(KEY)) as DemoManifest | undefined) ?? null;
}

export async function saveManifest(m: DemoManifest): Promise<void> {
  await kvs.set(KEY, m);
}

/** Note a creation before it is asked for. */
export async function starting(m: DemoManifest, what: string): Promise<void> {
  if (m.started?.includes(what)) return;
  m.started = [...(m.started ?? []), what];
  await saveManifest(m);
}

export async function clearManifest(): Promise<void> {
  await kvs.delete(KEY);
}

export async function loadDemoState(): Promise<DemoState> {
  return ((await kvs.get(STATE_KEY)) as DemoState | undefined) ?? { status: 'none', steps: [], links: [] };
}

export async function saveDemoState(s: DemoState): Promise<void> {
  await kvs.set(STATE_KEY, s);
}

const FILM_KEY = 'demo:film';

export async function loadFilmState(): Promise<FilmState> {
  return ((await kvs.get(FILM_KEY)) as FilmState | undefined) ?? { status: 'none', detail: '' };
}

export async function saveFilmState(s: FilmState): Promise<void> {
  await kvs.set(FILM_KEY, s);
}

export async function clearFilmState(): Promise<void> {
  await kvs.delete(FILM_KEY);
}
