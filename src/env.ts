import { getAppContext } from '@forge/api';

/** True only in the development environment. Development-only switches and the dev trigger check this. */
export function isDevelopment(): boolean {
  try {
    return getAppContext().environmentType === 'DEVELOPMENT';
  } catch {
    return false;
  }
}

/** This installation, or '' when the runtime gives no context (tests). */
function siteKey(): string {
  try {
    return String(getAppContext().installationAri ?? '');
  } catch {
    return '';
  }
}

/**
 * A small in-memory cache that never crosses sites. Forge reuses a warm process for other installations, so a
 * plain module variable would hand one customer's value to the next. With no site to key by, nothing is kept.
 */
export function perSite<T>(): { get(): T | undefined; set(v: T): void } {
  const bySite = new Map<string, T>();
  return {
    get: () => bySite.get(siteKey()),
    set: (v) => {
      const k = siteKey();
      if (!k) return;
      if (bySite.size > 200) bySite.clear();
      bySite.set(k, v);
    },
  };
}
