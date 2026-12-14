// Links out of the iframe. Inside Forge a plain anchor would navigate the iframe itself,
// so Jira links go through the bridge router. In mock mode they are ordinary links.

import { isForge } from '../env';

export async function openUrl(url: string, newTab = false): Promise<void> {
  if (isForge()) {
    const { router } = await import('@forge/bridge');
    if (newTab) await router.open(url);
    else await router.navigate(url);
    return;
  }
  if (newTab) window.open(url, '_blank', 'noopener');
  else window.location.assign(url);
}
