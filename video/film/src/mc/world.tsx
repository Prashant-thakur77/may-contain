// The film's world: proof paper, lead type sorts, a composing stick, crop marks and the CMYK colour bar.
import React from "react";
import { AbsoluteFill } from "remotion";
import { C, F, PACKET } from "./theme";
import { PRESS, env, lerp, ramp, rand } from "./anim";

/** Proof paper: warm stock, a faint halftone, grain, crop marks; it drifts so nothing is ever still. */
export const Paper: React.FC<{ t: number; tone?: "paper" | "inset" | "raised"; marks?: boolean; drift?: number }> = ({ t, tone = "paper", marks = true, drift = 1 }) => {
  const bg = tone === "inset" ? C.inset : tone === "raised" ? C.raised : C.paper;
  const dx = Math.sin(t * 0.21) * 14 * drift, dy = Math.cos(t * 0.17) * 10 * drift;
  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
      <AbsoluteFill style={{
        backgroundImage: `radial-gradient(${C.ink}10 1.4px, transparent 1.6px)`, backgroundSize: "14px 14px",
        backgroundPosition: `${dx}px ${dy}px`, transform: "rotate(45deg) scale(1.6)", opacity: 0.55,
      }} />
      <AbsoluteFill style={{
        backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.11 0 0 0 0 0.1 0 0 0 0 0.08 0 0 0 .09 0'/></filter><rect width='240' height='240' filter='url(%23n)'/></svg>\")",
        backgroundPosition: `${Math.floor(t * 9) * 37}px ${Math.floor(t * 9) * 53}px`, mixBlendMode: "multiply",
      }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(60,45,20,.13))" }} />
      {marks && <CropMarks />}
    </AbsoluteFill>
  );
};

export const CropMarks: React.FC<{ inset?: number; color?: string }> = ({ inset = 44, color = C.ink }) => {
  const L = 34;
  const at = [[inset, inset, 1, 1], [1920 - inset, inset, -1, 1], [inset, 1080 - inset, 1, -1], [1920 - inset, 1080 - inset, -1, -1]];
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: 0.45 }}>
      {at.map(([x, y, sx, sy], i) => (
        <g key={i} stroke={color} strokeWidth={1.5}>
          <line x1={x - sx * 10} y1={y} x2={x + sx * L} y2={y} />
          <line x1={x} y1={y - sy * 10} x2={x} y2={y + sy * L} />
        </g>
      ))}
    </svg>
  );
};

/** The CMYK colour bar along the top: it ticks along like a progress line through the whole film. */
export const ColourBar: React.FC<{ t: number; progress: number; label?: string }> = ({ t, progress, label }) => {
  const sw = [C.cy, C.mg, C.yl, C.ink, C.cy, C.mg, C.yl, C.ink, C.hold, C.release];
  const n = 48, w = 1920 / n;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 14, display: "flex", opacity: 0.9 }}>
      {Array.from({ length: n }).map((_, i) => {
        const on = i / n < progress;
        const c = sw[i % 8];
        return <div key={i} style={{ width: w, height: 14, background: on ? c : `${C.ink}14`, opacity: on ? 0.85 + 0.15 * Math.sin(t * 3 + i) : 1 }} />;
      })}
      {label && <div style={{ position: "absolute", right: 60, top: 22, fontFamily: F.dots, fontWeight: 800, fontSize: 26, letterSpacing: "0.08em", color: C.ink }}>{label}</div>}
    </div>
  );
};

/** A provenance chip: what the viewer is looking at (scenario footage, app screens with demo data, real time). */
export const Chip: React.FC<{ text: string; k: number; dot?: string; x?: number; y?: number; dark?: boolean; right?: boolean }> = ({ text, k, dot = C.release, x = 64, y = 40, dark, right }) => (
  <div style={{
    position: "absolute", [right ? "right" : "left"]: x, top: y, opacity: k, transform: `translateY(${(1 - k) * 12}px)`,
    display: "flex", alignItems: "center", gap: 12, padding: "9px 18px 8px", background: dark ? "rgba(20,18,14,.72)" : C.raised,
    border: `2px solid ${dark ? "rgba(255,255,255,.35)" : C.ink}`, color: dark ? "#fbf8f1" : C.ink,
    fontFamily: F.sans, fontWeight: 650, fontSize: 26, letterSpacing: "0.04em", textTransform: "uppercase", whiteSpace: "nowrap",
  } as React.CSSProperties}>
    <span style={{ width: 12, height: 12, borderRadius: 999, background: dot }} />{text}
  </div>
);

