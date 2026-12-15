// Under the hood: a 2D route on proof paper that the peanuts sort travels, each stop lit as it is named, then a
// short 3D stack of label plates (three.js) that doubles as the tech map: every piece, and the one job it does.
import React, { useMemo } from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { C, F, PACKET } from "./theme";
import { INOUT, env, keys, lerp, ramp } from "./anim";
import { Kicker, Paper, Sort } from "./world";

type Node = { id: string; name: string; job: string; x: number; y: number; at: number; ink: string };
type Layer = { name: string; job: string; ink: string; at: number };

export const Hood: React.FC<{ t: number; dur: number; nodes: Node[]; code: { path: string; lines: string[]; at: number }; stackAt: number; layers: Layer[]; egressAt: number }> = ({ t, dur, nodes, code, stackAt, layers, egressAt }) => {
  const route = t < stackAt + 0.6;
  // the sort's position: it moves to each node at the time the node is named
  const kx = nodes.map((n) => [n.at, n.x] as [number, number]), ky = nodes.map((n) => [n.at, n.y] as [number, number]);
  const sx = keys(t, kx), sy = keys(t, ky);
  const moving = nodes.some((n, i) => i > 0 && t > nodes[i - 1].at && t < n.at && n.at - t < 0.6);
  const pull = keys(t, [[0, 1.03], [nodes[2]?.at ?? 4, 1.0], [stackAt, 0.98]]);
  return (
    <AbsoluteFill>
      <Paper t={t} />
      <Kicker text="Under the hood · one change, in the order it happens" k={ramp(t, 0.1, 0.4) * (1 - ramp(t, egressAt - 0.3, 0.3))} x={120} y={70} />
      {route && (
        <AbsoluteFill style={{ opacity: 1 - ramp(t, stackAt, 0.6), transform: `scale(${pull})` }}>
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            {nodes.slice(1).map((n, i) => {
              const a = nodes[i];
              const k = ramp(t, a.at, Math.max(0.3, n.at - a.at), (x) => x);
              const mx = (a.x + n.x) / 2, my = Math.min(a.y, n.y) - (a.y === n.y ? 0 : 0);
              const d = a.y === n.y ? `M${a.x},${a.y} L${n.x},${n.y}` : `M${a.x},${a.y} C${a.x + 160},${a.y} ${n.x - 160},${n.y} ${n.x},${n.y}`;
              return <g key={n.id}>
                <path d={d} stroke={`${C.ink}30`} strokeWidth={5} fill="none" strokeDasharray="3 10" strokeLinecap="round" />
                <path d={d} stroke={C.cy} strokeWidth={5} fill="none" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - k} />
                <circle cx={mx} cy={my} r={0} />
              </g>;
            })}
          </svg>
          {nodes.map((n, i) => {
            const on = t >= n.at - 0.15;
            const active = on && (i === nodes.length - 1 || t < nodes[i + 1].at);
            const k = ramp(t, n.at - 0.25, 0.35);
            return <div key={n.id} style={{ position: "absolute", left: n.x - 165, top: n.y - 62, width: 330, opacity: 0.35 + 0.65 * k,
              transform: `translateY(${(1 - k) * 10}px) scale(${active ? 1.04 : 1})` }}>
              <div style={{ background: active ? C.ink : C.raised, color: active ? C.raised : C.ink, border: `3px solid ${C.ink}`, padding: "12px 16px 10px",
                boxShadow: `0 8px 0 ${n.ink}, 0 11px 0 ${C.ink}`, textAlign: "center" }}>
                <div style={{ fontFamily: F.sans, fontWeight: 800, fontSize: 32, lineHeight: 1.05 }}>{n.name}</div>
                <div style={{ fontFamily: F.sans, fontSize: 26, marginTop: 4, opacity: 0.85 }}>{n.job}</div>
              </div>
            </div>;
          })}
          <div style={{ position: "absolute", left: sx - 80, top: sy - 130 }}>
            <Sort text="peanuts" size={36} lift={moving ? 0.8 : 0.1} tilt={moving ? 12 : 0} />
          </div>
          {/* the one real call: the rules decide */}
          <div style={{ position: "absolute", left: 120, top: 606, width: 860, opacity: env(t, code.at, stackAt + 0.2, 0.4, 0.3),
            background: C.ink, color: C.raised, padding: "18px 24px", boxShadow: "10px 10px 0 rgba(29,27,22,.16)" }}>
            <div style={{ fontFamily: F.sans, fontSize: 26, opacity: 0.75, marginBottom: 8 }}>{code.path}</div>
            {code.lines.map((l, i) => (
              <div key={i} style={{ fontFamily: "'DejaVu Sans Mono', monospace", fontSize: 26, lineHeight: 1.35, whiteSpace: "pre", opacity: ramp(t, code.at + 0.2 + i * 0.25, 0.3),
                color: i === 0 ? C.mark : C.raised }}>{l}</div>
            ))}
          </div>
        </AbsoluteFill>
      )}
      {t > stackAt - 0.2 && <Stack t={t - stackAt} dur={dur - stackAt} layers={layers.map((l) => ({ ...l, at: l.at - stackAt }))} egressAt={egressAt - stackAt} />}
    </AbsoluteFill>
  );
};

const GAP = 0.62, PW = 4.6, PD = 2.9, PH = 0.12, LX = 1010;

