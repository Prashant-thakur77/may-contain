import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import filmJson from "../film.json";
import { C, F, PACKET } from "./mc/theme";
import { INOUT, env, keys, lerp, ramp, settle } from "./mc/anim";
import { Chip, ColourBar, Kicker, Paper, SetLine, Sort, Stick, liftPath } from "./mc/world";
import { Before, Case, Hook, Line, Reset, Tree, Turn, Wordmark } from "./mc/story";
import { Proof1, Proof2, Recap, Split, Study } from "./mc/facts";
import { Hood } from "./mc/hood";
import { Phone, Screen, Working, type Slot } from "./mc/screen";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Scene = { id: string; type: string; duration: number; [k: string]: any };
type Lift = { at: number; dur: number; word: string; from: [number, number, number]; to: [number, number, number] };
type FilmData = { fps: number; width: number; height: number; scenes: Scene[]; lifts: Lift[]; figs: Record<string, string> };
export const film = filmJson as unknown as FilmData;

export const starts = (fps: number) => { let f = 0; return film.scenes.map((s) => { const a = f; f += Math.round(s.duration * fps); return a; }); };
export const totalFrames = (fps: number) => film.scenes.reduce((a, s) => a + Math.round(s.duration * fps), 0);

const Body: React.FC<{ s: Scene; t: number }> = ({ s, t }) => {
  const dur = s.duration, cue = s.cue ?? {};
  switch (s.type) {
    case "hook": return <Hook t={t} dur={dur} cue={cue} clips={s.clips} glimpse={s.glimpse} />;
    case "case": return <Case t={t} dur={dur} cue={cue} source={s.source} />;
    case "line": return <Line t={t} dur={dur} cue={cue} />;
    case "study": return <Study t={t} dur={dur} cue={cue} figs={film.figs} causes={s.causes} />;
    case "before": return <Before t={t} dur={dur} cue={cue} />;
    case "turn": return <Turn t={t} dur={dur} cue={cue} still={s.still} />;
    case "tree": return <Tree t={t} dur={dur} cue={cue} />;
    case "split": return <Split t={t} dur={dur} cue={cue} figs={film.figs} />;
    case "proof1": return <Proof1 t={t} dur={dur} cue={cue} figs={film.figs} examples={s.examples} />;
    case "proof2": return <Proof2 t={t} dur={dur} cue={cue} figs={film.figs} />;
    case "hood": return <Hood t={t} dur={dur} nodes={s.nodes} code={s.code} stackAt={s.stackAt} layers={s.layers} egressAt={s.egressAt} />;
    case "recap": return <Recap t={t} dur={dur} lines={s.lines} />;
    case "close": return <Close t={t} dur={dur} cue={cue} />;
    case "site": return <SiteScene t={t} dur={dur} pages={s.pages} />;
    case "phone": return <PhoneScene t={t} dur={dur} s={s} />;
    case "screen": return <ScreenScene t={t} dur={dur} s={s} />;
  }
  return null;
};

/** One or more slots in sequence (s.parts), each with its own label, plus the scene's overlays. */
const ScreenScene: React.FC<{ t: number; dur: number; s: Scene }> = ({ t, dur, s }) => {
  const parts: (Slot & { from: number; to: number })[] = s.parts;
  const idx = parts.reduce((a, p, i) => (t >= p.from ? i : a), 0);
  const p = parts[idx];
  return (
    <AbsoluteFill>
      <Screen {...p} t={t - p.from} dur={p.to - p.from} enter={idx === 0 && !s.quick}>
        <Working t={t} items={s.working} />
      </Screen>
      {s.validator && <Validator t={t} at={s.validator.at} until={s.validator.until} text={s.validator.text} note={s.validator.note} />}
      {s.holdChip && <Chip text={s.holdChip.text} k={env(t, s.holdChip.at, dur + 1, 0.3, 0.1)} dot={C.hold} right x={250} y={80} />}
      {s.resetAt != null && <Reset t={t} at={s.resetAt} />}
    </AbsoluteFill>
  );
};

