import '@atlaskit/css-reset';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isForge, loadContext, params } from './env';
import { injectStyles } from './styles';

async function theme() {
  if (isForge()) {
    const { view } = await import('@forge/bridge');
    await view.theme.enable();
    return;
  }
  // Mock mode: load the Atlassian themes ourselves. ?theme=dark|light, default follows the OS.
  const { setGlobalTheme } = await import('@atlaskit/tokens/set-global-theme');
  const t = params().get('theme');
  await setGlobalTheme({ colorMode: t === 'dark' || t === 'light' ? t : 'auto' });
}

async function start() {
  injectStyles();
  const root = createRoot(document.getElementById('root')!);
  const [ctx] = await Promise.all([loadContext(), theme().catch(() => undefined)]);
  document.documentElement.setAttribute('data-mc-surface', ctx.surface);
  root.render(
    <StrictMode>
      <div className="mc-root">
        <App ctx={ctx} />
      </div>
    </StrictMode>,
  );
}

void start();
