import { citation } from './engine.js';
import { TABLE } from './generated/table.js';
import type { AllergenIcon, AllergenId, Citation, Market } from './types.js';
import { ALLERGEN_IDS, MARKET_IDS } from './types.js';

export interface AllergenInfo {
  id: AllergenId;
  /** Display label per market where the allergen is regulated, e.g. "Crustacean shellfish" (US). */
  names: Partial<Record<Market, string>>;
  icon: AllergenIcon;
  markets: Market[];
  sources: Citation[];
  /** Markets where it is deliberately not an allergen, with the reason (e.g. molluscs in the US). */
  notIn: Partial<Record<Market, { why: string; citation: Citation }>>;
}

export interface MarketInfo {
  id: Market;
  label: string;
  allergens: AllergenId[];
  law: Citation;
  /** How the pack declares allergens: a Contains line, emphasis in the list, or both. */
  declaration: 'contains-line' | 'emphasis' | 'emphasis-and-contains';
  precautionary: Citation;
}

export const ALLERGENS: Record<AllergenId, AllergenInfo> = Object.fromEntries(
  ALLERGEN_IDS.map((id) => {
    const a = TABLE.allergens[id];
    const notIn: AllergenInfo['notIn'] = {};
    for (const [m, v] of Object.entries(a.not_in)) {
      if (v) notIn[m as Market] = { why: v.why, citation: citation(v.cite) };
    }
    const info: AllergenInfo = {
      id,
      names: { ...a.names },
      icon: a.icon,
      markets: [...a.markets],
      sources: a.sources.map(citation),
      notIn,
    };
    return [id, info];
  }),
) as Record<AllergenId, AllergenInfo>;

export const MARKETS: Record<Market, MarketInfo> = Object.fromEntries(
  MARKET_IDS.map((m) => {
    const t = TABLE.markets[m];
    const info: MarketInfo = {
      id: m,
      label: t.label,
      allergens: ALLERGEN_IDS.filter((a) => TABLE.allergens[a].markets.includes(m)),
      law: citation(t.law),
      declaration: t.declaration,
      precautionary: citation(t.precautionary),
    };
    return [m, info];
  }),
) as Record<Market, MarketInfo>;
