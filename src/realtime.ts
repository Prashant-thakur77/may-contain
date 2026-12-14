// Live updates for the Labels on hold page. Payloads carry only ids and counts.
import { publishGlobal, signRealtimeToken } from '@forge/realtime';

export const HOLDS_CHANNEL = 'mc-holds';
export const DEMO_CHANNEL = 'mc-demo';

export async function publish(channel: string, type: string, ids: string[] = []) {
  try {
    const signed = await signRealtimeToken(channel, {}, ['publish']).catch(() => null);
    await publishGlobal(channel, { type, ids, at: Date.now() }, signed?.token ? { token: signed.token } : undefined);
  } catch (e) {
    console.warn('realtime publish failed', String(e)); // pages fall back to polling
  }
}

export async function tokenFor(channel: string): Promise<string | null> {
  try {
    const t = await signRealtimeToken(channel, {}, ['subscribe']);
    return t.token ?? null;
  } catch {
    return null;
  }
}
