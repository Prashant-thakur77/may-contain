// Story scenes: the opening footage, the 2023 case in type, the line, the "before", the turn, the tree and the jam.
import React from "react";
import { AbsoluteFill, Freeze, OffthreadVideo, staticFile } from "remotion";
import { C, F, FPS, PACKET } from "./theme";
import { INOUT, LIFT, PRESS, countUp, env, keys, lerp, ramp, rand, settle } from "./anim";
import { Chip, Kicker, LooseSorts, Paper, SetLine, Sort, Stick, TypeOn } from "./world";

type Cue = Record<string, number>;

/** The tag mark from the logo: a chamfered hold tag with an eyelet and a red stub. */
export const TagMark: React.FC<{ size?: number; stub?: string }> = ({ size = 80, stub = C.hold }) => (
  <svg width={size} height={size * 0.62} viewBox="0 0 100 62">
    <path d="M14 2 H84 V60 H14 L2 48 V14 Z" fill={C.raised} stroke={C.ink} strokeWidth={3.5} />
    <circle cx={16} cy={31} r={5} fill="none" stroke={C.ink} strokeWidth={3} />
    <line x1={70} y1={4} x2={70} y2={58} stroke={C.ink} strokeWidth={2} strokeDasharray="4 4" />
    <rect x={72} y={4} width={10} height={54} fill={stub} />
  </svg>
);

export const Wordmark: React.FC<{ size?: number; k?: number; t?: number; color?: string }> = ({ size = 140, k = 1, color = C.ink }) => {
  const letters = "May Contain".split("");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.18 }}>
      <div style={{ opacity: ramp(k, 0, 0.3), transform: `rotate(${(1 - ramp(k, 0, 0.5)) * -18}deg)`, transformOrigin: "16% 50%" }}><TagMark size={size * 0.72} /></div>
      <div style={{ fontFamily: F.serif, fontSize: size, lineHeight: 0.9, letterSpacing: "-0.02em", color, whiteSpace: "pre" }}>
        {letters.map((ch, i) => {
          const q = ramp(k, 0.15 + i * 0.05, 0.25);
          return <span key={i} style={{ display: "inline-block", opacity: q, transform: `translateY(${(1 - q) * 14}px)` }}>{ch}</span>;
        })}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------- S01 hook
export const Hook: React.FC<{ t: number; dur: number; cue: Cue; clips: { src: string; at: number; from: number }[]; glimpse: { src: string; ft: number; css: [number, number]; box: [number, number, number, number] } }> = ({ t, dur, cue, clips, glimpse }) => {
  const idx = clips.reduce((a, c, i) => (t >= c.at ? i : a), 0);
  const c = clips[idx], next = clips[idx + 1];
  const local = t - c.at, len = (next ? next.at : dur) - c.at;
  const push = 1.04 + 0.07 * (local / len);
  const g0 = cue.glimpse;
  const gk = ramp(t, g0, 0.7);
  const word = ramp(t, cue.mc - 0.1, 1.0, (x) => x);
  // the glimpse: a strip of label stock feeds out of the press carrying the app's real hold panel
  const gw = 900, gh = (gw * glimpse.box[3]) / glimpse.box[2];
  const sc = gw / glimpse.box[2];
  return (
    <AbsoluteFill style={{ background: "#120f0b" }}>
      <AbsoluteFill style={{ transform: `scale(${push})`, filter: "sepia(.22) saturate(.86) contrast(1.06) brightness(.92)" }}>
        <OffthreadVideo key={c.src} src={staticFile(c.src)} muted startFrom={Math.round(c.from * FPS)} style={{ width: 1920, height: 1080 }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(10,8,5,.6))" }} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(10,8,5,.0) 40%, rgba(10,8,5,.55) 100%)" }} />
      <Chip text="Scenario footage" k={ramp(t, 0.3, 0.4)} dark dot={C.yl} />
      <div style={{ position: "absolute", left: 110, top: 590 }}>
        <div style={{ filter: "drop-shadow(0 6px 18px rgba(0,0,0,.5))" }}><Wordmark size={150} k={word} color="#fbf8f1" /></div>
        <div style={{ marginTop: 26, opacity: ramp(t, cue.jira - 0.1, 0.4), transform: `translateY(${(1 - ramp(t, cue.jira - 0.1, 0.4)) * 12}px)`,
          ...PACKET, fontSize: 50, color: C.mark, letterSpacing: "0.03em" }}>for Jira</div>
      </div>
      {t >= g0 && (
        <div style={{ position: "absolute", right: 110, top: 140, width: gw, height: gh * gk, overflow: "hidden", boxShadow: "0 30px 60px rgba(0,0,0,.5)",
          outline: `3px solid ${C.ink}`, background: "#fff" }}>
          <div style={{ position: "absolute", left: -glimpse.box[0] * sc, top: -glimpse.box[1] * sc + (gh * (gk - 1)), width: glimpse.css[0] * sc, height: glimpse.css[1] * sc }}>
            <Freeze frame={Math.round(glimpse.ft * FPS)}>
              <OffthreadVideo src={staticFile(glimpse.src)} muted style={{ width: glimpse.css[0] * sc, height: glimpse.css[1] * sc }} />
            </Freeze>
          </div>
        </div>
      )}
      {t >= g0 + 0.4 && <Chip text="App screens, demo data" k={ramp(t, g0 + 0.4, 0.3)} dot={C.cy} right x={110} y={150 + gh + 18} />}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------- S02 the case
