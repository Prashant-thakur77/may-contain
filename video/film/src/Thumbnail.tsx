// YouTube thumbnail, 1280x720: two real app screens (from the harness captures) on proof paper, four words in the
// display face, and the PEANUT sort jammed against the composing stick.
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, F } from "./mc/theme";
import { Paper, Sort } from "./mc/world";
import { TagMark } from "./mc/story";

export const Thumbnail: React.FC = () => (
  <AbsoluteFill>
    <Paper t={0} />
    <div style={{ position: "absolute", left: 640, top: 70, width: 600, height: 420, overflow: "hidden", outline: `3px solid ${C.ink}`, boxShadow: "12px 12px 0 rgba(29,27,22,.18)", transform: "rotate(1.5deg)" }}>
      <Img src={staticFile("thumb/hold.png")} style={{ width: 600 }} />
    </div>
    <div style={{ position: "absolute", left: 560, top: 330, width: 520, height: 300, overflow: "hidden", outline: `3px solid ${C.ink}`, boxShadow: "12px 12px 0 rgba(29,27,22,.18)", transform: "rotate(-2deg)" }}>
      <Img src={staticFile("thumb/refused.png")} style={{ width: 520 }} />
    </div>
    <div style={{ position: "absolute", left: 60, top: 70, width: 560 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}><TagMark size={70} /><span style={{ fontFamily: F.serif, fontSize: 52 }}>May Contain</span></div>
      <div style={{ fontFamily: F.serif, fontSize: 132, lineHeight: 0.9, marginTop: 28, letterSpacing: "-0.02em" }}>Held before<br /><i style={{ color: C.hold }}>it prints.</i></div>
    </div>
    <div style={{ position: "absolute", left: 70, top: 560, transform: "rotate(-6deg)" }}><Sort text="PEANUT" size={64} lift={0.6} /></div>
  </AbsoluteFill>
);
