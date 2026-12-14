// A standalone page that mounts ScanPage with an in-memory ScanApi, for tests and local tries.
// Query: ?gtin=<code>&job=<key>&recipe=new|old (new = after the soy-nut to peanut change).
import { createRoot } from 'react-dom/client';
import { INGREDIENTS, PRODUCTS, printedIngredients } from '@shared/catalog';
import type { GtinLookup } from '@shared/types';
import ScanPage, { ScanApiContext, type ScanApi } from '../ScanPage';
import type { SavePacketCheckInput } from '../api';

declare global {
  interface Window {
    __mcSaved?: SavePacketCheckInput[];
    __mcPhotos?: number[];
  }
}

const q = new URLSearchParams(location.search);
const recipeMode = q.get('recipe') ?? 'new';
window.__MC_OCR_BASE__ = new URL('/ocr/', location.origin).href;

const soyNuts = INGREDIENTS.find((i) => i.id === 'ing-soynuts')!.label;

export const harnessApi: ScanApi = {
  async lookupGtin(gtin: string): Promise<GtinLookup | null> {
    const p = PRODUCTS.find((x) => x.gtin === gtin);
    if (!p) return null;
    const printed = printedIngredients(p);
    const changed = recipeMode === 'new' && p.recipe.includes('ing-soynuts');
    return {
      product: p.name,
      gtin: p.gtin,
      line: p.line,
      labelVersion: p.labelVersion,
      printedIngredients: printed,
      printedContains: p.contains,
      recipeText: changed ? printed.replace(soyNuts, 'ROASTED PEANUTS (PEANUTS, PEANUT OIL, SALT)') : printed,
      declared: p.contains.replace(/^CONTAINS:\s*/i, '').replace(/\.$/, '').split(/,\s*/).map((s) => s.toLowerCase()),
      openChanges: changed ? [{ allergen: 'peanut', requestKey: 'SCR-1', issueKey: 'LP-1' }] : [],
    };
  },
  async savePacketCheck(input) {
    window.__mcSaved = [...(window.__mcSaved ?? []), input];
    return { id: `pc-${window.__mcSaved.length}` };
  },
  async uploadPhoto(blob) {
    window.__mcPhotos = [...(window.__mcPhotos ?? []), blob.size];
    return `photos/harness-${blob.size}`;
  },
};

createRoot(document.getElementById('root')!).render(
  <ScanApiContext.Provider value={harnessApi}>
    <ScanPage gtin={q.get('gtin') ?? undefined} job={q.get('job') ?? undefined} />
  </ScanApiContext.Provider>,
);