const Envelope: React.FC<{ k: number; i: number }> = ({ k, i }) => (
  <div style={{ width: 92, height: 62, position: "relative", opacity: k, transform: `translateY(${(1 - k) * 40}px) rotate(${(rand(i + 4) - 0.5) * 10 * k}deg)` }}>
    <div style={{ position: "absolute", inset: 0, background: C.raised, border: `2.5px solid ${C.ink}`, boxShadow: "5px 6px 0 rgba(29,27,22,.12)" }} />
    <svg width={92} height={62} style={{ position: "absolute", inset: 0 }}><path d="M2 2 L46 36 L90 2" fill="none" stroke={C.ink} strokeWidth={2.5} /></svg>
  </div>
);

export const Case: React.FC<{ t: number; dur: number; cue: Cue; source: string }> = ({ t, dur, cue, source }) => {
  const enter = ramp(t, 0, 0.6);
  const liftAt = cue.peanuts;
  const lift = ramp(t, liftAt, 0.5);
  const fan = cue.eleven;
  const labelAt = cue.label;
  const dim = 1 - 0.25 * ramp(t, cue.died, 1.2, INOUT);
  const zoom = keys(t, [[0, 1.08], [liftAt + 0.6, 1.0], [dur, 0.96]]);
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <LooseSorts t={t} n={14} seed={7} opacity={0.16} />
      <AbsoluteFill style={{ transform: `scale(${zoom})`, opacity: dim }}>
        <div style={{ position: "absolute", left: 120, top: 92, opacity: enter, display: "flex", alignItems: "baseline", gap: 24 }}>
          <span style={{ fontFamily: F.dots, fontWeight: 800, fontSize: 64, letterSpacing: "0.06em", color: C.ink }}>2023</span>
          <span style={{ fontFamily: F.sans, fontSize: 36, color: C.quiet }}>a cookie supplier changes one ingredient</span>
        </div>
        {/* the note, as an illustration */}
        <div style={{ position: "absolute", left: 120, top: 220, width: 1260, padding: "40px 48px", background: C.raised, border: `2px solid ${C.ink}`,
          boxShadow: "12px 12px 0 rgba(29,27,22,.1)", opacity: enter, transform: `translateY(${(1 - enter) * 20}px)` }}>
          <div style={{ fontFamily: F.sans, fontSize: 26, letterSpacing: "0.1em", textTransform: "uppercase", color: C.quiet, marginBottom: 18 }}>Supplier's note · illustration</div>
          <div style={{ fontFamily: F.sans, fontSize: 42, lineHeight: 1.5, color: C.ink, whiteSpace: "nowrap" }}>
            <TypeOn text="…we are replacing roasted soy nuts with roasted " t={t} at={0.35} cps={44} />
            <span style={{ display: "inline-block", position: "relative", minWidth: 236 }}>
              <span style={{ opacity: t > liftAt - 0.6 ? 1 - lift : 0, background: C.mark }}>peanuts</span>
              {t > liftAt - 0.6 && (
                <span style={{ position: "absolute", left: 0, top: -4, transform: `translateY(${-lift * (16 + 4 * Math.sin(t * 1.3))}px) scale(${1 + 0.12 * lift})`, transformOrigin: "0 50%" }}>
                  <Sort text="peanuts" size={52} lift={ramp(t, liftAt, 0.3)} glow={0.15 * lift} tilt={Math.sin(lift * Math.PI) * 14} />
                </span>
              )}
            </span>
            <span style={{ opacity: ramp(t, liftAt - 0.4, 0.3) }}>…</span>
          </div>
        </div>
        {/* eleven envelopes fan out */}
        <div style={{ position: "absolute", left: 120, top: 560, display: "flex", gap: 22 }}>
          {Array.from({ length: 11 }).map((_, i) => <Envelope key={i} i={i} k={ramp(t, fan + i * 0.07, 0.45)} />)}
          <div style={{ marginLeft: 26, alignSelf: "center", fontFamily: F.dots, fontWeight: 800, fontSize: 64, color: C.ink, opacity: ramp(t, fan + 0.6, 0.4) }}>11</div>
        </div>
        <div style={{ position: "absolute", left: 120, top: 650, fontFamily: F.sans, fontSize: 32, color: C.quiet, opacity: ramp(t, fan + 0.8, 0.4) }}>people at the retailer got the email, the supplier’s lawyer says</div>
        {/* the label that never changed */}
        <div style={{ position: "absolute", left: 120, top: 760, opacity: ramp(t, labelAt, 0.5), transform: `translateY(${(1 - ramp(t, labelAt, 0.5)) * 14}px)` }}>
          <div style={{ fontFamily: F.sans, fontSize: 26, letterSpacing: "0.1em", textTransform: "uppercase", color: C.quiet, marginBottom: 10 }}>The label, unchanged</div>
          <div style={{ ...PACKET, fontSize: 72, color: C.ink, padding: "10px 26px", border: `5px solid ${C.ink}`, background: C.raised }}>Contains: wheat, milk, soy.</div>
        </div>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 1440, top: 232, width: 380, fontFamily: F.sans, fontSize: 26, lineHeight: 1.4, color: C.quiet, borderLeft: `3px solid ${C.ink}33`, paddingLeft: 20, opacity: ramp(t, cue.disputed - 0.4, 0.5) }}>{source}</div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------- S03 the line
