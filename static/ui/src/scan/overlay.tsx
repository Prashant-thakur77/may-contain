// The overlay drawn over the live video or the uploaded photo: thin outlines on matched ingredient
// words and a red rounded label next to the CONTAINS line for each missing allergen.
import { cleanOcrText, wordsOf } from './clean';
import { mapBox, unionBoxes, type Box, type Fit } from './frame';
import { allergenName, matchedWords, panelWordRange, type OcrResult, type PacketReading, type Verdict } from './verdict';

export interface OverlayModel {
  srcW: number;
  srcH: number;
  outlines: Box[];
  containsBox: Box | null;
  panelBox: Box | null;
  labels: { text: string; tone: 'bad' | 'good' }[];
}

export function buildOverlay(ocr: OcrResult, reading: PacketReading, verdict: Verdict | null): OverlayModel {
  const matched = matchedWords(reading);
  const outlines = ocr.words.filter((w) => wordsOf(cleanOcrText(w.text)).some((t) => matched.has(t))).map((w) => w.box);
  const [s, e] = panelWordRange(ocr.words);
  const norm = ocr.words.map((w) => cleanOcrText(w.text));
  const c = norm.findIndex((w, i) => i >= s && i < e && /^CONTAINS?:?/.test(w) && !/MAY$/.test(norm[i - 1] ?? ''));
  const containsBox = c >= 0 ? unionBoxes(ocr.words.slice(c, e).map((w) => w.box)) : null;
  const panelBox = unionBoxes(ocr.words.slice(s, e).map((w) => w.box));
  const labels: OverlayModel['labels'] = [];
  if (verdict && (verdict.kind === 'missing' || verdict.kind === 'text-only')) {
    for (const a of verdict.missing) labels.push({ text: `${allergenName(a)} — not declared`, tone: 'bad' });
  }
  if (verdict?.kind === 'match') labels.push({ text: 'CONTAINS line matches', tone: 'good' });
  return { srcW: ocr.width, srcH: ocr.height, outlines, containsBox, panelBox, labels };
}

export function Overlay(props: {
  model: OverlayModel;
  el: { w: number; h: number };
  fit: Fit;
  offset?: { dx: number; dy: number };
  lost?: boolean;
}) {
  const { model, el, fit } = props;
  const off = props.offset ?? { dx: 0, dy: 0 };
  if (el.w <= 0 || el.h <= 0) return null;
  const src = { w: model.srcW, h: model.srcH };
  const m = (b: Box) => mapBox({ x: b.x + off.dx, y: b.y + off.dy, w: b.w, h: b.h }, src, el, fit);
  const outlines = model.outlines.map(m);
  const contains = model.containsBox ? m(model.containsBox) : null;
  const panel = model.panelBox ? m(model.panelBox) : null;
  // labels go just under the CONTAINS line (or the bottom of the panel), flipped above when there is no room
  const anchor = contains ?? (panel ? { x: panel.x, y: panel.y + panel.h, w: panel.w, h: 0 } : { x: 12, y: el.h * 0.7, w: 0, h: 0 });
  const labelH = 34;
  const room = el.h - (anchor.y + anchor.h);
  const below = room > model.labels.length * (labelH + 6) + 8;
  const left = Math.max(8, Math.min(anchor.x, el.w - 240));
  return (
    <div className={`mc-scan-overlay${props.lost ? ' is-lost' : ''}`} aria-hidden="true">
      <svg width={el.w} height={el.h} viewBox={`0 0 ${el.w} ${el.h}`}>
        {outlines.map((b, i) => (
          <rect key={i} className="mc-scan-word" x={b.x - 2} y={b.y - 2} width={b.w + 4} height={b.h + 4} rx={3} />
        ))}
        {contains && <rect className="mc-scan-contains" x={contains.x - 4} y={contains.y - 4} width={contains.w + 8} height={contains.h + 8} rx={4} />}
      </svg>
      {model.labels.map((l, i) => {
        const top = below ? anchor.y + anchor.h + 8 + i * (labelH + 6) : anchor.y - 8 - (model.labels.length - i) * (labelH + 6);
        return (
          <div key={l.text} className={`mc-scan-label is-${l.tone}`} data-testid={l.tone === 'bad' ? 'missing-label' : 'match-label'} style={{ left, top: Math.max(4, top) }}>
            {l.text}
          </div>
        );
      })}
    </div>
  );
}
