// Next to a rule's source, the market's own allergen law, when the source is not that law (for example a
// US label-reading guide cited for a derived name while the site's market is the EU).
import { createContext, useContext } from 'react';
import { MARKETS, type Market } from '@may-contain/rules';
import { JiraLink } from './ui';

export const MarketContext = createContext<string | undefined>(undefined);

export function LawFor({ url, market }: { url?: string; market?: string }) {
  const ctx = useContext(MarketContext);
  const m = (market ?? ctx) as Market | undefined;
  if (!m || m === 'US') return null;
  const law = MARKETS[m]?.law;
  if (!law?.url || law.url === url) return null;
  return (
    <>
      {' '}
      · Law for {m}: <JiraLink href={law.url} newTab>{law.label}</JiraLink>
    </>
  );
}