export const Line: React.FC<{ t: number; dur: number; cue: Cue }> = ({ t, dur, cue }) => {
  const drift = keys(t, [[0, 1.0], [dur, 1.05]], (x) => x);
  const k2 = ramp(t, cue.nobody - 0.05, 0.5);
  return (
    <AbsoluteFill>
      <Paper t={t} tone="raised" />
      <AbsoluteFill style={{ transform: `scale(${drift})`, justifyContent: "center", paddingLeft: 200 }}>
        <div style={{ fontFamily: F.serif, fontSize: 150, lineHeight: 1.02, color: C.ink, letterSpacing: "-0.02em" }}>
          <SetLine text="Eleven people can be told." t={t} at={0.1} stagger={0.09} />
          <div style={{ opacity: k2, transform: `translateY(${(1 - k2) * 16}px)`, fontStyle: "italic", color: C.hold }}>And still nobody is asked.</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------- S05 before
export const Before: React.FC<{ t: number; dur: number; cue: Cue }> = ({ t, dur, cue }) => {
  const pull = keys(t, [[0, 1.08], [dur * 0.55, 1.0], [dur, 0.97]]);
  const cards = [
    { at: 0.4, x: 130, y: 300, title: "Inbox", body: <span>Re: item CAL-441<br />…roasted soy nuts with <b style={{ background: C.mark }}>roasted peanuts</b>…</span> },
    { at: cue.recipe, x: 720, y: 520, title: "Recipe sheet", body: <Grid /> },
    { at: cue.printer, x: 1310, y: 280, title: "Label file, printer", body: <span style={{ ...PACKET, fontSize: 36, whiteSpace: "nowrap" }}>Contains: wheat, milk, soy.</span> },
  ];
  const tryAt = cue.nothing;
  const clock = ramp(t, cue.monday - 0.3, Math.max(0.5, dur - cue.monday));
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <AbsoluteFill style={{ transform: `scale(${pull})`, transformOrigin: "50% 45%" }}>
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          {[[cards[0], cards[1]], [cards[1], cards[2]]].map(([a, b], i) => {
            const k = ramp(t, tryAt + i * 0.25, 0.7);
            const x1 = a.x + 240, y1 = a.y + 200, x2 = b.x + 240, y2 = b.y + 30;
            const mx = lerp(x1, x2, 0.42 * k), my = lerp(y1, y2, 0.42 * k);
            const mx2 = lerp(x2, x1, 0.38 * k), my2 = lerp(y2, y1, 0.38 * k);
            return <g key={i} stroke={C.hold} strokeWidth={4} strokeDasharray="10 12" opacity={k}>
              <line x1={x1} y1={y1} x2={mx} y2={my} /><line x1={x2} y1={y2} x2={mx2} y2={my2} />
            </g>;
          })}
        </svg>
        {cards.map((c, i) => (
          <div key={`o${i}`} style={{ position: "absolute", left: c.x, top: c.y, width: 480, height: 190, border: `2.5px dashed ${C.ink}44`,
            opacity: ramp(t, 0.1 + i * 0.12, 0.4) * (1 - ramp(t, c.at, 0.3)), transform: `rotate(${(i - 1) * 1.4}deg)` }} />
        ))}
        {cards.map((c, i) => {
          const k = ramp(t, c.at - 0.2, 0.5);
          return <div key={i} style={{ position: "absolute", left: c.x, top: c.y + Math.sin(t * 0.7 + i) * 6, width: 480, background: C.raised, border: `2.5px solid ${C.ink}`,
            boxShadow: "10px 10px 0 rgba(29,27,22,.12)", opacity: k, transform: `translateY(${(1 - k) * 16}px) rotate(${(i - 1) * 1.4}deg)` }}>
            <div style={{ padding: "12px 20px", borderBottom: `2px solid ${C.ink}`, fontFamily: F.sans, fontWeight: 700, fontSize: 30, letterSpacing: "0.06em", textTransform: "uppercase" }}>{c.title}</div>
            <div style={{ padding: "18px 20px 22px", fontFamily: F.sans, fontSize: 32, lineHeight: 1.35, color: C.ink, minHeight: 110 }}>{c.body}</div>
          </div>;
        })}
      </AbsoluteFill>
      <div style={{ position: "absolute", right: 120, bottom: 200, textAlign: "right", opacity: ramp(t, cue.monday - 0.3, 0.4) }}>
        <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 28, letterSpacing: "0.1em", color: C.quiet }}>PRINT RUN</div>
        <div style={{ fontFamily: F.dots, fontWeight: 800, fontSize: 84, letterSpacing: "0.06em", color: C.ink }}>MON 06:{String(Math.min(59, Math.floor(lerp(0, 0, clock)))).padStart(2, "0")}</div>
        <div style={{ height: 8, width: 420, marginLeft: "auto", background: `${C.ink}22` }}><div style={{ height: 8, width: 420 * clock, background: C.ink }} /></div>
      </div>
    </AbsoluteFill>
  );
};

