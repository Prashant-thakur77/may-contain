// The evidence card borrows a food packet's back panel: a ruled box, the ingredient list before and
// after the change side by side, the changed ingredient highlighted, the words that fired a rule
// underlined, and a bold CONTAINS line. Rule ids and sources sit in the footnote.
import { Fragment, type ReactNode } from 'react';
import type { Evidence, RuleHit } from '@shared/types';
import { JiraLink, Stamp } from './ui';
import { LawFor } from './LawFor';

export type StampKind = 'held' | 'unknown' | 'awaiting' | 'released' | null;

export interface EvidenceCardProps {
  evidence: Evidence;
  before?: string;
  after?: string;
  printedContains?: string;
  proposedContains?: string;
  /** Rule hits; spans index `after`. Defaults to evidence.hits. */
  hits?: RuleHit[];
  stamp?: StampKind;
  labelVersion?: number;
  /** Hide the ingredient columns (used in narrow lists). */
  compact?: boolean;
  headingLevel?: 3 | 4;
}

interface Range {
  start: number;
  end: number;
  cls: string;
}

/** Top-level ingredients of a list with their [start, end) offsets (commas at bracket depth 0). */
export function segments(text: string): Range[] {
  const out: Range[] = [];
  let depth = 0;
  let start = 0;
  const push = (end: number) => {
    let s = start;
    let e = end;
    while (s < e && /[\s,]/.test(text[s])) s++;
    while (e > s && /[\s.,]/.test(text[e - 1])) e--;
    // Skip a leading "INGREDIENTS:" label.
    const lead = /^INGREDIENTS:\s*/i.exec(text.slice(s, e));
    if (lead) s += lead[0].length;
    if (e > s) out.push({ start: s, end: e, cls: '' });
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) {
      push(i);
      start = i + 1;
    }
  }
  push(text.length);
  return out;
}

const norm = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim();

/** Ingredients present in `a` but not in `b` (by normalised text). */
export function changedSegments(a: string, b: string): Range[] {
  const other = new Set(segments(b).map((r) => norm(b.slice(r.start, r.end))));
  return segments(a).filter((r) => !other.has(norm(a.slice(r.start, r.end))));
}

/** Where each hit sits in `text`: its own span when it matches, else a search (inside changed parts first). */
export function matchRanges(text: string, hits: RuleHit[], within: Range[] = []): Range[] {
  const out: Range[] = [];
  for (const h of hits) {
    if (!h.matchedText) continue;
    const [s, e] = h.span ?? [0, 0];
    if (e > s && text.slice(s, e).toUpperCase() === h.matchedText.toUpperCase()) {
      out.push({ start: s, end: e, cls: 'mc-ev__match' });
      continue;
    }
    const upper = text.toUpperCase();
    const needle = h.matchedText.toUpperCase();
    let found = -1;
    for (const r of within) {
      const i = upper.indexOf(needle, r.start);
      if (i >= 0 && i + needle.length <= r.end) {
        found = i;
        break;
      }
    }
    if (found < 0) found = upper.indexOf(needle);
    if (found >= 0) out.push({ start: found, end: found + needle.length, cls: 'mc-ev__match' });
  }
  return out;
}

/** Render text with overlapping class ranges as flat spans. */
export function Marked({ text, ranges }: { text: string; ranges: Range[] }) {
  if (!ranges.length) return <>{text}</>;
  const points = new Set<number>([0, text.length]);
  for (const r of ranges) {
    points.add(Math.max(0, Math.min(text.length, r.start)));
    points.add(Math.max(0, Math.min(text.length, r.end)));
  }
  const cuts = [...points].sort((a, b) => a - b);
  const parts: ReactNode[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i];
    const b = cuts[i + 1];
    if (b <= a) continue;
    const cls = ranges.filter((r) => r.start <= a && r.end >= b).map((r) => r.cls);
    const slice = text.slice(a, b);
    if (!cls.length) parts.push(<Fragment key={a}>{slice}</Fragment>);
    else if (cls.some((c) => c.startsWith('mc-ev__changed')))
      parts.push(
        <mark key={a} className={cls.join(' ')}>
          {slice}
        </mark>,
      );
    else
      parts.push(
        <span key={a} className={cls.join(' ')}>
          {slice}
        </span>,
      );
  }
  return <>{parts}</>;
}

function containsItems(line: string): string[] {
  return line
    .replace(/^\s*CONTAINS:\s*/i, '')
    .replace(/\.\s*$/, '')
    .split(/\s*,\s*/)
    .filter(Boolean);
}

