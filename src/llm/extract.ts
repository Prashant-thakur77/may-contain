// Stage 3: read the supplier note into fields with @forge/llm. This is the only model step in the app.
// If the model is unavailable or its output does not validate after one repair attempt, a simple
// pattern reader takes over. Either way, stage 4 drops every field whose quote is not in the note.
import { chat } from '@forge/llm';
import { ChangeClaim, SYSTEM_PROMPT } from './schema';

export const DEFAULT_MODEL = 'claude-haiku-5-5';
export const LONG_NOTE_MODEL = 'claude-sonnet-5-5';

export interface ExtractResult {
  claim: ChangeClaim;
  model: string;
  ms: number;
  fallback: boolean;
  error?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  return JSON.parse(start >= 0 ? t.slice(start, end + 1) : t);
}

function contentOf(res: any): string {
  const c = res?.choices?.[0]?.message?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((p: any) => p?.text ?? '').join('');
  return '';
}

export async function extractWithModel(note: string, model?: string): Promise<ExtractResult> {
  const chosen = model ?? (note.length > 2000 ? LONG_NOTE_MODEL : DEFAULT_MODEL);
  const t0 = Date.now();
  const messages: any[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: `Supplier note:\n<<<\n${note}\n>>>` },
  ];
  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const res: any = await chat({ model: chosen, messages, max_completion_tokens: 3000 } as any);
    const text = contentOf(res);
    try {
      const claim = ChangeClaim.parse(parseJson(text));
      return { claim, model: chosen, ms: Date.now() - t0, fallback: false, usage: res?.usage };
    } catch (e: any) {
      lastError = String(e?.message ?? e).slice(0, 500);
      messages.push({ role: 'assistant', content: text });
      messages.push({ role: 'user', content: `That did not validate: ${lastError}\nReturn only the corrected JSON.` });
    }
  }
  throw new Error(`model output did not validate: ${lastError}`);
}

/** Extract, falling back to the pattern reader on any model failure. */
/** Platform errors can name the site's internal ids; they are shown in the change panel, so drop them. */
export const redactIds = (s: string) => s.replace(/ari:cloud:[^\s)]+/g, '<site>');

export async function extract(note: string): Promise<ExtractResult> {
  const t0 = Date.now();
  try {
    return await extractWithModel(note);
  } catch (e: any) {
    return { claim: patternExtract(note), model: 'pattern-reader', ms: Date.now() - t0, fallback: true, error: redactIds(String(e?.message ?? e)).slice(0, 300) };
  }
}

// ---------- pattern reader (fallback) ----------

const f = (value: string, quote: string) => ({ value: value.trim(), quote: quote.trim() });

/**
 * A deliberately small reader for the common phrasings: "replacing X with Y", "adding X to …",
 * "the new breakdown is: a, b, c", "item CODE", "From: Name", "effective from DATE".
 * It returns the same quoted shape as the model, so the quote check treats both alike.
 */
export function patternExtract(note: string): ChangeClaim {
  const claim: ChangeClaim = { changes: [], unclear: [] };
  const from = note.match(/^From:\s*([^<\n]+?)(?:\s+(?:QA|Quality|Regulatory))?\s*(?:<[^>]*>)?\s*$/im);
  if (from) claim.supplier = f(from[1], from[0].replace(/\s*<[^>]*>\s*$/, ''));
  const date = note.match(/(?:effective(?: from)?|from|starting(?: with lots produced after)?)\s+(\d{1,2}\s+[A-Z][a-z]+\s+\d{4})/i);
  if (date) claim.effective_date = f(date[1], date[0]);

  // Ingredient names may carry a bracketed breakdown, e.g. "praline (hazelnuts)" or "Worcestershire powder (anchovy)".
  const sub = note.match(/replac(?:e|es|ing)\s+([a-z][a-z' \-]{2,60}?(?:\s*\([^()\n]{1,80}\))?)\s+with\s+([a-z][a-z' \-]{2,60}?(?:\s*\([^()\n]{1,80}\))?)(?=[.,;]|\s+in\s|\s+for\s|$)/i);
  const add = note.match(/\badd(?:s|ing)?\s+([a-z][a-z \-]{2,60}?)\s+(?:to|into)\b/i);
  const include = note.match(/\bwill include\s+([a-z][a-z \-]{2,60}?)(?=[.,;]|\s+for\s|$)/i);
  const breakdown = note.match(/(?:new (?:breakdown|statement|ingredient statement)(?: is)?)\s*:\s*([^\n]+?)\.?\s*(?:\n|$)/i);
  const moveTo = note.match(/supplied by (?:our partner )?([A-Z][A-Za-z.& ]+?) as item ([A-Z]{2,4}-\d{2,4})\s*([a-z ]*)/);

  // The item code that goes with the change: the one in the same sentence, else the nearest one.
  const codes = [...note.matchAll(/\b(?:item\s+)?([A-Z]{2,4}-\d{2,4})\b/g)];
  const at = (sub ?? breakdown ?? add ?? include ?? moveTo)?.index;
  let code = codes[0] ?? null;
  if (at !== undefined && codes.length > 1) {
    const start = Math.max(note.lastIndexOf('.', at), note.lastIndexOf('\n', at)) + 1;
    const ends = [note.indexOf('.', at), note.indexOf('\n', at)].filter((x) => x >= 0);
    const end = ends.length ? Math.min(...ends) : note.length;
    code = codes.find((c) => c.index! >= start && c.index! < end) ?? codes.reduce((a, b) => (Math.abs(b.index! - at) < Math.abs(a.index! - at) ? b : a));
  }
  const itemCode = code ? f(code[1], code[0]) : null;

  if (sub) {
    claim.changes.push({ kind: 'substitute', item_code: itemCode, old_ingredient: f(sub[1], sub[0]), new_ingredient: f(sub[2], sub[0]), new_sub_ingredients: [] });
    const roasted = note.match(/roasted in ([a-z ]+? oil)/i);
    if (roasted) claim.changes[0].new_sub_ingredients!.push(f(roasted[1], roasted[0]));
  } else if (breakdown) {
    const parts = breakdown[1].split(/,\s*/).map((p) => p.trim()).filter(Boolean);
    claim.changes.push({ kind: 'reformulate', item_code: itemCode, new_sub_ingredients: parts.map((p) => f(p, p)) });
  } else if (add || include) {
    const m = (add ?? include)!;
    claim.changes.push({ kind: 'add', item_code: itemCode, new_ingredient: f(m[1], m[0]), new_sub_ingredients: [] });
  } else if (moveTo) {
    claim.changes.push({ kind: 'new_supplier_same_item', item_code: itemCode, new_supplier: f(moveTo[1], moveTo[0]), new_item_code: f(moveTo[2], moveTo[0]), new_ingredient: moveTo[3]?.trim() ? f(moveTo[3], moveTo[0]) : null });
  } else if (/no ingredient or specification changes|no (?:ingredient|recipe) change/i.test(note)) {
    claim.changes.push({ kind: 'no_change', item_code: itemCode });
  } else {
    claim.unclear.push('could not find the changed ingredient in the note; please fill it in');
  }
  if (!itemCode) claim.unclear.push('note does not give the item code');
  return claim;
}