/** A small caps kicker line above a heading. */
export const Kicker: React.FC<{ text: string; k: number; x: number; y: number; color?: string }> = ({ text, k, x, y, color = C.quiet }) => (
  <div style={{ position: "absolute", left: x, top: y, opacity: k, transform: `translateY(${(1 - k) * 12}px)`, fontFamily: F.sans, fontWeight: 700,
    fontSize: 28, letterSpacing: "0.12em", textTransform: "uppercase", color }}>{text}</div>
);

/** One lead type sort (or a word slug): a block with height, its face readable, a nick on the side, and a shadow
 *  that grows as it is lifted. `lift` 0 sits on the surface, 1 is held about a sort's height above it. */
export const Sort: React.FC<{
  text: string; size?: number; lift?: number; rot?: number; tilt?: number; face?: string; ink?: string; glow?: number;
  style?: React.CSSProperties; serif?: boolean; pad?: number; dim?: number;
}> = ({ text, size = 64, lift = 0, rot = 0, tilt = 0, face = C.lead, ink = C.ink, glow = 0, style, serif, pad, dim = 1 }) => {
  const depth = Math.round(size * 0.22);
  const sh = 4 + lift * size * 0.9;
  return (
    <div style={{ position: "relative", display: "inline-block", ...style }}>
      <div style={{
        position: "absolute", left: "8%", right: "8%", bottom: -depth * 0.3 - lift * size * 0.55, height: size * 0.5,
        background: "rgba(40,30,15,.55)", filter: `blur(${4 + lift * 22}px)`, opacity: 0.55 - lift * 0.3, borderRadius: 999,
      }} />
      <div style={{
        position: "relative", transform: `translateY(${-lift * size * 0.85}px) rotate(${rot}deg) perspective(900px) rotateX(${tilt}deg)`,
        padding: `${size * 0.1}px ${pad ?? size * 0.16}px ${size * 0.06}px`, background: `linear-gradient(180deg, #b9b5ad 0%, ${face} 38%, #77736b 100%)`,
        boxShadow: `0 ${depth}px 0 ${C.leadDark}, 0 ${depth + 2}px 0 #2f2c27, inset 0 2px 0 rgba(255,255,255,.55), inset 0 -3px 0 rgba(0,0,0,.18), 0 ${sh}px ${sh * 1.4}px rgba(40,30,15,${0.18 + lift * 0.2})${glow ? `, 0 0 ${30 * glow}px ${C.hold}` : ""}`,
        borderRadius: 3, filter: dim < 1 ? `saturate(${dim}) brightness(${0.85 + 0.15 * dim})` : undefined,
      }}>
        <span style={{
          display: "block", whiteSpace: "nowrap", lineHeight: 1, fontSize: size, color: ink,
          ...(serif ? { fontFamily: F.serif } : PACKET), textShadow: "0 1px 0 rgba(255,255,255,.45), 0 -1px 0 rgba(0,0,0,.25)",
        }}>{text}</span>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: -depth * 0.55, height: 3, background: "rgba(0,0,0,.35)" }} />
      </div>
    </div>
  );
};

/** The signature move as a pure function of time: a sort lifted off one surface, whipped across, set on the next.
 *  0..0.28 rise, 0.28..0.7 whip on an arc, 0.7..1 drop and settle. Returns centre, scale, lift and tilt. */
export const liftPath = (u: number, from: [number, number, number], to: [number, number, number]) => {
  const k = Math.max(0, Math.min(1, u));
  const rise = ramp(k, 0, 0.28), whip = ramp(k, 0.28, 0.42, (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)), drop = ramp(k, 0.7, 0.3);
  const x = lerp(from[0], to[0], whip), y = lerp(from[1], to[1], whip) - Math.sin(whip * Math.PI) * 120;
  const s = lerp(from[2], to[2], whip) * (1 + 0.18 * rise * (1 - drop));
  const lift = rise * (1 - drop);
  const tilt = Math.sin(whip * Math.PI) * 18;
  return { x, y, s, lift, tilt, landed: k >= 0.98 };
};