const Stack: React.FC<{ t: number; dur: number; layers: Layer[]; egressAt: number }> = ({ t, dur, layers, egressAt }) => {
  const { width: W, height: H } = useVideoConfig();
  const n = layers.length;
  const y0 = -((n - 1) * GAP) / 2;
  const cam = useMemo(() => new THREE.PerspectiveCamera(30, W / H, 0.1, 100), [W, H]);
  const e = ramp(t, 0, Math.max(1, dur), INOUT);
  const ang = THREE.MathUtils.degToRad(-24 + 17 * e), r = 21 - 1.2 * e;
  const pos = new THREE.Vector3(Math.sin(ang) * r + 3.8, 4.6 - 0.6 * e, Math.cos(ang) * r);
  const look = new THREE.Vector3(3.8, -0.45, 0);
  cam.position.copy(pos); cam.lookAt(look); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const proj = (v: THREE.Vector3) => { const q = v.clone().project(cam); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H]; };
  const k0 = ramp(t, -0.2, 0.5);
  return (
    <AbsoluteFill style={{ opacity: k0 }}>
      <ThreeCanvas width={W} height={H} camera={{ fov: 30, position: [pos.x, pos.y, pos.z], near: 0.1, far: 100 }}>
        <Plates t={t} layers={layers} y0={y0} pos={pos} look={look} />
      </ThreeCanvas>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {layers.map((l, i) => {
          const [ax, ay] = proj(new THREE.Vector3(PW / 2, y0 + i * GAP + PH / 2, PD / 2));
          const lx = LX, ly = ay;
          const d = ramp(t, l.at + 0.1, 0.3);
          return <path key={i} d={`M${ax},${ay} L${lx - 12},${ly}`} stroke={C.ink} strokeWidth={2} fill="none" opacity={d * 0.7} />;
        })}
      </svg>
      {layers.map((l, i) => {
        const ly = proj(new THREE.Vector3(PW / 2, y0 + i * GAP + PH / 2, PD / 2))[1];
        const k = ramp(t, l.at + 0.15, 0.35);
        return <div key={i} style={{ position: "absolute", left: LX, top: ly - 24, opacity: k, transform: `translateX(${(1 - k) * 16}px)`, display: "flex", alignItems: "baseline", gap: 18, whiteSpace: "nowrap" }}>
          <span style={{ width: 16, height: 16, background: l.ink, alignSelf: "center" }} />
          <span style={{ fontFamily: F.sans, fontWeight: 800, fontSize: 34 }}>{l.name}</span>
          <span style={{ fontFamily: F.sans, fontSize: 28, color: C.quiet }}>{l.job}</span>
        </div>;
      })}
      <div style={{ position: "absolute", left: LX, top: 92, opacity: ramp(t, egressAt, 0.4), transform: `translateY(${(1 - ramp(t, egressAt, 0.4)) * 12}px)`,
        border: `3px solid ${C.release}`, background: C.raised, padding: "14px 22px", maxWidth: 800 }}>
        <div style={{ ...PACKET, fontSize: 46, color: C.release }}>Nothing is sent outside Atlassian</div>
        <div style={{ fontFamily: F.sans, fontSize: 26, color: C.quiet, marginTop: 4 }}>manifest.yml declares no external fetch: every step runs on Forge</div>
      </div>
    </AbsoluteFill>
  );
};

const Plates: React.FC<{ t: number; layers: Layer[]; y0: number; pos: THREE.Vector3; look: THREE.Vector3 }> = ({ t, layers, y0, pos, look }) => {
  const { camera } = useThree();
  camera.position.copy(pos); camera.lookAt(look); camera.updateMatrixWorld();
  const paper = useMemo(() => new THREE.Color(C.raised), []);
  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 10, 6]} intensity={1.6} />
      <directionalLight position={[-6, 3, -4]} intensity={0.4} />
      {layers.map((l, i) => {
        const r = ramp(t, l.at, 0.5);
        const lit = t >= l.at && (i === layers.length - 1 || t < layers[i + 1].at + 0.2);
        const y = y0 + i * GAP - (1 - r) * 1.4;
        return (
          <group key={i} position={[0, y, 0]} rotation={[0, 0, 0]}>
            <mesh>
              <boxGeometry args={[PW, PH, PD]} />
              <meshStandardMaterial color={paper} roughness={0.85} transparent opacity={r} emissive={new THREE.Color(l.ink)} emissiveIntensity={lit ? 0.18 : 0} />
            </mesh>
            <mesh position={[0, -PH / 2 - 0.03, 0]}>
              <boxGeometry args={[PW, 0.06, PD]} />
              <meshStandardMaterial color={new THREE.Color(l.ink)} roughness={0.6} transparent opacity={r} />
            </mesh>
            <mesh position={[-PW / 2 + 0.5, PH / 2 + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.5, PD - 0.5]} />
              <meshBasicMaterial color={new THREE.Color(l.ink)} transparent opacity={r * 0.9} />
            </mesh>
            {[0.3, 0.6, 0.9].map((q, j) => (
              <mesh key={j} position={[0.2, PH / 2 + 0.003, -PD / 2 + 0.4 + j * 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[PW - 1.8 - j * 0.6, 0.12]} />
                <meshBasicMaterial color={new THREE.Color(C.ink)} transparent opacity={r * 0.35} />
              </mesh>
            ))}
          </group>
        );
      })}
    </>
  );
};

export { lerp };