const Grid: React.FC = () => (
  <div style={{ display: "grid", gridTemplateColumns: "1fr 90px", fontSize: 28, border: `1.5px solid ${C.ink}66` }}>
    {[["Enriched wheat flour", "31%"], ["Rolled oats", "18%"], ["Roasted soy nuts", "9%"], ["Cane sugar", "14%"]].map(([a, b], i) => (
      <React.Fragment key={i}>
        <div style={{ padding: "4px 10px", borderBottom: `1.5px solid ${C.ink}33`, background: i === 2 ? C.mark : undefined }}>{a}</div>
        <div style={{ padding: "4px 10px", borderBottom: `1.5px solid ${C.ink}33`, borderLeft: `1.5px solid ${C.ink}33`, fontFamily: F.dots, fontWeight: 700 }}>{b}</div>
      </React.Fragment>
    ))}
  </div>
);

// ---------------------------------------------------------------------------------------------- S06 the turn
export const Turn: React.FC<{ t: number; dur: number; cue: Cue; still: { src: string; ft: number; css: [number, number] } }> = ({ t, dur, cue, still }) => {
  const k = ramp(t, 0.1, 0.6);
  const rise = ramp(t, 1.5, 0.9, INOUT);
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <div style={{ position: "absolute", left: 120, top: 120, width: 1300, opacity: k }}>
        <Kicker text="A demo company" k={k} x={0} y={0} />
        <div style={{ position: "absolute", top: 50, fontFamily: F.serif, fontSize: 120, lineHeight: 0.95, whiteSpace: "nowrap", color: C.ink }}>
          <SetLine text="Hartwell Bakehouse" t={t} at={0.3} stagger={0.08} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 120, top: 300, opacity: ramp(t, 1.0, 0.4) * (1 - ramp(t, dur - 1.0, 0.3)), fontFamily: F.sans, fontSize: 32, color: C.quiet, maxWidth: 1180, lineHeight: 1.35 }}>
        A fictional bakery. Every app screen from here is May Contain’s own interface, running on demo data.
      </div>
      <div style={{ position: "absolute", left: 160, top: 470 + (1 - rise) * 560, width: 1600, height: 420, overflow: "hidden", outline: `3px solid ${C.ink}`,
        boxShadow: "14px 14px 0 rgba(29,27,22,.14)", background: "#fff", opacity: rise > 0 ? 1 : 0, transform: `rotate(${(1 - rise) * 2}deg)` }}>
        <Freeze frame={Math.round(still.ft * FPS)}>
          <OffthreadVideo src={staticFile(still.src)} muted style={{ width: 1600, height: (1600 * still.css[1]) / still.css[0] }} />
        </Freeze>
      </div>
      <div style={{ position: "absolute", right: 120, top: 150, opacity: ramp(t, cue.jira - 0.2, 0.4) }}><Wordmark size={84} k={ramp(t, cue.jira - 0.4, 1.0, (x) => x)} /></div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------- S08 tree, stick and jam
