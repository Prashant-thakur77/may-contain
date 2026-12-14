// Live updates. In Forge: Realtime (subscribeGlobal with a token from getRealtimeToken) plus a safety
// refetch every 30 s in case an event is missed; if subscribing fails, a poll every 10 s instead.
// In mock mode the mock backend publishes events in-process.

import { getRealtimeToken } from './api';
import { isForge } from './env';

export interface HoldEvent {
  type: 'hold-opened' | 'hold-answered' | 'pass' | 'demo' | 'poll';
  ids: string[];
}

export const POLL_MS = 10_000;
export const SAFETY_POLL_MS = 30_000;

export function subscribeHolds(onEvent: (e: HoldEvent) => void): () => void {
  let stopped = false;
  let cleanup: (() => void) | undefined;

  const startPolling = (ms: number) => {
    const t = window.setInterval(() => onEvent({ type: 'poll', ids: [] }), ms);
    return () => window.clearInterval(t);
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
      const stopSafety = startPolling(SAFETY_POLL_MS);
      cleanup = () => {
        stopSafety();
        void sub.unsubscribe();
      };
    } catch {
      if (!stopped) cleanup = startPolling(POLL_MS);
    }
  })();

  return () => {
    stopped = true;
    cleanup?.();
  };
}
