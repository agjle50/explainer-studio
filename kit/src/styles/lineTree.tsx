import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { rng } from "../three/textures";
import { styleFonts } from "../fonts";

/**
 * Style "line-tree" (source: dan-koe skill) — black & white line art: one dot grows into a hairline tree that splits in two at
 * every step; the tips light up and a pulse + spark drift close it. Port of claude-animation-skills
 * /dan-koe (MIT), frame-driven, adapts to 16:9 / 9:16.
 */
const POP = styleFonts.poppins();
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const out3 = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

type Seg = { x: number; y: number; ang: number; len: number; d: number; parent: Seg | null };

export const BranchTree: React.FC<{
  lines: [string, string?];
  depth?: number;
  seed?: number;
  light?: boolean;
  start?: number;
  label?: (d: number) => string | null;
}> = ({ lines, depth = 9, seed = 7, light = false, start = 0, label }) => {
  const frame = useCurrentFrame() - start;
  const { width: W, height: H, fps } = useVideoConfig();
  const t = frame / fps;
  const BG = light ? "#fff" : "#000";
  const FG = light ? "#111" : "#f2f2f2";
  const DOT = light ? "#000" : "#fff";
  const wide = W > H;
  const X0 = W / 2;
  const Y0 = H * (wide ? 0.95 : 0.73);
  const L0 = H * (wide ? 0.165 : 0.119);
  const segs = useMemo(() => {
    const r = rng(seed);
    const out: Seg[] = [];
    const grow = (x: number, y: number, ang: number, len: number, d: number, parent: Seg | null) => {
      const s: Seg = { x, y, ang, len, d, parent };
      out.push(s);
      if (d >= depth - 1) return;
      const ex = x + Math.cos(ang) * len,
        ey = y + Math.sin(ang) * len;
      for (const side of [-1, 1]) grow(ex, ey, ang + side * (0.27 + r() * 0.17) + (r() - 0.5) * 0.1, len * (0.72 + r() * 0.06), d + 1, s);
    };
    grow(X0, Y0, -Math.PI / 2, L0, 0, null);
    return out;
  }, [depth, seed, X0, Y0, L0]);
  const T0 = 0.3,
    STEP = 0.25,
    GROW = 0.27;
  const TP = T0 + (depth - 1) * STEP + GROW;
  const dt = t - TP;
  const sway = dt > 0 ? Math.sin(dt * 2.4) * 0.045 * Math.exp(-dt * 0.6) * clamp01(dt * 3) : 0;
  const pos = new Map<Seg, [number, number]>();
  const lines2: React.ReactNode[] = [];
  const tips: [number, number, number][] = [];
  segs.forEach((s, i) => {
    const k = out3((t - (T0 + s.d * STEP)) / GROW);
    if (k <= 0) return;
    const base = s.parent ? pos.get(s.parent)! : ([s.x, s.y] as [number, number]);
    const a = s.ang + sway * s.d * 0.35;
    const ex = base[0] + Math.cos(a) * s.len * k,
      ey = base[1] + Math.sin(a) * s.len * k;
    pos.set(s, [ex, ey]);
    lines2.push(
      <line
        key={i}
        x1={base[0]}
        y1={base[1]}
        x2={ex}
        y2={ey}
        stroke={FG}
        strokeWidth={Math.max(1, 3.2 - s.d * 0.28)}
        strokeLinecap="round"
        opacity={dt > 0 ? 1 - 0.5 * out3((dt - 0.1) / 0.6) : 1}
      />,
    );
    if (k < 1 || s.d === depth - 1) tips.push([ex, ey, s.d]);
  });
  const sparks = useMemo(() => {
    const r = rng(seed + 99);
    return Array.from({ length: 40 }, () => [r() * Math.PI * 2, H * (0.047 + r() * 0.125), r() < 0.3 ? 5 : 3]);
  }, [seed, H]);
  const lineIdx = dt > 0 && lines[1] ? 1 : 0;
  const depthNow = Math.max(0, Math.min(depth - 1, Math.floor((t - T0) / STEP)));
  return (
    <AbsoluteFill style={{ background: BG }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: H * (wide ? 0.08 : 0.123),
          textAlign: "center",
          fontFamily: POP,
          fontSize: wide ? 48 : 44,
          color: FG,
        }}
      >
        {lines[lineIdx]}
      </div>
      {label && t > T0 && label(depthNow) && (
        <div style={{ position: "absolute", right: W * 0.06, bottom: H * 0.08, fontFamily: POP, fontSize: 30, color: FG, opacity: 0.8 }}>{label(depthNow)}</div>
      )}
      <svg width={W} height={H} style={{ position: "absolute" }}>
        {lines2}
        {tips.map(([x, y, d], i) => {
          let r = Math.max(2.2, 16 * Math.pow(0.74, d));
          if (dt > 0) r *= 1 + 1.4 * Math.exp(-dt * 5) * clamp01(dt * 14);
          return <circle key={i} cx={x} cy={y} r={r} fill={DOT} />;
        })}
        {t < T0 && t >= 0 && <circle cx={X0} cy={Y0} r={16 * out3(t / 0.2)} fill={DOT} />}
        {dt > 0 && (
          <circle cx={X0} cy={Y0} r={20 + out3(dt / 0.8) * H * 0.135} fill="none" stroke={DOT} strokeWidth={3} opacity={clamp01(1 - dt / 0.8) * 0.8} />
        )}
        {dt > 0 &&
          sparks.map(([a, d, r], i) => {
            const e = out3(dt / 0.9);
            return (
              <circle
                key={`s${i}`}
                cx={W / 2 + Math.cos(a) * d * 1.7 * e}
                cy={H * (wide ? 0.35 : 0.4) + Math.sin(a) * d * e - dt * 40}
                r={r}
                fill={DOT}
                opacity={clamp01(dt * 6) * (1 - 0.6 * clamp01((dt - 0.5) / 0.8))}
              />
            );
          })}
      </svg>
    </AbsoluteFill>
  );
};
