import { Easing, interpolate } from "remotion";

// One motion language: the design system's "press" ease (heavy ease-out), "lift" for exits, INOUT for the camera.
export const PRESS = Easing.bezier(0.2, 0.8, 0.1, 1);
export const LIFT = Easing.bezier(0.6, 0, 0.8, 0.2);
export const INOUT = Easing.bezier(0.65, 0, 0.35, 1);
export const LINEAR = (x: number) => x;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** 0 to 1 over [a, a + d] seconds. */
export const ramp = (t: number, a: number, d: number, ease = PRESS) => (d <= 0 ? (t >= a ? 1 : 0) : interpolate(t, [a, a + d], [0, 1], { ...clamp, easing: ease }));
/** Visible between a and b seconds with fades in and out. */
export const env = (t: number, a: number, b: number, fi = 0.3, fo = 0.3) => Math.min(ramp(t, a, fi), 1 - ramp(t, b - fo, fo, LIFT));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Piecewise keyframes [[t, v], ...], eased between keys. */
export const keys = (t: number, ks: [number, number][], ease: (x: number) => number = INOUT) => {
  if (!ks.length) return 0;
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    const [t0, v0] = ks[i - 1], [t1, v1] = ks[i];
    if (t <= t1) return t1 <= t0 ? v1 : lerp(v0, v1, ease((t - t0) / (t1 - t0)));
  }
  return ks[ks.length - 1][1];
};
/** Deterministic noise (never Math.random in a render). */
export const rand = (seed: number) => { const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
/** A settle with a small overshoot, like a sort dropping into the stick. */
export const settle = (t: number, a: number, d = 0.35) => {
  const k = Math.max(0, Math.min(1, (t - a) / d));
  return k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) + Math.sin(k * Math.PI) * 0.06;
};
/** Count-up display, read from a figure string like "2,160" or "13.3%". */
export const countUp = (fig: string, k: number) => {
  const m = fig.match(/^([^0-9]*)([0-9][0-9,]*\.?[0-9]*)(.*)$/);
  if (!m) return fig;
  const raw = m[2].replace(/,/g, ""), dec = raw.includes(".") ? raw.split(".")[1].length : 0;
  const v = parseFloat(raw) * Math.max(0, Math.min(1, k));
  const s = dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US");
  return `${m[1]}${s}${m[3]}`;
};
