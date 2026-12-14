// Live updates. In Forge: Realtime (subscribeGlobal with a token from getRealtimeToken), and if that
// fails, a poll every 10 s. In mock mode the mock backend publishes events in-process.

import { getRealtimeToken } from './api';
import { isForge } from './env';

export interface HoldEvent {
  type: 'hold-opened' | 'hold-answered' | 'pass' | 'demo' | 'poll';
  ids: string[];
}

export const POLL_MS = 10_000;

export function subscribeHolds(onEvent: (e: HoldEvent) => void): () => void {
  let stopped = false;
  let cleanup: (() => void) | undefined;

  const startPolling = () => {
    const t = window.setInterval(() => onEvent({ type: 'poll', ids: [] }), POLL_MS);
    cleanup = () => window.clearInterval(t);
  };

  (async () => {
    if (!isForge()) {
      const { mockBus } = await import('./mocks/backend');
      if (stopped) return;
      cleanup = mockBus.subscribe(onEvent);
      return;
    }
    try {
      const { realtime } = await import('@forge/bridge');
      const { channel, token } = await getRealtimeToken();
      const sub = await realtime.subscribeGlobal(
        channel,
        (payload) => {
          try {
            const e = (typeof payload === 'string' ? JSON.parse(payload) : payload) as HoldEvent;
            onEvent({ type: e.type ?? 'poll', ids: Array.isArray(e.ids) ? e.ids : [] });
          } catch {
            onEvent({ type: 'poll', ids: [] });
          }
        },
        { token },
      );
      if (stopped) {
        void sub.unsubscribe();
        return;
      }
      cleanup = () => void sub.unsubscribe();
    } catch {
      if (!stopped) startPolling();
    }
  })();

  return () => {
    stopped = true;
    cleanup?.();
  };
}