/** A composing stick: a steel tray that holds a line of sorts against its knee. */
export const Stick: React.FC<{ x: number; y: number; w: number; h?: number; children?: React.ReactNode; shake?: number; t: number }> = ({ x, y, w, h = 150, children, shake = 0, t }) => {
  const sx = shake ? Math.sin(t * 70) * 7 * shake : 0, sr = shake ? Math.sin(t * 53) * 0.6 * shake : 0;
  return (
    <div style={{ position: "absolute", left: x + sx, top: y, width: w, height: h, transform: `rotate(${sr}deg)` }}>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 26, background: "linear-gradient(180deg,#d9d6cf,#8e8a83 60%,#5d5953)", boxShadow: "0 10px 24px rgba(40,30,15,.28)" }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: 26, bottom: 0, background: "linear-gradient(90deg,#e1ded7,#97938b)", boxShadow: "inset -2px 0 0 rgba(0,0,0,.2)" }} />
      <div style={{ position: "absolute", right: 0, top: h * 0.25, width: 22, bottom: 0, background: "linear-gradient(90deg,#97938b,#d7d3cc)" }} />
      <div style={{ position: "absolute", left: 34, right: 30, bottom: 26, display: "flex", alignItems: "flex-end", gap: 6 }}>{children}</div>
    </div>
  );
};

/** Hairline rule that draws on. */
export const Rule: React.FC<{ x: number; y: number; w: number; k: number; heavy?: boolean; color?: string }> = ({ x, y, w, k, heavy, color = C.ink }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w * k, height: heavy ? 6 : 2, background: color }} />
);

/** Words that set one after another like type being composed (12 px rise and fade, 50 ms stagger per word). */
export const SetLine: React.FC<{ text: string; t: number; at: number; style?: React.CSSProperties; stagger?: number; accent?: Record<string, string> }> = ({ text, t, at, style, stagger = 0.05, accent = {} }) => {
  const words = text.split(" ");
  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: "0.24em", ...style }}>
      {words.map((w, i) => {
        const k = ramp(t, at + i * stagger, 0.32);
        const key = w.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
        return <span key={i} style={{ display: "inline-block", opacity: k, transform: `translateY(${(1 - k) * 12}px)`, color: accent[key] }}>{w}</span>;
      })}
    </div>
  );
};

/** A lettered line set character by character (packet voice), 30 ms stagger. */
export const TypeOn: React.FC<{ text: string; t: number; at: number; cps?: number; style?: React.CSSProperties; caret?: boolean }> = ({ text, t, at, cps = 33, style, caret }) => {
  const n = Math.max(0, Math.min(text.length, Math.floor((t - at) * cps)));
  const on = caret && t > at && n < text.length;
  return <span style={style}>{text.slice(0, n)}<span style={{ opacity: on ? (Math.floor(t * 4) % 2 ? 1 : 0.2) : 0 }}>▌</span></span>;
};

/** Small particle field of loose sorts drifting in the background (the type case on the bench). */
export const LooseSorts: React.FC<{ t: number; n?: number; seed?: number; opacity?: number }> = ({ t, n = 18, seed = 3, opacity = 0.22 }) => {
  const letters = "ABCDEFGHIKLMNOPRSTUWY&";
  return (
    <AbsoluteFill style={{ opacity }}>
      {Array.from({ length: n }).map((_, i) => {
        const r1 = rand(seed * 100 + i), r2 = rand(seed * 200 + i), r3 = rand(seed * 300 + i);
        const x = r1 * 1920 + Math.sin(t * 0.3 + i) * 18, y = r2 * 1080 + Math.cos(t * 0.25 + i * 2) * 14;
        return <div key={i} style={{ position: "absolute", left: x, top: y, transform: `rotate(${(r3 - 0.5) * 50 + t * (r3 - 0.5) * 6}deg)` }}>
          <Sort text={letters[i % letters.length]} size={28 + r3 * 26} />
        </div>;
      })}
    </AbsoluteFill>
  );
};

export const fadeIn = (t: number, a = 0, d = 0.5) => ramp(t, a, d, PRESS);
export { env };
