// The real product on screen. Each Jira or phone slot plays the owner's recording from video/captures/ when it
// exists, otherwise the app's own React screens captured from the UI harness with demo data, labelled as such.
// A virtual camera pushes in on what the voice names; footage time is remapped so the action lands on the word.
import React from "react";
import { AbsoluteFill, Freeze, OffthreadVideo, staticFile } from "remotion";
import { C, F, FPS } from "./theme";
import { PRESS, env, keys, ramp } from "./anim";
import { Chip, Paper } from "./world";

export type Ring = { at: number; dur: number; box: [number, number, number, number] };
export type Slot = {
  src: string; css: [number, number];
  play: [number, number][];                 // [scene s, footage s]
  cam: [number, number, number, number][];  // [scene s, centre x, centre y, zoom] in footage px; zoom 1 fits the window
  rings?: Ring[];
  chip: string; real: boolean; slot: string;
};

export const WIN = { x: 222, y: 50, w: 1476, h: 830.25 };

export const project = (css: [number, number], cx: number, cy: number, z: number, px: number, py: number, win = WIN) => {
  const s = (win.w / css[0]) * z, hw = win.w / 2 / s, hh = win.h / 2 / s;
  const fx = Math.min(css[0] - hw, Math.max(hw, cx)), fy = Math.min(css[1] - hh, Math.max(hh, cy));
  return { x: win.x + win.w / 2 + (px - fx) * s, y: win.y + win.h / 2 + (py - fy) * s, s };
};

const Footage: React.FC<{ src: string; css: [number, number]; vt: number }> = ({ src, css, vt }) => (
  <Freeze frame={Math.max(0, Math.round(vt * FPS))}>
    <OffthreadVideo src={staticFile(src)} muted style={{ width: css[0], height: css[1], display: "block" }} />
  </Freeze>
);

/** A desktop slot in a window on proof paper. */
export const Screen: React.FC<Slot & { t: number; dur: number; enter?: boolean; children?: React.ReactNode; dimBg?: boolean }> = (p) => {
  const { t, src, css, play, cam, rings, chip, children } = p;
  const vt = keys(t, play, (x) => x);
  const cx = keys(t, cam.map((k) => [k[0], k[1]] as [number, number])) + 4 * Math.sin(t * 0.62);
  const cy = keys(t, cam.map((k) => [k[0], k[2]] as [number, number])) + 3 * Math.cos(t * 0.47);
  const z = keys(t, cam.map((k) => [k[0], k[3]] as [number, number])) * (1 + 0.008 * Math.sin(t * 0.38));
  const s = (WIN.w / css[0]) * z, hw = WIN.w / 2 / s, hh = WIN.h / 2 / s;
  const fx = Math.min(css[0] - hw, Math.max(hw, cx)), fy = Math.min(css[1] - hh, Math.max(hh, cy));
  const tx = WIN.w / 2 - fx * s, ty = WIN.h / 2 - fy * s;
  const enter = p.enter === false ? 1 : ramp(t, 0, 0.5);
  return (
    <AbsoluteFill>
      <Paper t={t} tone="inset" />
      <div style={{
        position: "absolute", left: WIN.x, top: WIN.y + (1 - enter) * 30, width: WIN.w, height: WIN.h, overflow: "hidden", opacity: Math.min(1, enter * 1.5),
        outline: `3px solid ${C.ink}`, boxShadow: "14px 14px 0 rgba(29,27,22,.14)", background: "#fff",
      }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: css[0], height: css[1], transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${s})` }}>
          <Footage src={src} css={css} vt={vt} />
          {(rings ?? []).map((r, i) => {
            const k = env(t, r.at, r.at + r.dur, 0.25, 0.25);
            if (k <= 0) return null;
            const g = 6 / z;
            return <div key={i} style={{
              position: "absolute", left: r.box[0] - g, top: r.box[1] - g, width: r.box[2] + 2 * g, height: r.box[3] + 2 * g,
              border: `${Math.max(2, 4 / z)}px solid ${C.cy}`, opacity: k, transform: `scale(${1 + (1 - ramp(t, r.at, 0.3)) * 0.05})`,
              boxShadow: `0 0 0 4000px rgba(29,27,22,${0.22 * k})`,
            }} />;
          })}
        </div>
      </div>
      {children}
      <Chip text={chip} k={ramp(t, 0.2, 0.3)} dot={p.real ? C.release : C.cy} x={WIN.x + 20} y={WIN.y + WIN.h - 74} />
    </AbsoluteFill>
  );
};

/** A pill naming the Atlassian piece doing the work at this moment, top right of the window. */
export const Working: React.FC<{ t: number; items?: { at: number; until: number; name: string; job: string }[] }> = ({ t, items }) => (
  <div style={{ position: "absolute", right: 110, top: 100, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 12 }}>
    {(items ?? []).map((it, i) => {
      const k = env(t, it.at, it.until, 0.35, 0.3);
      if (k <= 0) return null;
      return <div key={i} style={{
        opacity: k, transform: `translateX(${(1 - k) * 30}px)`, background: C.ink, color: C.raised, padding: "12px 24px 10px",
        fontFamily: F.sans, fontSize: 32, fontWeight: 800, display: "flex", gap: 16, alignItems: "baseline", boxShadow: "8px 8px 0 rgba(29,27,22,.18)",
      }}>
        <span style={{ width: 14, height: 14, background: C.cy, alignSelf: "center" }} />{it.name}
        <span style={{ fontFamily: F.sans, fontSize: 28, fontWeight: 500, opacity: 0.85 }}>{it.job}</span>
      </div>;
    })}
  </div>
);

/** A portrait phone recording at native-ish size in a plain device frame. */
export const Phone: React.FC<{ t: number; src: string; css: [number, number]; play: [number, number][]; x: number; y: number; h: number; zoom?: [number, number, number, number][] }> = ({ t, src, css, play, x, y, h, zoom }) => {
  const vt = keys(t, play, (q) => q);
  const w = (h * css[0]) / css[1];
  const z = zoom ? keys(t, zoom.map((k) => [k[0], k[3]] as [number, number])) : 1;
  const cy = zoom ? keys(t, zoom.map((k) => [k[0], k[2]] as [number, number])) : css[1] / 2;
  const s = (w / css[0]) * z;
  const ty = Math.min(0, Math.max(h - css[1] * s, h / 2 - cy * s));
  const tx = (w - css[0] * s) / 2;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w + 36, height: h + 36, background: "#17150f", borderRadius: 54, padding: 18, boxShadow: "20px 24px 0 rgba(29,27,22,.16), inset 0 0 0 3px #3b3830" }}>
      <div style={{ position: "relative", width: w, height: h, borderRadius: 38, overflow: "hidden", background: "#fff" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: css[0], height: css[1], transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${s})` }}>
          <Footage src={src} css={css} vt={vt} />
        </div>
      </div>
    </div>
  );
};

export const fadeK = (t: number) => ramp(t, 0, 0.4, PRESS);
