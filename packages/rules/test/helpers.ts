import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/index.js';
import type { AllergenId, Analysis, Market } from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
export const EVAL_DIR = resolve(here, '../../../eval');

export interface EvalLabel {
  id: string;
  name: string;
  ingredients: string;
  statement: string;
  truth: string[];
  split: 'dev' | 'test';
}

export function readEval<T>(name: string): T {
  return JSON.parse(readFileSync(resolve(EVAL_DIR, name), 'utf8')) as T;
}

let cached: EvalLabel[] | null = null;
export function labels(): EvalLabel[] {
  cached ??= readEval<EvalLabel[]>('labels.json');
  return cached;
}

export function allergensOf(text: string, market: Market = 'US', declareRefinedOils = false): AllergenId[] {
  return analyze(text, { market, declareRefinedOils }).allergens;
}

/** Every span in an analysis must slice the original text to the reported string. */
export function spansAreExact(text: string, a: Analysis): boolean {
  const nodeOk = (nodes: Analysis['tree']): boolean =>
    nodes.every((n) => text.slice(n.span[0], n.span[1]) === n.text && nodeOk(n.children));
  return (
    a.hits.every((h) => text.slice(h.span[0], h.span[1]) === h.matched_text) &&
    a.notes.every((n) => text.slice(n.span[0], n.span[1]) === n.matched_text) &&
    a.unknowns.every((u) => text.slice(u.span[0], u.span[1]) === u.term) &&
    nodeOk(a.tree)
  );
}
