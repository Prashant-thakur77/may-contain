// Stage 3b: fill a missing breakdown from the note itself. Suppliers often name the new ingredient in one
// sentence and list what it is made of in the next ("…replacing butter with margarine. The margarine
// contains palm oil, water, whey."). If the reader left new_sub_ingredients empty, take the parts from
// such a sentence. Every part is copied from the note, so the quote check still applies to it.
import type { ChangeClaim, Field } from '../llm/schema';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LEAD = String.raw`(?:is|are|contains?|consists?\s+of|is\s+made\s+(?:from|with|of)|(?:has\s+)?(?:the\s+)?ingredients(?:\s+are)?\s*:?|now\s+contains?|will\s+contain|:)`;

export function breakdownFor(name: string, note: string): Field[] {
  const head = name.trim().replace(/\s*\(.*$/, '');
  if (head.length < 3) return [];
  const re = new RegExp(String.raw`(?:^|[.\n]\s*)(?:the\s+)?(?:new\s+)?${esc(head)}\s+${LEAD}\s+([^.\n]{3,400})`, 'i');
  const m = note.match(re);
  if (!m) return [];
  return m[1]
    .split(/\s*,\s*|\s+and\s+/i)
    .map((p) => p.trim().replace(/^(?:and|or)\s+/i, ''))
    .filter((p) => p.length >= 2 && p.length <= 80)
    .map((p) => ({ value: p, quote: p }));
}

/** Returns a copy of the claim with breakdowns filled in where the reader missed them. */
export function completeClaim(claim: ChangeClaim, note: string): { claim: ChangeClaim; filled: string[] } {
  const filled: string[] = [];
  const changes = claim.changes.map((c) => {
    if (!['substitute', 'add', 'reformulate'].includes(c.kind)) return c;
    if ((c.new_sub_ingredients ?? []).length) return c;
    const name = c.new_ingredient?.value;
    if (!name) return c;
    const parts = breakdownFor(name, note);
    if (!parts.length) return c;
    filled.push(`${name}: ${parts.map((p) => p.value).join(', ')}`);
    return { ...c, new_sub_ingredients: parts };
  });
  return { claim: { ...claim, changes }, filled };
}