/** The Send to print validator's message, from manifest.yml, shown until the real Jira recording replaces it. */
const Validator: React.FC<{ t: number; at: number; until: number; text: string; note: string }> = ({ t, at, until, text, note }) => {
  const k = env(t, at, until, 0.35, 0.3);
  if (k <= 0) return null;
  return (
    <AbsoluteFill style={{ background: `rgba(29,27,22,${0.35 * k})` }}>
      <div style={{ position: "absolute", left: 420, top: 250, width: 1080, opacity: k, transform: `translateY(${(1 - k) * 16}px)`, background: C.raised, border: `3px solid ${C.ink}`, boxShadow: "16px 16px 0 rgba(29,27,22,.2)" }}>
        <div style={{ padding: "16px 26px", borderBottom: `2px solid ${C.ink}`, display: "flex", justifyContent: "space-between", fontFamily: F.sans, fontWeight: 700, fontSize: 32 }}>
          <span>LP-1 · Send to print</span><span style={{ color: C.hold }}>Blocked</span>
        </div>
        <div style={{ padding: "22px 26px", borderLeft: `10px solid ${C.hold}`, margin: 22, background: "#fbe9e7", fontFamily: F.sans, fontSize: 34, lineHeight: 1.35 }}>{text}</div>
        <div style={{ padding: "0 26px 20px", fontFamily: F.sans, fontSize: 26, color: C.quiet }}>{note}</div>
      </div>
    </AbsoluteFill>
  );
};

const PhoneScene: React.FC<{ t: number; dur: number; s: Scene }> = ({ t, dur, s }) => {
  const parts: (Slot & { from: number; to: number })[] = s.parts;
  const idx = parts.reduce((a, p, i) => (t >= p.from ? i : a), 0);
  const p = parts[idx];
  const steps: { at: number; text: string; tone?: string }[] = s.steps;
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <Phone t={t - p.from} src={p.src} css={p.css} play={p.play} x={250} y={36} h={800} zoom={p.cam} />
      <div style={{ position: "absolute", left: 790, top: 70, width: 300, opacity: ramp(t, 0.3, 0.4), transform: `rotate(${-3 + Math.sin(t * 0.5)}deg)` }}>
        <Img src={staticFile("sample-card.png")} style={{ width: 300, boxShadow: "10px 12px 0 rgba(29,27,22,.16)", border: `2px solid ${C.ink}` }} />
        <div style={{ fontFamily: F.sans, fontSize: 26, color: C.quiet, marginTop: 10 }}>{s.cardNote ?? "The printed Hartwell sample card"}</div>
      </div>
      <div style={{ position: "absolute", left: 1150, top: 90, width: 680 }}>
        {steps.map((st, i) => {
          const k = ramp(t, st.at, 0.35);
          return <div key={i} style={{ display: "flex", gap: 20, alignItems: "flex-start", marginBottom: 34, opacity: 0.18 * ramp(t, 0.2 + i * 0.1, 0.3) + 0.82 * k }}>
            <Sort text={String(i + 1)} size={40} />
            <div style={{ fontFamily: F.sans, fontSize: 34, lineHeight: 1.25, color: st.tone === "bad" ? C.hold : st.tone === "grey" ? C.quiet : C.ink, fontWeight: st.tone ? 700 : 500 }}>{st.text}</div>
          </div>;
        })}
      </div>
      <Chip text={p.chip} k={ramp(t, 0.3, 0.3)} dot={p.real ? C.release : C.cy} x={760} y={800} />
    </AbsoluteFill>
  );
};

