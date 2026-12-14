// Stage 4: quotes or nothing. Every extracted field must be an exact substring of the note
// (after normalising whitespace, case and curly quotes), and its value must sit inside its quote.
import type { ChangeClaim, Field } from '../llm/schema';

export function norm(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export type Verified = { ok: true; span: [number, number] } | { ok: false; why: string };

/**
 * Check one field against the note. The span is in the ORIGINAL note's characters, so the panel can
 * highlight the exact words.
 */
export function verify(field: { value: string; quote: string }, note: string): Verified {
  const q = norm(field.quote ?? '');
  const v = norm(field.value ?? '');
  if (!q) return { ok: false, why: 'quote not in note' };
  if (!v) return { ok: false, why: 'empty value' };
  const { text: n, map } = normWithMap(note);
  const at = n.indexOf(q);
  if (at < 0) return { ok: false, why: 'quote not in note' };
  if (!q.includes(v)) return { ok: false, why: 'value not inside its quote' };
  return { ok: true, span: [map[at], map[at + q.length - 1] + 1] };
}

/** Normalise while remembering, for each output char, the index of the source char it came from. */
function normWithMap(src: string): { text: string; map: number[] } {
  let text = '';
  const map: number[] = [];
  let lastWasSpace = true; // trims leading space
  for (let i = 0; i < src.length; i++) {
    const piece = norm(src[i]) || (/\s/.test(src[i]) ? ' ' : '');
    for (const ch of piece === '' && /\s/.test(src[i]) ? ' ' : piece) {
      if (ch === ' ') {
        if (lastWasSpace) continue;
        lastWasSpace = true;
      } else lastWasSpace = false;
      text += ch;
      map.push(i);
    }
  }
  if (text.endsWith(' ')) {
    text = text.slice(0, -1);
    map.pop();
  }
  return { text, map };
}

export interface CheckedField {
  path: string;
  value: string;
  quote: string;
  span: [number, number];
}

export interface DroppedField {
  path: string;
  value: string;
  quote: string;
  why: string;
}

export interface CheckedClaim {
  claim: ChangeClaim; // only verified fields remain
  fields: CheckedField[];
  dropped: DroppedField[];
}

/** Drop every field that fails the quote check. The returned claim contains only verified fields. */
export function verifyClaim(claim: ChangeClaim, note: string): CheckedClaim {
  const fields: CheckedField[] = [];
  const dropped: DroppedField[] = [];
  const check = (path: string, f: Field | null | undefined): Field | null => {
    if (!f) return null;
    const r = verify(f, note);
    if (r.ok) {
      fields.push({ path, value: f.value, quote: f.quote, span: r.span });
      return f;
    }
    dropped.push({ path, value: f.value, quote: f.quote, why: r.why });
    return null;
  };
  const out: ChangeClaim = {
    supplier: check('supplier', claim.supplier),
    effective_date: check('effective_date', claim.effective_date),
    changes: [],
    unclear: [...(claim.unclear ?? [])],
  };
  claim.changes.forEach((c, i) => {
    const p = `changes.${i}`;
    out.changes.push({
      kind: c.kind,
      item_code: check(`${p}.item_code`, c.item_code),
      item_name: check(`${p}.item_name`, c.item_name),
      old_ingredient: check(`${p}.old_ingredient`, c.old_ingredient),
      new_ingredient: check(`${p}.new_ingredient`, c.new_ingredient),
      new_supplier: check(`${p}.new_supplier`, c.new_supplier),
      new_item_code: check(`${p}.new_item_code`, c.new_item_code),
      new_sub_ingredients: (c.new_sub_ingredients ?? []).map((s, j) => check(`${p}.new_sub_ingredients.${j}`, s)).filter((x): x is Field => !!x),
    });
  });
  return { claim: out, fields, dropped };
}
