// Ingredient lists are trees: "Chocolate chips (sugar, cocoa butter, milk fat), wheat flour". This parser
// splits on commas and semicolons at each depth and nests on (), [] and {}, keeping every node's span in the
// original text so hits can be highlighted and placed under their parent. It never throws on unbalanced
// brackets: an unclosed bracket closes at the end of the text.
import type { Node, Span } from './types.js';

const OPEN = new Set(['(', '[', '{']);
const CLOSE = new Set([')', ']', '}']);
const SEPARATORS = new Set([',', ';']);

/** Parser node with the bracket groups that hold its children (indexes of the open and close chars). */
export interface ParsedNode extends Node {
  children: ParsedNode[];
  groups: Span[];
}

/**
 * Split an ingredient list into a tree: items are separated by commas or semicolons at the
 * current bracket depth; anything in brackets becomes the item's children. All bracket kinds
 * are treated alike, a close bracket of any kind closes the most recent open one, a stray
 * close bracket at the top level is kept as text, and unclosed brackets run to the end.
 */
export function parseTreeInternal(text: string): ParsedNode[] {
  let i = 0;

  function parseList(depth: number, path: number[]): ParsedNode[] {
    const nodes: ParsedNode[] = [];
    let start = i;
    let children: ParsedNode[] = [];
    let groups: Span[] = [];

    const finish = (end: number): void => {
      const span = trim(text, start, end);
      if (span[1] > span[0]) {
        const nodePath = [...path, nodes.length];
        // children were parsed with a provisional path; fix it now that the index is known
        relabel(children, nodePath);
        nodes.push({ text: text.slice(span[0], span[1]), span, children, path: nodePath, groups });
      }
      children = [];
      groups = [];
    };

    while (i < text.length) {
      const ch = text[i] as string;
      if (OPEN.has(ch)) {
        const open = i;
        i += 1;
        const kids = parseList(depth + 1, [...path, -1]);
        const close = i < text.length ? i : text.length;
        groups.push([open, Math.min(close + 1, text.length)]);
        children.push(...kids);
        if (i < text.length) i += 1; // step over the close bracket
        continue;
      }
      if (CLOSE.has(ch)) {
        if (depth > 0) {
          finish(i);
          return nodes; // caller steps over the close bracket
        }
        i += 1; // stray close bracket at the top level: plain text
        continue;
      }
      if (SEPARATORS.has(ch)) {
        finish(i);
        i += 1;
        start = i;
        continue;
      }
      i += 1;
    }
    finish(i);
    return nodes;
  }

  return parseList(0, []);
}

function relabel(nodes: ParsedNode[], parentPath: number[]): void {
  nodes.forEach((n, idx) => {
    n.path = [...parentPath, idx];
    relabel(n.children, n.path);
  });
}

/** Trim whitespace and trailing full stops from [start, end). */
function trim(text: string, start: number, end: number): Span {
  let s = start;
  let e = end;
  while (s < e && /\s/u.test(text[s] as string)) s += 1;
  while (e > s && /[\s.]/u.test(text[e - 1] as string)) e -= 1;
  return [s, e];
}

function strip(nodes: ParsedNode[]): Node[] {
  return nodes.map((n) => ({ text: n.text, span: [n.span[0], n.span[1]], children: strip(n.children), path: [...n.path] }));
}

/** Public tree: {text, span, children, path} for every ingredient. */
export function parseTree(text: string): Node[] {
  return strip(parseTreeInternal(text));
}

/** The node's own text with its bracketed children replaced by '|', same length as the span. */
export function ownText(text: string, node: ParsedNode): string {
  let s = text.slice(node.span[0], node.span[1]);
  for (const [open, close] of node.groups) {
    const a = Math.max(open, node.span[0]) - node.span[0];
    const b = Math.min(close, node.span[1]) - node.span[0];
    if (b > a) s = s.slice(0, a) + '|'.repeat(b - a) + s.slice(b);
  }
  return s;
}

/** Deepest node whose span contains the offset; returns the chain from the root. */
export function locate(nodes: readonly ParsedNode[], offset: number): ParsedNode[] {
  for (const n of nodes) {
    if (offset >= n.span[0] && offset < n.span[1]) return [n, ...locate(n.children, offset)];
  }
  return [];
}

/** Text with every bracket replaced by '|', so no multi-word term can match across a bracket. */
export function scanText(text: string): string {
  return text.replace(/[()[\]{}]/g, '|');
}