const Close: React.FC<{ t: number; dur: number; cue: Record<string, number> }> = ({ t, dur, cue }) => {
  const end = cue.endAt;
  const card = ramp(t, end, 0.6, INOUT);
  const s = settle(t, cue.now, 0.35);
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <AbsoluteFill style={{ opacity: 1 - card, transform: `scale(${keys(t, [[0, 1.06], [end, 1.0]])})` }}>
        <div style={{ position: "absolute", left: 130, top: 120, width: 760, padding: "26px 30px", background: C.raised, border: `2px solid ${C.ink}`, fontFamily: F.sans, fontSize: 36, lineHeight: 1.4, opacity: ramp(t, 0.1, 0.4) }}>
          <div style={{ fontSize: 26, letterSpacing: "0.1em", textTransform: "uppercase", color: C.quiet, marginBottom: 10 }}>The note</div>
          …replacing roasted soy nuts with <span style={{ background: C.mark }}>roasted peanuts</span>…
        </div>
        <div style={{ position: "absolute", left: 1000, top: 150, fontFamily: F.serif, fontSize: 64, lineHeight: 1.05, width: 820, opacity: ramp(t, cue.now - 0.3, 0.4) }}>
          One person is asked,<br />before the label prints.
        </div>
        <Stick x={130} y={500} w={1560} h={170} t={t}>
          {["CONTAINS:", "WHEAT,", "MILK,", "SOY,"].map((w, i) => <Sort key={i} text={w} size={80} />)}
          <div style={{ transform: `translateY(${(1 - s) * -170}px)` }}><Sort text="PEANUT." size={80} face="#a6c4b8" /></div>
        </Stick>
      </AbsoluteFill>
      {t > end - 0.1 && (
        <AbsoluteFill style={{ opacity: card }}>
          <Paper t={t} tone="raised" />
          <div style={{ position: "absolute", left: 60, width: 860, top: 330, display: "flex", justifyContent: "center", transform: `scale(${1 + 0.02 * Math.sin((t - end) * 0.8)})` }}>
            <Wordmark size={118} k={ramp(t, end, 1.2, (x) => x)} />
          </div>
          <div style={{ position: "absolute", left: 60, width: 860, top: 480, textAlign: "center", ...PACKET, fontSize: 46, color: C.quiet, opacity: ramp(t, end + 0.6, 0.4) }}>for Jira</div>
          <div style={{ position: "absolute", left: 60, width: 860, top: 570, textAlign: "center", fontFamily: F.sans, fontSize: 36, lineHeight: 1.6, color: C.ink, opacity: ramp(t, end + 0.9, 0.4) }}>
            <div>may-contain.prashantthakur.dev</div>
            <div style={{ color: C.quiet }}>github.com/Prashant-thakur77/may-contain</div>
          </div>
          <SiteRoll t={t} at={end + 0.3} />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

type SitePage = { src: string; from: number; at: number; name: string; path: string };

/** The real website, one page per phrase: a contents list on the left, the page scrolling in a browser on the right. */
const SiteScene: React.FC<{ t: number; dur: number; pages: SitePage[] }> = ({ t, dur, pages }) => {
  const W = 1240, H = Math.round(W * 900 / 1440), X = 600, Y = 84, BAR = 46;
  const cur = pages.reduce((a, p, i) => (t >= p.at ? i : a), 0);
  const k = ramp(t, 0, 0.6, INOUT);
  const drift = keys(t, [[0, 1.0], [dur, 1.025]]);
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <div style={{ position: "absolute", left: 90, top: 120, width: 460, opacity: k }}>
        <div style={{ fontFamily: F.sans, fontSize: 26, letterSpacing: "0.1em", textTransform: "uppercase", color: C.quiet, marginBottom: 26 }}>The website</div>
        {pages.map((p, i) => {
          const on = i === cur, seen = i <= cur;
          const a = ramp(t, p.at - 0.1, 0.3);
          return (
            <div key={p.src} style={{ position: "relative", padding: "12px 0 12px 26px", borderTop: `1.5px solid ${C.rule}`, opacity: 0.35 + 0.65 * (seen ? 1 : 0) }}>
              <div style={{ position: "absolute", left: 0, top: 14, bottom: 14, width: 7, background: C.hold, transform: `scaleY(${on ? a : 0})`, transformOrigin: "top" }} />
              <div style={{ fontFamily: F.serif, fontSize: 36, lineHeight: 1.1, color: on ? C.ink : C.quiet }}>{p.name.split(":")[0]}</div>
              <div style={{ fontFamily: F.sans, fontSize: 24, lineHeight: 1.3, color: C.quiet, marginTop: 4 }}>{p.name.includes(":") ? p.name.split(":")[1].trim() : "May Contain, for Jira"}</div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: X, top: Y, width: W, opacity: k, transform: `translateY(${(1 - k) * 40}px) scale(${drift})`, transformOrigin: "50% 0%", border: `2px solid ${C.ink}`, background: C.raised, boxShadow: "0 18px 40px rgba(29,27,22,.16)" }}>
        <div style={{ height: BAR, display: "flex", alignItems: "center", gap: 10, padding: "0 16px", borderBottom: `2px solid ${C.ink}` }}>
          {[0, 1, 2].map((i) => <span key={i} style={{ width: 13, height: 13, borderRadius: 99, border: `2px solid ${C.ink}` }} />)}
          <span style={{ marginLeft: 14, fontFamily: F.sans, fontSize: 24, color: C.quiet }}>may-contain.prashantthakur.dev/<span style={{ color: C.ink }}>{pages[cur].path}</span></span>
        </div>
        <div style={{ position: "relative", width: W, height: H, overflow: "hidden" }}>
          {pages.map((p, i) => {
            const next = pages[i + 1]?.at ?? dur + 1;
            if (t < p.at - 0.05 || t > next + 0.4) return null;
            const a = i === 0 ? 1 : ramp(t, p.at, 0.3, INOUT);
            return (
              <div key={p.src} style={{ position: "absolute", inset: 0, opacity: a, transform: `translateY(${(1 - a) * 26}px)` }}>
                <Sequence from={Math.round(p.at * film.fps)} layout="none">
                  <OffthreadVideo src={staticFile(p.src)} muted startFrom={Math.round(p.from * film.fps)} style={{ width: W, height: H, display: "block" }} />
                </Sequence>
              </div>
            );
          })}
        </div>
      </div>
      <Chip text="The website · recorded 21 Dec 2026 · scripted scroll" k={ramp(t, 0.4, 0.4)} x={X + 20} y={Y + BAR + H - 70} />
    </AbsoluteFill>
  );
};

/** The real website scrolling in a browser frame on the end card: where to install and read the results. */
const SiteRoll: React.FC<{ t: number; at: number }> = ({ t, at }) => {
  const k = ramp(t, at, 0.7, INOUT), W = 880, H = Math.round(W * 900 / 1440), X = 980, Y = 190;
  return (
    <>
      <div style={{ position: "absolute", left: X, top: Y, width: W, opacity: k, transform: `translateY(${(1 - k) * 40}px)`, border: `2px solid ${C.ink}`, background: C.raised, boxShadow: "0 18px 40px rgba(29,27,22,.16)" }}>
        <div style={{ height: 46, display: "flex", alignItems: "center", gap: 10, padding: "0 16px", borderBottom: `2px solid ${C.ink}` }}>
          {[0, 1, 2].map((i) => <span key={i} style={{ width: 13, height: 13, borderRadius: 99, border: `2px solid ${C.ink}` }} />)}
          <span style={{ marginLeft: 14, fontFamily: F.sans, fontSize: 24, color: C.quiet }}>may-contain.prashantthakur.dev</span>
        </div>
        <div style={{ width: W, height: H, overflow: "hidden" }}>
          <Sequence from={Math.round(at * film.fps)} layout="none">
            <OffthreadVideo src={staticFile("site/home_scroll.mp4")} muted style={{ width: W, height: H, display: "block" }} />
          </Sequence>
        </div>
      </div>
      <Chip text="The website · recorded 21 Dec 2026 · scripted scroll" k={ramp(t, at + 0.5, 0.4)} x={X} y={Y + H + 46 + 26} />
    </>
  );
};

/** The signature transition, drawn over everything: the word in play is lifted off one surface and set on the next. */
const Lifts: React.FC<{ t: number }> = ({ t }) => (
  <>
    {film.lifts.map((l, i) => {
      if (t < l.at || t > l.at + l.dur + 0.25) return null;
      const u = (t - l.at) / l.dur;
      const p = liftPath(u, l.from, l.to);
      const fade = 1 - ramp(t, l.at + l.dur + 0.05, 0.2);
      return <div key={i} style={{ position: "absolute", left: p.x, top: p.y, transform: `translate(-50%, -50%) scale(${p.s})`, opacity: fade }}>
        <Sort text={l.word} size={64} lift={p.lift} tilt={p.tilt} />
      </div>;
    })}
  </>
);

export const Film: React.FC = () => {
  const fps = film.fps, f = useCurrentFrame(), st = starts(fps);
  const t = f / fps, total = totalFrames(fps) / fps;
  const idx = st.findIndex((a, i) => f >= a && (i === st.length - 1 || f < st[i + 1]));
  const cur = film.scenes[Math.max(0, idx)];
  return (
    <AbsoluteFill style={{ backgroundColor: C.paper }}>
      {film.scenes.map((s, i) => (
        <Sequence key={s.id} from={st[i]} durationInFrames={Math.round(s.duration * fps)} name={`${s.id} · ${s.type}`}>
          <SceneClock s={s} />
        </Sequence>
      ))}
      {cur?.type !== "hook" && <ColourBar t={t} progress={t / total} />}
      <AbsoluteFill style={{ pointerEvents: "none" }}><Lifts t={t} /></AbsoluteFill>
    </AbsoluteFill>
  );
};

const SceneClock: React.FC<{ s: Scene }> = ({ s }) => {
  const t = useCurrentFrame() / film.fps;
  return <Body s={s} t={t} />;
};

export { Kicker, SetLine, lerp };
