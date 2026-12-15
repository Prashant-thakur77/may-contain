import { kvs } from '@forge/kvs';
import type { Settings } from './shared/types';
import { synonyms } from './db/repo';
import type { AnalyzeOptions, AllergenId } from '@may-contain/rules';

const KEY = 'settings';

export const DEFAULT_SETTINGS: Settings = {
  market: 'US',
  declareRefinedOils: false,
  escalationMinutes: 240,
  backupOwners: {},
  defaultBackup: '',
  trustedSupplierDomains: [],
};

export async function getSettings(): Promise<Settings> {
  const s = (await kvs.get(KEY)) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}

export async function saveSettings(s: Settings): Promise<Settings> {
  const clean: Settings = {
    market: (['US', 'EU', 'UK', 'CA', 'ANZ'] as const).includes(s.market) ? s.market : 'US',
    declareRefinedOils: !!s.declareRefinedOils,
    escalationMinutes: Math.max(5, Math.min(10080, Math.round(Number(s.escalationMinutes) || DEFAULT_SETTINGS.escalationMinutes))),
    backupOwners: Object.fromEntries(Object.entries(s.backupOwners ?? {}).filter(([k, v]) => k && typeof v === 'string')),
    defaultBackup: String(s.defaultBackup ?? ''),
    trustedSupplierDomains: (s.trustedSupplierDomains ?? []).map((d) => String(d).trim().toLowerCase()).filter(Boolean),
  };
  await kvs.set(KEY, clean);
  return clean;
}

/** The rules options for this site: market, refined-oil policy and the custom synonym table. */
export async function ruleOptions(): Promise<AnalyzeOptions> {
  const s = await getSettings();
  let custom: { allergen: AllergenId; term: string }[] = [];
  try {
    custom = (await synonyms()).map((r) => ({ allergen: r.allergen as AllergenId, term: r.term }));
  } catch (e: any) {
    // Only a site with no tables yet has no synonyms. Any other failure stops the check: reading a label
    // without the site's own allergen words could pass it.
    if (!/doesn't exist|does not exist|unknown table/i.test(`${e?.message ?? e} ${e?.cause?.message ?? ''} ${e?.debug?.sqlMessage ?? ''}`)) throw e;
  }
  return { market: s.market, declareRefinedOils: s.declareRefinedOils, customSynonyms: custom };
}