function ContainsLine({ line, against }: { line: string; against?: string }) {
  if (!against) return <>{line}</>;
  const old = new Set(containsItems(against).map(norm));
  const items = containsItems(line);
  return (
    <>
      CONTAINS:{' '}
      {items.map((it, i) => (
        <Fragment key={i}>
          {old.has(norm(it)) ? it : (
            <span className="mc-ev__added">
              {it}
              <span className="mc-sr-only"> (added)</span>
            </span>
          )}
          {i < items.length - 1 ? ', ' : '.'}
        </Fragment>
      ))}
    </>
  );
}

const STAMP: Record<Exclude<StampKind, null>, { tone: 'danger' | 'warning' | 'muted' | 'success'; text: string }> = {
  held: { tone: 'danger', text: 'On hold' },
  unknown: { tone: 'warning', text: 'Ask supplier' },
  awaiting: { tone: 'muted', text: 'Label update' },
  released: { tone: 'success', text: 'Released' },
};

export function EvidenceCard({
  evidence,
  before,
  after,
  printedContains,
  proposedContains,
  hits,
  stamp = 'held',
  labelVersion,
  compact,
  headingLevel = 3,
}: EvidenceCardProps) {
  const H = headingLevel === 3 ? 'h3' : 'h4';
  const ruleHits = hits ?? evidence.hits;
  const oldChanged = before && after ? changedSegments(before, after).map((r) => ({ ...r, cls: 'mc-ev__changed-old' })) : [];
  const newChanged = before && after ? changedSegments(after, before).map((r) => ({ ...r, cls: 'mc-ev__changed-new' })) : [];
  const matches = after ? matchRanges(after, ruleHits, newChanged) : [];
  const footHits = ruleHits.filter((h, i, all) => all.findIndex((x) => x.ruleId === h.ruleId && x.matchedText.toUpperCase() === h.matchedText.toUpperCase()) === i);
  const s = stamp ? STAMP[stamp] : null;

  return (
    <article className="mc-ev" aria-label={`Evidence from ${evidence.supplier ?? 'the supplier'}, ${evidence.requestKey}`} data-testid="evidence-card">
      {s ? (
        <span className="mc-ev__stamp">
          <Stamp tone={s.tone} small={compact}>
            {s.text}
          </Stamp>
          <span className="mc-sr-only">{s.text}</span>
        </span>
      ) : null}
      <H className="mc-ev__head" style={{ margin: 0 }}>
        <span>Evidence · {evidence.requestKey}</span>
        {evidence.supplier ? <span>· {evidence.supplier}</span> : null}
      </H>
      <blockquote className="mc-ev__quote">
        “{evidence.quote}”
      </blockquote>

      {!compact && before && after ? (
        <>
          <hr className="mc-ev__rule-thick" />
          <div className="mc-ev__cols">
            <div className="mc-ev__col">
              <p className="mc-ev__colhead">Printed now{labelVersion ? ` · label v${labelVersion}` : ''}</p>
              <p className="mc-ev__ing" data-testid="ev-before">
                <Marked text={before} ranges={oldChanged} />
              </p>
            </div>
            <div className="mc-ev__col">
              <p className="mc-ev__colhead">After the change</p>
              <p className="mc-ev__ing" data-testid="ev-after">
                <Marked text={after} ranges={[...newChanged, ...matches]} />
              </p>
            </div>
          </div>
        </>
      ) : null}

      {printedContains || proposedContains ? (
        <>
          <hr className="mc-ev__rule-mid" />
          <dl className="mc-ev__contains">
            {printedContains ? (
              <>
                <dt>Printed</dt>
                <dd className="mc-ev__printed" data-testid="ev-printed">
                  {printedContains}
                </dd>
              </>
            ) : null}
            {proposedContains && proposedContains !== printedContains ? (
              <>
                <dt>Proposed</dt>
                <dd data-testid="ev-proposed">
                  <ContainsLine line={proposedContains} against={printedContains} />
                </dd>
              </>
            ) : null}
          </dl>
        </>
      ) : null}

      {footHits.length ? (
        <>
          <hr className="mc-ev__rule-thin" />
          <div className="mc-ev__foot">
            {footHits.map((h, i) => (
              <span key={`${h.ruleId}-${i}`}>
                <sup>{i + 1}</sup> Rule <code>{h.ruleId}</code> matched “{h.matchedText}”{h.custom ? ' (custom synonym)' : ''} ·{' '}
                <JiraLink href={h.citation.url} newTab>
                  {h.citation.label}
                </JiraLink>
                <LawFor url={h.citation.url} market={evidence.market} />
              </span>
            ))}
          </div>
        </>
      ) : null}
    </article>
  );
}
