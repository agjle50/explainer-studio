import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { clamp, ease } from "../anim";
import { fonts } from "../theme";
import { styleFonts } from "../fonts";

const TIGHT = styleFonts.interTight();

/**
 * Style "graph" — minimal line graph that draws itself while one big number counts up with its tip.
 * Black on white (default) or white on black. Port of claude-animation-skills /graph (MIT), as a Remotion
 * component that adapts to 16:9 or 9:16. Fonts: Inter / Inter Tight (assets/fonts → public/kit/fonts).
 */
export type GraphProps = {
  values: number[];
  labels?: string[];
  label?: string;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  /** number shown at the end (defaults to the last value) — lets the count land on a rounded figure */
  final?: number;
  dark?: boolean;
  /** frame the draw starts, and how many frames it takes */
  start?: number;
  drawFrames?: number;
};

/** Catmull-Rom through points → dense polyline with cumulative lengths (no DOM measuring needed). */
const smoothPath = (P: [number, number][]) => {
  const out: [number, number][] = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)],
      p1 = P[i],
      p2 = P[i + 1],
      p3 = P[Math.min(P.length - 1, i + 2)];
    const t = 0.5 / 3;
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    for (let k = 0; k < 40; k++) {
      const u = k / 40,
        v = 1 - u;
      out.push([
        v * v * v * p1[0] + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u * u * u * p2[0],
        v * v * v * p1[1] + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u * u * u * p2[1],
      ]);
    }
  }
  out.push(P[P.length - 1]);
  const len = [0];
  for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, len, total: len[len.length - 1] };
};

export const LineGraph: React.FC<GraphProps> = ({
  values,
  labels = [],
  label = "",
  prefix = "",
  suffix = "",
  decimals = 0,
  final,
  dark = false,
  start = 6,
  drawFrames = 65,
}) => {
  const frame = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const wide = W > H;
  const bg = dark ? "#000" : "#fff";
  const fg = dark ? "#fff" : "#000";
  const mute = dark ? "#8a8a8a" : "#8c8c8c";
  const grid = dark ? "#262626" : "#e6e6e6";
  // chart box
  const X0 = wide ? W * 0.42 : W * 0.11;
  const X1 = wide ? W * 0.92 : W * 0.87;
  const Y0 = wide ? H * 0.8 : H * 0.69;
  const Y1 = wide ? H * 0.22 : H * 0.4;
  const vmax = Math.max(...values) || 1;
  const last = values[values.length - 1] || 1;
  const FINAL = final ?? last;
  const path = useMemo(
    () => smoothPath(values.map((v, i) => [X0 + (i * (X1 - X0)) / (values.length - 1), Y0 - (v / vmax) * (Y0 - Y1)])),
    [values.join(","), X0, X1, Y0, Y1, vmax],
  );
  const p = interpolate(frame, [start, start + drawFrames], [0, 1], { ...clamp, easing: ease.inOut3 });
  const q = p * path.total;
  let idx = path.len.findIndex((l) => l >= q);
  if (idx < 0) idx = path.pts.length - 1;
  const tip = path.pts[Math.max(0, idx)];
  const shownRaw = p <= 0 ? 0 : p >= 1 ? FINAL : ((Y0 - tip[1]) / (Y0 - Y1)) * vmax * (FINAL / last);
  const shown = Math.round(shownRaw * 10 ** decimals) / 10 ** decimals;
  const fmt = (x: number) => prefix + x.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
  const axis = (k: number) => interpolate(frame, [k * 1.5, k * 1.5 + 11], [0, 1], { ...clamp, easing: ease.out3 });
  const land = frame - (start + drawFrames);
  const every = Math.ceil(labels.length / 12) || 1;
  const d =
    "M" +
    path.pts
      .slice(0, idx + 1)
      .map((pt) => `${pt[0].toFixed(1)},${pt[1].toFixed(1)}`)
      .join(" L");
  return (
    <AbsoluteFill style={{ background: bg, color: fg }}>
      <div
        style={{
          position: "absolute",
          left: wide ? W * 0.07 : W * 0.11,
          top: wide ? H * 0.3 : H * 0.17,
          fontFamily: fonts.sans,
          fontWeight: 500,
          fontSize: wide ? 34 : 34,
          color: mute,
        }}
      >
        {label}
      </div>
      <div
        style={{
          position: "absolute",
          left: wide ? W * 0.065 : W * 0.105,
          top: wide ? H * 0.36 : H * 0.2,
          fontFamily: TIGHT,
          fontWeight: 700,
          fontSize: wide ? 150 : 180,
          letterSpacing: "-0.05em",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {fmt(shown)}
      </div>
      <svg width={W} height={H} style={{ position: "absolute" }}>
        {[0, 0.5, 1].map((g, k) => (
          <line
            key={k}
            x1={X0}
            x2={X0 + (X1 - X0) * axis(k)}
            y1={Y0 - (Y0 - Y1) * g}
            y2={Y0 - (Y0 - Y1) * g}
            stroke={k === 0 ? fg : grid}
            strokeWidth={k === 0 ? 2 : 1.5}
          />
        ))}
        {labels.map((m, i) =>
          i >= values.length || i % every ? null : (
            <text
              key={i}
              x={X0 + (i * (X1 - X0)) / (values.length - 1)}
              y={Y0 + 48}
              textAnchor="middle"
              fontFamily={fonts.sans}
              fontWeight={500}
              fontSize={24}
              fill={mute}
              opacity={axis(3 + i * 0.5)}
            >
              {m}
            </text>
          ),
        )}
        {p > 0 && <path d={d} fill="none" stroke={fg} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />}
        {land > 0 && (
          <line
            x1={tip[0]}
            x2={tip[0]}
            y1={tip[1] + 22}
            y2={tip[1] + 22 + (Y0 - tip[1] - 22) * interpolate(land, [1, 12], [0, 1], clamp)}
            stroke={fg}
            strokeWidth={2}
            strokeDasharray="2 8"
          />
        )}
        {land > 0 && (
          <circle
            cx={tip[0]}
            cy={tip[1]}
            r={13 + interpolate(land, [0, 17], [0, 47], clamp)}
            fill={fg}
            opacity={interpolate(land, [0, 17], [0.18, 0], clamp)}
          />
        )}
        {p > 0 && <circle cx={tip[0]} cy={tip[1]} r={13} fill={fg} stroke={bg} strokeWidth={5} />}
      </svg>
    </AbsoluteFill>
  );
};
