// Numbers as type: the recall study (sorts falling into cause trays), model vs rules, the two proofs, the recap.
// Every figure arrives as a string from video/figures.json through film.json; nothing numeric is typed here.
import React from "react";
import { AbsoluteFill } from "remotion";
import { C, F, PACKET } from "./theme";
import { INOUT, countUp, env, keys, lerp, ramp, rand, settle } from "./anim";
import { Chip, Kicker, Paper, SetLine, Sort, Stick } from "./world";

type Cue = Record<string, number>;
type Figs = Record<string, string>;
const num = (s: string) => parseFloat(s.replace(/[^0-9.]/g, ""));

const Stat: React.FC<{ t: number; at: number; fig: string; label: string; x: number; y: number; size?: number; color?: string; sub?: string }> = ({ t, at, fig, label, x, y, size = 96, color = C.ink, sub }) => {
  const k = ramp(t, at, 0.4), c = ramp(t, at, 0.9, INOUT);
  return (
    <div style={{ position: "absolute", left: x, top: y, opacity: k, transform: `translateY(${(1 - k) * 12}px)` }}>
      <div style={{ fontFamily: F.serif, fontSize: size, lineHeight: 0.95, color, fontVariantNumeric: "lining-nums" }}>{countUp(fig, c)}</div>
      <div style={{ fontFamily: F.sans, fontSize: 30, color: C.ink, marginTop: 6, maxWidth: 560 }}>{label}</div>
      {sub && <div style={{ fontFamily: F.sans, fontSize: 26, color: C.quiet, marginTop: 4, maxWidth: 560 }}>{sub}</div>}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------- S04 the recall study
export const Study: React.FC<{ t: number; dur: number; cue: Cue; figs: Figs; causes: { key: string; label: string; n: string; covered: boolean }[] }> = ({ t, dur, cue, figs, causes }) => {
  const total = num(figs.rs_events), stated = num(figs.rs_stated);
  const COLS = 72, CW = 14, CH = 15, GX = 760, GY = 150;
  const rows = Math.ceil(total / COLS);
  const fallAt = 0.9, pour = cue.events - 1.6;  // the case fills while the voice counts
  const whyAt = cue.why, toTrays = cue.stated;
  // which sorts are "cause stated": spread evenly through the case
  const pick = new Set<number>();
  for (let j = 0; j < stated; j++) pick.add(Math.floor(((j + 0.5) / stated) * total));
  const picked = new Map([...pick].map((v, j) => [v, j]));
  const trayY0 = 622, trayH = 46;
  // one tray row per 1 of 3 stacked lines, at one scale for every cause, so the bars compare
  const LINES = 3, TP = 12;
  const trayOf: { tray: number; idx: number }[] = [];
  causes.forEach((c, ti) => { for (let j = 0; j < num(c.n); j++) trayOf.push({ tray: ti, idx: j }); });
  const camZ = keys(t, [[0, 1.0], [toTrays - 0.5, 1.0], [toTrays + 1.2, 1.03], [dur, 1.04]]);
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <AbsoluteFill style={{ transform: `scale(${camZ})`, transformOrigin: "65% 50%" }}>
        <Kicker text="Every FDA undeclared-allergen recall" k={ramp(t, 0.1, 0.4)} x={120} y={70} />
        <Stat t={t} at={cue.records - 0.2} fig={figs.rs_records} label="recall records" x={120} y={170} />
        <Stat t={t} at={cue.events - 0.2} fig={figs.rs_events} label="recall events" x={120} y={330} />
        <Stat t={t} at={whyAt - 0.2} fig={figs.rs_stated_pct} label="say why it happened" x={120} y={490} color={C.mg} />
      <div style={{ position: "absolute", left: 120, top: 808, width: 560, fontFamily: F.sans, fontSize: 26, lineHeight: 1.3, color: C.quiet, opacity: ramp(t, 1, 0.5) }}>
        openFDA food enforcement reports, {figs.rs_years} · one sort per recall event · eval/results/eval7_recall_study.json
      </div>
        <Stat t={t} at={cue.covered - 0.2} fig={figs.rs_covered} label={`of those ${figs.rs_stated}: a failure this app checks for`} x={120} y={650} color={C.ink} />
        {/* the case */}
        <div style={{ position: "absolute", left: GX - 16, top: GY - 16, width: COLS * CW + 32, height: rows * CH + 32, border: `3px solid ${C.wood}`, background: "#e3d6bd", opacity: ramp(t, 0.3, 0.4) }} />
        {/* trays */}
        {causes.map((c, i) => {
          const k = ramp(t, toTrays - 0.2 + i * 0.12, 0.4);
          const n = num(c.n), w = Math.ceil(n / LINES) * TP + 18;
          return <div key={c.key} style={{ position: "absolute", left: GX - 10, top: trayY0 + i * (trayH + 4) + 4, width: 1180, height: trayH, opacity: k }}>
            <div style={{ position: "absolute", left: 0, top: 0, width: w, height: trayH - 6, border: `2px solid ${C.wood}`, background: "#efe4cd" }} />
            <div style={{ position: "absolute", left: w + 20, top: 4, fontFamily: F.sans, fontSize: 28, color: c.covered ? C.ink : C.hold, whiteSpace: "nowrap" }}>
              <b style={{ fontFamily: F.dots, fontWeight: 800 }}>{c.n}</b>&nbsp; {c.label}{c.covered ? "" : " · not checked by this app"}
            </div>
          </div>;
        })}
        {Array.from({ length: total }).map((_, i) => {
          const col = i % COLS, row = Math.floor(i / COLS);
          const a = fallAt + ((rows - row - rand(i * 3.1) * 3 + 2) / rows) * pour;
          if (t < a) return null;
          const f = settle(t, a, 0.28);
          let x = GX + col * CW, y = GY + row * CH - (1 - f) * 380;
          const pj = picked.get(i) ?? -1;
          let bg = "linear-gradient(180deg,#b7b3ab,#7f7b74)";
          let op = 1, sz = 1;
          if (t > whyAt && pj < 0) op = lerp(1, 0.35, ramp(t, whyAt, 0.5));
          if (pj >= 0 && t > whyAt) {
            bg = C.ink;
            if (t > toTrays) {
              const d = trayOf[pj];
              const m = ramp(t, toTrays + (pj / stated) * 0.9, 0.6, INOUT);
              const tx = GX + Math.floor(d.idx / LINES) * TP, ty = trayY0 + d.tray * (trayH + 4) + (d.idx % LINES) * TP + 8;
              sz = lerp(1, 0.85, m);
              x = lerp(x, tx, m); y = lerp(y, ty, m) - Math.sin(m * Math.PI) * 60;
              if (!causes[d.tray].covered && m > 0.9) bg = `repeating-linear-gradient(45deg, ${C.hold} 0 3px, ${C.raised} 3px 6px)`;
              else if (m > 0.9) bg = C.ink;
            }
          }
          return <div key={i} style={{ position: "absolute", left: x, top: y, width: (CW - 3) * sz, height: (CH - 3) * sz, background: bg, opacity: op, boxShadow: sz < 0.9 ? undefined : "0 2px 0 #4a463f" }} />;
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------- S12 model copies, rules decide
export const Split: React.FC<{ t: number; dur: number; cue: Cue; figs: Figs }> = ({ t, dur, cue, figs }) => {
  const k = ramp(t, 0.1, 0.5);
  const wipe = ramp(t, cue.rules - 0.3, 0.7, INOUT);
  const note = ["Due to a crop shortfall, ", ["effective from 20 January 2027", 0], " we are replacing ", ["roasted soy nuts", 1], " with ", ["roasted peanuts", 2], " in ", ["item CAL-441", 3], ". The new pieces are ", ["roasted in peanut oil", 4], "."] as (string | [string, number])[];
  const markAt = (i: number) => cue.copies + 0.2 + i * 0.35;
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <div style={{ position: "absolute", left: 120, top: 100, width: 800 }}>
        <div style={{ display: "inline-block", background: C.ink, color: C.raised, padding: "10px 22px 8px", fontFamily: F.sans, fontWeight: 800, fontSize: 32, opacity: k }}>Forge LLM · copies</div>
        <div style={{ marginTop: 26, padding: "28px 32px", background: C.raised, border: `2px solid ${C.ink}`, fontFamily: F.sans, fontSize: 36, lineHeight: 1.5, opacity: k }}>
          {note.map((p, i) => typeof p === "string" ? <span key={i}>{p}</span> : (
            <span key={i} style={{ background: `linear-gradient(90deg, ${C.mark} ${ramp(t, markAt(p[1]), 0.35) * 100}%, transparent 0)` }}>{p[0]}</span>
          ))}
        </div>
        <div style={{ marginTop: 22, fontFamily: F.sans, fontSize: 30, color: C.quiet, opacity: ramp(t, cue.checked - 0.2, 0.4) }}>Each copied field must match a quote in the note, or it is dropped.</div>
      </div>
      <div style={{ position: "absolute", left: 1000, top: 182, width: 796, height: 262, border: `2.5px dashed ${C.ink}44`, opacity: k * (1 - wipe) }} />
      <div style={{ position: "absolute", left: 1000, top: 100, width: 800, clipPath: `inset(0 ${100 - wipe * 100}% 0 0)` }}>
        <div style={{ display: "inline-block", background: C.release, color: C.raised, padding: "10px 22px 8px", fontFamily: F.sans, fontWeight: 800, fontSize: 32 }}>Rules package · decides</div>
        <div style={{ marginTop: 26, padding: "26px 30px", background: C.raised, border: `2px solid ${C.ink}`, fontFamily: F.sans, fontSize: 32, lineHeight: 1.45 }}>
          <div style={{ fontFamily: F.dots, fontWeight: 800, fontSize: 30, letterSpacing: "0.04em" }}>RULE peanut.name.peanut</div>
          <div>matched “<b>PEANUTS</b>” in the new ingredient</div>
          <div style={{ marginTop: 12, ...PACKET, fontSize: 44 }}>New: Peanut · Gone: Soy</div>
          <div style={{ marginTop: 12, fontSize: 26, color: C.quiet }}>Source: FDA Food Allergies (FALCPA, FASTER Act)</div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 120, top: 640, display: "flex", gap: 80, alignItems: "flex-end" }}>
        {[[figs.e4_notes, "test notes", cue.across], [figs.e4_halluc, "invented fields reached the panel", cue.invented]].map(([f, l, a], i) => {
          const q = ramp(t, (a as number) - 0.1, 0.4);
          return <div key={i} style={{ opacity: q, transform: `translateY(${(1 - q) * 12}px)` }}>
            <div style={{ fontFamily: F.serif, fontSize: 150, lineHeight: 0.9, color: i ? C.release : C.ink }}>{countUp(f as string, ramp(t, a as number, 0.8, INOUT))}</div>
            <div style={{ fontFamily: F.sans, fontSize: 30 }}>{l as string}</div>
          </div>;
        })}
        <div style={{ fontFamily: F.sans, fontSize: 26, color: C.quiet, opacity: ramp(t, cue.invented + 0.4, 0.4), maxWidth: 560, paddingBottom: 8 }}>Hand-labelled supplier notes, clear, messy and harmless · eval/results/eval4_extraction.json</div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------- S15 proof: two sticks fill
export const Proof1: React.FC<{ t: number; dur: number; cue: Cue; figs: Figs; examples: string[] }> = ({ t, dur, cue, figs, examples }) => {
  const total = num(figs.hard_declared), kw = num(figs.kw_hard_found), mc = num(figs.mc_hard_found);
  const fillKw = cue.keyword, fillMc = cue.found;
  const PER = 48, SZ = 30;
  const grid = (found: number, at: number, glow: boolean) => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${PER}, ${SZ}px)`, gap: 3 }}>
      {Array.from({ length: total }).map((_, i) => {
        const on = i < found;
        const a = at + (i / total) * 1.6;
        const s = on ? settle(t, a, 0.25) : 0;
        return <div key={i} style={{ width: SZ, height: SZ + 4, background: on && t > a ? (glow ? C.release : C.ink) : "transparent", border: `1.5px solid ${C.ink}44`,
          transform: `translateY(${on ? (1 - s) * -40 : 0}px)`, boxShadow: on && t > a ? "0 3px 0 #2f2c27" : undefined }} />;
      })}
    </div>
  );
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <Kicker text={`The allergens a keyword list misses, in ${figs.test_labels} held-out US labels`} k={ramp(t, fillKw - 0.6, 0.4)} x={120} y={90} />
      {t < fillKw && (() => {
        const out = 1 - ramp(t, fillKw - 1.0, 0.45, INOUT);
        const q = ramp(t, cue.tested - 0.1, 0.4);
        return <AbsoluteFill style={{ opacity: out, transform: `translateY(${(1 - out) * -30}px)` }}>
          <div style={{ position: "absolute", left: 120, top: 150, fontFamily: F.serif, fontSize: 110, lineHeight: 1, color: C.ink, whiteSpace: "nowrap" }}>
            <SetLine text="Why not a keyword search?" t={t} at={0} stagger={0.06} />
          </div>
          <div style={{ position: "absolute", left: 120, top: 360, opacity: q, transform: `translateY(${(1 - q) * 16}px)`, display: "flex", alignItems: "flex-end", gap: 40 }}>
            <div style={{ fontFamily: F.serif, fontSize: 240, lineHeight: 0.85, color: C.ink }}>{countUp(figs.test_labels, ramp(t, cue.tested, 1.4, INOUT))}</div>
            <div style={{ fontFamily: F.sans, fontSize: 40, lineHeight: 1.25, paddingBottom: 18, maxWidth: 620 }}>real US food labels<br /><span style={{ color: C.release, fontWeight: 700, opacity: ramp(t, cue.never - 0.2, 0.4) }}>the rules never saw</span></div>
          </div>
          <div style={{ position: "absolute", left: 120, top: 640, display: "grid", gridTemplateColumns: "repeat(46, 26px)", gap: 6, opacity: q }}>
            {Array.from({ length: 138 }).map((_, i) => {
              const a = cue.tested + 0.1 + rand(i * 1.7) * 1.4;
              const f = settle(t, a, 0.3);
              return <div key={i} style={{ width: 26, height: 34, background: C.raised, border: `1.5px solid ${C.ink}55`, opacity: t > a ? 1 : 0, transform: `translateY(${(1 - f) * -50}px) rotate(${(rand(i) - 0.5) * 6}deg)` }} />;
            })}
          </div>
        </AbsoluteFill>;
      })()}
      <div style={{ position: "absolute", left: 120, top: 150, display: "flex", gap: 14, opacity: ramp(t, cue.whey - 0.2, 0.4) }}>
        {examples.map((e, i) => <div key={i} style={{ opacity: ramp(t, cue.whey - 0.2 + i * 0.08, 0.3) }}><Sort text={e} size={40} /></div>)}
      </div>
      {[["Keyword list", kw, fillKw, false, figs.kw_hard_found], ["May Contain rules", mc, fillMc, true, figs.mc_hard_found]].map(([name, n, at, glow, fig], j) => {
        const y = 290 + j * 290;
        const k = ramp(t, (at as number) - 0.5, 0.4);
        return <div key={j} style={{ position: "absolute", left: 120, top: y, opacity: k }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 24, marginBottom: 14 }}>
            <span style={{ fontFamily: F.sans, fontWeight: 700, fontSize: 38 }}>{name as string}</span>
            <span style={{ fontFamily: F.serif, fontSize: 110, lineHeight: 0.8, color: glow ? C.release : C.ink }}>{countUp(fig as string, ramp(t, at as number, 1.6, INOUT))}</span>
            <span style={{ fontFamily: F.sans, fontSize: 34, color: C.quiet }}>of {figs.hard_declared}</span>
          </div>
          {grid(n as number, at as number, glow as boolean)}
        </div>;
      })}
      <div style={{ position: "absolute", left: 120, top: 860, fontFamily: F.sans, fontSize: 26, color: C.quiet, opacity: ramp(t, 1.2, 0.5) }}>
        USDA FoodData Central branded labels; each label's own Contains line is the answer key · rules frozen at sha1 {figs.rules_sha1} before this run · eval/results_test.json
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------- S16 proof: the model alone, swaps, misses
const Band: React.FC<{ t: number; at: number; label: string; range: string; color: string; y: number; x0: number; w: number; lo: number; hi: number }> = ({ t, at, label, range, color, y, x0, w, lo, hi }) => {
  const [a, b] = range.split(" to ").map((s) => num(s));
  const bb = isNaN(b) ? a : b;
  const k = ramp(t, at, 0.9, INOUT);
  const px = (v: number) => x0 + ((v - lo) / (hi - lo)) * w;
  return (
    <div style={{ position: "absolute", left: 0, top: y, width: 1920, opacity: ramp(t, at - 0.2, 0.3) }}>
      <div style={{ position: "absolute", left: 120, top: 6, width: x0 - 150, fontFamily: F.sans, fontWeight: 700, fontSize: 32, textAlign: "right" }}>{label}</div>
      <div style={{ position: "absolute", left: x0, top: 0, width: (px(a) - x0) * k, height: 52, background: `${color}55` }} />
      <div style={{ position: "absolute", left: x0 + (px(a) - x0) * k, top: 0, width: (px(bb) - px(a)) * k + 6, height: 52, background: color }} />
      <div style={{ position: "absolute", left: px(bb) + 22, top: 6, fontFamily: F.dots, fontWeight: 800, fontSize: 34, opacity: ramp(t, at + 0.7, 0.3), whiteSpace: "nowrap" }}>{range}</div>
    </div>
  );
};

export const Proof2: React.FC<{ t: number; dur: number; cue: Cue; figs: Figs }> = ({ t, dur, cue, figs }) => {
  const swapsAt = cue.swaps;
  const missAt = cue.misses;
  const x0 = 500, w = 1060, lo = 0, hi = 100;
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <Kicker text="Why not just ask a model?" k={ramp(t, swapsAt - 0.3, 0.4)} x={120} y={90} />
      <div style={{ position: "absolute", left: 120, top: 90, fontFamily: F.serif, fontSize: 110, lineHeight: 1, whiteSpace: "nowrap", opacity: 1 - ramp(t, swapsAt - 0.4, 0.3) }}>
        <SetLine text="Why not just ask a model?" t={t} at={0.05} stagger={0.06} />
      </div>
      <div style={{ position: "absolute", left: 120, top: 310, display: "flex", gap: 80, opacity: 1 - ramp(t, swapsAt - 0.3, 0.4) }}>
        <div style={{ opacity: ramp(t, cue.found - 0.2, 0.4) }}>
          <div style={{ fontFamily: F.serif, fontSize: 200, lineHeight: 0.9 }}>≈</div>
          <div style={{ fontFamily: F.sans, fontSize: 38, lineHeight: 1.25, maxWidth: 440, marginTop: 24 }}>as many hidden-name allergens found on the same labels</div>
        </div>
        <div style={{ opacity: ramp(t, cue.changed - 0.2, 0.4) }}>
          <div style={{ fontFamily: F.serif, fontSize: 200, lineHeight: 0.9, color: C.mg }}>{countUp(figs.llm_disagree_share, ramp(t, cue.changed, 0.8, INOUT))}</div>
          <div style={{ fontFamily: F.sans, fontSize: 38, lineHeight: 1.25, maxWidth: 520, marginTop: 24 }}>of labels got a different answer across three identical runs</div>
          <div style={{ fontFamily: F.sans, fontSize: 30, color: C.release, marginTop: 14 }}>rules: the same answer every run</div>
        </div>
        <div style={{ opacity: ramp(t, cue.source - 0.2, 0.4) }}>
          <div style={{ fontFamily: F.serif, fontSize: 170, lineHeight: 1.06, whiteSpace: "nowrap" }}>no source</div>
          <div style={{ fontFamily: F.sans, fontSize: 38, lineHeight: 1.25, maxWidth: 520, marginTop: 24 }}>a rule hit cites its rule and the law it comes from</div>
        </div>
      </div>
      {t > swapsAt - 0.4 && (
        <AbsoluteFill style={{ opacity: ramp(t, swapsAt - 0.4, 0.4) * (1 - ramp(t, missAt - 0.3, 0.4) * 0.75) }}>
          <div style={{ position: "absolute", left: 120, top: 160, fontFamily: F.sans, fontSize: 34 }}>New allergens caught in supplier swaps · three runs of a thousand</div>
          <Band t={t} at={swapsAt} label="Keyword list" range={figs.swap_kw_caught} color={C.lead} y={250} x0={x0} w={w} lo={lo} hi={hi} />
          <Band t={t} at={cue.modelcaught} label="A model on its own" range={figs.llm_swap_caught} color={C.mg} y={340} x0={x0} w={w} lo={lo} hi={hi} />
          <Band t={t} at={cue.rulescaught} label="May Contain rules" range={figs.swap_mc_caught} color={C.release} y={430} x0={x0} w={w} lo={lo} hi={hi} />
          <div style={{ position: "absolute", left: x0, top: 508, width: w + 40, display: "flex", justifyContent: "space-between", fontFamily: F.dots, fontWeight: 700, fontSize: 26, color: C.quiet }}>
            {[0, 25, 50, 75, 100].map((v) => <span key={v}>{v}%</span>)}
          </div>
        </AbsoluteFill>
      )}
      {t > missAt - 0.3 && (
        <div style={{ position: "absolute", left: 120, top: 600, opacity: ramp(t, missAt - 0.3, 0.4), display: "flex", gap: 40, alignItems: "center" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(20, 18px)", gap: 3 }}>
            {Array.from({ length: num(figs.mc_missed) }).map((_, i) => (
              <div key={i} style={{ width: 18, height: 22, background: i < num(figs.mc_missed_soy) ? C.askFill : C.lead, opacity: ramp(t, missAt + i * 0.02, 0.2) }} />
            ))}
          </div>
          <div style={{ fontFamily: F.sans, fontSize: 32, maxWidth: 900 }}>
            Of all {(num(figs.mc_found) + num(figs.mc_missed)).toLocaleString("en-US")} allergens declared on the labels, the rules missed <b>{figs.mc_missed}</b>; <b>{figs.mc_missed_soy}</b> are soy, mostly refined soybean oil, which US law exempts.
            <div style={{ fontSize: 26, color: C.quiet, marginTop: 8 }}>Misses and the model runs are published: eval/results_test.json · eval/results/eval3_llm_baseline.json</div>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------------------------- S18 what makes it different
export const Recap: React.FC<{ t: number; dur: number; lines: { text: string; ev: string; at: number; accent?: boolean }[] }> = ({ t, dur, lines }) => (
  <AbsoluteFill>
    <Paper t={t} tone="raised" />
    <div style={{ position: "absolute", left: 140, top: 80, fontFamily: F.serif, fontSize: 96, lineHeight: 1, color: C.ink, opacity: ramp(t, 0, 0.4) }}>
      <SetLine text="What makes it different" t={t} at={0.05} stagger={0.07} />
    </div>
    {lines.map((l, i) => {
      const k = ramp(t, l.at - 0.1, 0.35);
      const y = 250 + i * 150;
      return <div key={i} style={{ position: "absolute", left: 140, top: y, opacity: k, transform: `translateX(${(1 - k) * -30}px)` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
          <div style={{ transform: `translateY(${(1 - settle(t, l.at, 0.3)) * -60}px)` }}><Sort text={String(i + 1)} size={52} /></div>
          <div style={{ ...PACKET, fontSize: 70, color: l.accent ? C.release : C.ink }}>{l.text}</div>
        </div>
        <div style={{ marginLeft: 92, marginTop: 4, fontFamily: F.sans, fontSize: 28, color: C.quiet, opacity: ramp(t, l.at + 0.3, 0.3) }}>{l.ev}</div>
      </div>;
    })}
  </AbsoluteFill>
);

export { Chip, Stick, env, SetLine };
