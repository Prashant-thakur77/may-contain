// The packet check talks to the backend only through this object, so a host (or a mock layer) can
// supply its own through ScanApiContext.
import { createContext } from 'react';
import type { GtinLookup, Result } from '@shared/types';
import { isForge } from '../env';

export interface SavePacketCheckInput {
  gtin: string;
  issueKey?: string;
  ocrText: string;
  result: unknown;
  photoKey?: string;
}

export interface ScanApi {
  lookupGtin(gtin: string): Promise<GtinLookup | null>;
  savePacketCheck(input: SavePacketCheckInput): Promise<{ id: string }>;
  /** Store a photo; resolves to its Object Store key, or null when photos cannot be saved here. */
  uploadPhoto?(blob: Blob): Promise<string | null>;
}

/** The resolver that hands back Object Store presigned upload URLs to the bridge `objectStore.upload`. */
export const PHOTO_UPLOAD_FUNCTION = 'photoUploadUrls';

async function call<T>(name: string, payload: unknown): Promise<T> {
  let res: Result<T>;
  if (isForge()) {
    const { invoke } = await import('@forge/bridge');
    res = (await invoke(name, payload as never)) as Result<T>;
  } else {
    const { mockInvoke } = await import('../mocks/backend');
    res = (await mockInvoke(name, payload as Record<string, unknown>)) as Result<T>;
  }
  if (!res || typeof res !== 'object' || !('ok' in res)) throw new Error(`${name}: unexpected response`);
  if (!res.ok) throw new Error(res.error?.message || res.error?.code || `${name} failed`);
  return res.data;
}

/** The default implementation: Forge resolvers through @forge/bridge. */
export const forgeScanApi: ScanApi = {
  lookupGtin: (gtin) => call<GtinLookup | null>('lookupGtin', { gtin }),
  savePacketCheck: (input) => call<{ id: string }>('savePacketCheck', input),
  async uploadPhoto(blob) {
    if (!isForge()) return null; // mock mode keeps the text only
    const bridge = (await import('@forge/bridge')) as Record<string, unknown>;
    const store = bridge.objectStore as
      | { upload?: (p: { functionKey: string; objects: Blob[] }) => Promise<{ success: boolean; key: string; error?: string }[]> }
      | undefined;
    if (!store?.upload) return null; // older bridge: save the text only
    // The bridge computes each object's base64 SHA-256 checksum (checksumType 'SHA256') and invokes
    // PHOTO_UPLOAD_FUNCTION with {allObjectMetadata} to get presigned PUT URLs.
    const [r] = await store.upload({ functionKey: PHOTO_UPLOAD_FUNCTION, objects: [blob] });
    if (!r?.success) throw new Error(r?.error || 'Photo upload failed');
    return r.key;
  },
};

export const ScanApiContext = createContext<ScanApi>(forgeScanApi);