const Plate: React.FC<{ k: number; z: number; title: string; sub: string; ink: string; x: number; y: number; w?: number; strike?: string }> = ({ k, z, title, sub, ink, x, y, w = 560, strike }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, opacity: k, transform: `translateZ(${z}px) translateY(${(1 - k) * 60}px) rotateX(${(1 - k) * -40}deg)`, transformOrigin: "50% 100%" }}>
    <div style={{ background: C.raised, border: `3px solid ${C.ink}`, boxShadow: `0 10px 0 ${ink}, 0 13px 0 ${C.ink}, 14px 24px 30px rgba(29,27,22,.22)`, padding: "16px 22px 18px" }}>
      <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 26, letterSpacing: "0.1em", textTransform: "uppercase", color: ink }}>{sub}</div>
      {strike && <div style={{ fontFamily: F.sans, fontSize: 34, color: C.quiet, textDecoration: "line-through", textDecorationColor: C.hold, textDecorationThickness: 3 }}>{strike}</div>}
      <div style={{ fontFamily: F.sans, fontWeight: 650, fontSize: 40, lineHeight: 1.15, color: C.ink }}>{title}</div>
    </div>
  </div>
);

export const Tree: React.FC<{ t: number; dur: number; cue: Cue }> = ({ t, dur, cue }) => {
  const stickAt = cue.wheat - 0.6;
  const toStick = ramp(t, stickAt, 0.8, INOUT);
  const rotY = lerp(-14, -4, ramp(t, 0, dur)), rotX = 26;
  const jam = cue.peanut;
  const shake = Math.max(0, 1 - Math.abs(t - (jam + 0.25)) / 0.45) * ramp(t, jam + 0.1, 0.05);
  const gateShut = jam + 0.9;
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <AbsoluteFill style={{ perspective: 1600, opacity: 1 - toStick }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080, transformStyle: "preserve-3d", transform: `rotateX(${rotX}deg) rotateY(${rotY}deg) translateY(40px) scale(${1 - toStick * 0.2})` }}>
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            {[[643, 235, 717, 235, cue.ingredient], [1213, 215, 1287, 170, cue.harvest], [1213, 250, 1287, 400, cue.honey], [1287, 190, 1000, 587, cue.contains], [1400, 468, 1200, 587, cue.contains]].map(([x1, y1, x2, y2, a], i) => {
              const k = ramp(t, a, 0.5);
              return <line key={i} x1={x1} y1={y1} x2={lerp(x1, x2, k)} y2={lerp(y1, y2, k)} stroke={C.ink} strokeWidth={3} strokeDasharray="2 8" strokeLinecap="round" />;
            })}
          </svg>
          <Plate k={ramp(t, 0.1, 0.5)} z={0} sub="Supplier · Assets" title="Calder, item CAL-441" ink={C.cy} x={130} y={170} w={510} />
          <Plate k={ramp(t, cue.ingredient - 0.2, 0.5)} z={0} sub="Ingredient" strike="Roasted soy nuts" title="Roasted peanuts" ink={C.mg} x={720} y={150} w={490} />
          <Plate k={ramp(t, cue.harvest - 0.2, 0.5)} z={120} sub="Recipe · label v3 · LP-1" title="Harvest Crunch Cookies" ink={C.yl} x={1290} y={100} w={500} />
          <Plate k={ramp(t, cue.honey - 0.2, 0.5)} z={120} sub="Recipe · label v2 · LP-2" title="Honey Oat Bars" ink={C.yl} x={1290} y={340} w={500} />
          <Plate k={ramp(t, cue.contains - 0.2, 0.5)} z={0} sub="Contains line on the current label" title="CONTAINS: WHEAT, MILK, SOY." ink={C.ink} x={560} y={590} w={720} />
        </div>
      </AbsoluteFill>
      {/* the composing stick: WHEAT, MILK, SOY set; PEANUT arrives and there is no slot */}
      {t > stickAt && (
        <AbsoluteFill style={{ opacity: toStick }}>
          <Kicker text="The Contains line on the current label" k={toStick} x={240} y={250} />
          <Stick x={240} y={380} w={1140} h={170} t={t} shake={shake}>
            {[["CONTAINS:", stickAt + 0.2], ["WHEAT,", cue.wheat], ["MILK,", cue.milk], ["SOY.", cue.soy]].map(([w, a], i) => {
              const s = settle(t, a as number, 0.32);
              return <div key={i} style={{ transform: `translateY(${(1 - s) * -160}px)`, opacity: ramp(t, (a as number) - 0.05, 0.08) }}><Sort text={w as string} size={78} /></div>;
            })}
          </Stick>
          {(() => {
            const a = jam - 0.55;
            const x = keys(t, [[a, 1760], [jam, 1418], [jam + 0.12, 1432], [jam + 0.5, 1424]], PRESS);
            const y = keys(t, [[a, 160], [jam, 452]], PRESS);
            const rot = keys(t, [[jam, 0], [jam + 0.15, -9], [jam + 0.6, -6]]);
            return t > a ? <div style={{ position: "absolute", left: x, top: y }}><Sort text="PEANUT" size={78} lift={1 - ramp(t, jam - 0.1, 0.2)} rot={rot} glow={ramp(t, jam, 0.3) * 0.8} /></div> : null;
          })()}
          <div style={{ position: "absolute", left: 1400, top: 575, opacity: ramp(t, jam + 0.3, 0.3), fontFamily: F.sans, fontWeight: 700, fontSize: 34, color: C.hold, letterSpacing: "0.06em" }}>NO SLOT FOR PEANUT</div>
          <Gate t={t} stopAt={gateShut} y={690} />
          <GateSign t={t} at={gateShut + 0.1} y={640} />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

/** Print jobs moving towards the Jira step they all pass through, Send to print. At stopAt the gate shuts with LP-1
    at the front: jobs already through carry on, LP-1 and LP-2 wait. At runAgainAt it opens and LP-1 goes through. */
export const Gate: React.FC<{ t: number; stopAt: number; y: number; runAgainAt?: number; line?: string }> = ({ t, stopAt, y, runAgainAt, line = "CONTAINS: WHEAT, MILK, SOY." }) => {
  const speed = 300, pitch = 640, w = 600, gateX = 1380;
  const open = runAgainAt !== undefined && t > runAgainAt;
  const run = runAgainAt !== undefined && t > runAgainAt ? (t - runAgainAt) * speed * ramp(t, runAgainAt, 0.6, LIFT) : 0;
  // job 0 is LP-1, 1 is LP-2 behind it; negative jobs went through before
  const front = gateX - 26 - w;
  const shut = open ? 1 - ramp(t, runAgainAt as number, 0.3) : ramp(t, stopAt - 0.12, 0.14, PRESS);
  return (
    <div style={{ position: "absolute", left: 0, top: y, width: 1920, height: 200, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, top: 176, width: 1920, height: 4, background: `${C.ink}55` }} />
      {[-2, -1, 0, 1, 2].map((n) => {
        const before = n < 0;
        const x = front - n * pitch + (before ? (t - stopAt) * speed : Math.min(0, t - stopAt) * speed + run);
        if (x > 1920 || x < -w) return null;
        const job = n === 0 ? ["LP-1", "HARVEST CRUNCH COOKIES"] : n === 1 ? ["LP-2", "HONEY OAT BARS"] : null;
        return (
          <div key={n} style={{ position: "absolute", left: x, top: 34, width: w, height: 140, background: C.raised, border: `2.5px solid ${C.ink}`, padding: "14px 22px", boxSizing: "border-box", opacity: job ? 1 : 0.55 }}>
            {job ? (<>
              <div style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 26, letterSpacing: "0.08em", color: C.quiet, whiteSpace: "nowrap" }}>
                <span style={{ fontFamily: F.dots, fontWeight: 800, color: C.ink, marginRight: 16 }}>{job[0]}</span>{job[1]}
              </div>
              <div style={{ ...PACKET, fontSize: line.length > 30 && n === 0 ? 37 : 48, color: C.ink, marginTop: 10, whiteSpace: "nowrap" }}>{n === 0 ? line : "CONTAINS: WHEAT, MILK, SOY."}</div>
            </>) : [0.5, 0.85, 0.7].map((q, i) => <div key={i} style={{ width: `${q * 100}%`, height: 14, marginTop: i ? 18 : 12, background: `${C.ink}2e` }} />)}
          </div>
        );
      })}
      <div style={{ position: "absolute", left: gateX, top: 0, width: 18, height: 200, background: C.ink }} />
      <div style={{ position: "absolute", left: gateX + 2, top: 0, width: 14, height: 176 * shut, background: C.hold }} />
    </div>
  );
};

