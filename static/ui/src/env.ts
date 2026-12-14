// Where are we running? Inside Forge the bridge object exists on window; anywhere else
// (vite dev, Playwright, unit tests) the app talks to the in-memory mock backend.

export type Surface = 'mc-app' | 'mc-setup' | 'mc-start' | 'mc-answer' | 'mc-change' | 'mc-glance';

export const SURFACES: Surface[] = ['mc-app', 'mc-setup', 'mc-start', 'mc-answer', 'mc-change', 'mc-glance'];

export function isForge(): boolean {
  return typeof window !== 'undefined' && Boolean((window as unknown as { __bridge?: unknown }).__bridge);
}

export function params(): URLSearchParams {
  return new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
}

export interface AppContext {
  surface: Surface;
  issueKey?: string;
  accountId?: string;
  mock: boolean;
}

const MOCK_DEFAULT_ISSUE: Partial<Record<Surface, string>> = {
  'mc-answer': 'LP-1',
  'mc-change': 'SC-1',
  'mc-glance': 'LP-1',
};

export async function loadContext(): Promise<AppContext> {
  if (isForge()) {
    const { view } = await import('@forge/bridge');
    const ctx = (await view.getContext()) as unknown as {
      moduleKey?: string;
      accountId?: string;
      extension?: { issue?: { key?: string } };
    };
    const key = (ctx.moduleKey ?? 'mc-app') as Surface;
    return {
      surface: SURFACES.includes(key) ? key : 'mc-app',
      issueKey: ctx.extension?.issue?.key,
      accountId: ctx.accountId,
      mock: false,
    };
  }
  const p = params();
  const raw = (p.get('mock') ?? 'mc-app') as Surface;
  const surface = SURFACES.includes(raw) ? raw : 'mc-app';
  return { surface, issueKey: p.get('issue') ?? MOCK_DEFAULT_ISSUE[surface], mock: true };
}

/** A URL to another mock surface (keeps theme and seed-free state in this tab). */
export function mockUrl(surface: Surface, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  p.set('mock', surface);
  const theme = params().get('theme');
  if (theme) p.set('theme', theme);
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return '?' + p.toString();
}
