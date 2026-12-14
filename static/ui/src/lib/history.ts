// Routing for the global page. Inside Forge: view.createHistory() (Jira owns the URL).
// In mock mode: the route lives in the ?route= param so every page can be opened directly.
import { isForge, params } from '../env';

export interface Loc {
  pathname: string;
  search: string;
}

export interface AppHistory {
  location: Loc;
  push(path: string): void;
  listen(cb: (loc: Loc) => void): () => void;
}

function split(path: string): Loc {
  const i = path.indexOf('?');
  return i < 0 ? { pathname: path || '/', search: '' } : { pathname: path.slice(0, i) || '/', search: path.slice(i) };
}

function mockHistory(): AppHistory {
  const listeners = new Set<(l: Loc) => void>();
  const h: AppHistory = {
    location: split(params().get('route') ?? '/'),
    push(path) {
      h.location = split(path);
      const p = params();
      if (path === '/') p.delete('route');
      else p.set('route', path);
      window.history.pushState(null, '', `?${p.toString()}`);
      listeners.forEach((l) => l(h.location));
    },
    listen(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  window.addEventListener('popstate', () => {
    h.location = split(params().get('route') ?? '/');
    listeners.forEach((l) => l(h.location));
  });
  return h;
}

export async function createAppHistory(): Promise<AppHistory> {
  if (!isForge()) return mockHistory();
  const { view } = await import('@forge/bridge');
  const fh = (await view.createHistory()) as unknown as {
    location: Loc;
    push: (p: string) => void;
    listen: (cb: (a: unknown, b?: unknown) => void) => () => void;
  };
  return {
    get location() {
      return fh.location;
    },
    push: (p) => fh.push(p),
    // history v4 passes (location, action); v5 passes ({location, action}).
    listen: (cb) => fh.listen((a) => cb(((a as { location?: Loc }).location ?? a) as Loc)),
  };
}