/** What the Jira step says right now, above the gate. */
const GateSign: React.FC<{ t: number; at: number; y: number; allowed?: boolean }> = ({ t, at, y, allowed }) => (
  <div style={{ position: "absolute", right: 120, top: y, textAlign: "right", opacity: ramp(t, at, 0.25), fontFamily: F.sans, fontWeight: 700, fontSize: 32, color: C.ink, whiteSpace: "nowrap" }}>
    Send to print, in Jira: <span style={{ color: allowed ? C.release : C.hold }}>{allowed ? "allowed" : "blocked"}</span>
  </div>
);

/** S11's tail: the line is reset with PEANUT, the gate opens and LP-1 goes through. */
export const Reset: React.FC<{ t: number; at: number }> = ({ t, at }) => {
  const k = ramp(t, at, 0.5);
  if (k <= 0) return null;
  const s = settle(t, at + 0.5, 0.35);
  return (
    <AbsoluteFill style={{ opacity: k }}>
      <Paper t={t} />
      <Kicker text="Label v4 · the line is reset" k={k} x={240} y={250} />
      <Stick x={240} y={380} w={1440} h={170} t={t}>
        {["CONTAINS:", "WHEAT,", "MILK,", "SOY,"].map((w, i) => <Sort key={i} text={w} size={78} />)}
        <div style={{ transform: `translateY(${(1 - s) * -170}px)` }}><Sort text="PEANUT." size={78} face="#a6c4b8" /></div>
      </Stick>
      <Gate t={t} stopAt={at - 4} runAgainAt={at + 0.9} y={690} line="CONTAINS: WHEAT, MILK, SOY, PEANUT." />
      <GateSign t={t} at={at + 1.0} y={640} allowed />
    </AbsoluteFill>
  );
};

export const fmt = countUp;
export { LIFT };
