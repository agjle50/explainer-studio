import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { styleFonts } from "../fonts";
import { FLAT, StarField } from "./flatSpace";

/**
 * Flat-space building blocks for whole explainer scenes (not just space): palette, glow, shaded shapes, SVG
 * labels and signal paths. Look: flat vector shapes lit from one side (a darker "shadow side" + a thin light edge),
 * saturated accents that glow on dark backgrounds, rounded everything. Spec: docs/guide/styles/flat-space.md.
 * Everything is a pure function of props, so scenes stay frame-driven and chunk-safe.
 */
const POP = styleFonts.poppins();

/** Extended palette (FLAT + ground, sea and signal colours). */
export const FLAT2 = {
  ...FLAT,
  skyTop: "#120c3a",
  skyLow: "#2b1b63",
  ground1: "#3a2150",
  ground2: "#2c183f",
  ground3: "#200f30",
  seaTop: "#1f5fa8",
  seaMid: "#163f7e",
  seaDeep: "#0b1f4a",
  seabed: "#2a2046",
  cyan: "#3ee6ff",
  mint: "#3fd28f",
  orange: "#ff8a3d",
  copper: "#e8894a",
  steel: "#9aa3c7",
  white: "#f4f1ff",
  panel: "#221a5c",
  panelHi: "#3a2f8a",
  shadow: "rgba(8,4,30,.55)",
};

/** <defs> every flat scene needs once: glow filters (soft / strong) and a few gradients. Ids are prefixed. */
export const FlatDefs: React.FC<{ id?: string }> = ({ id = "fk" }) => (
  <defs>
    <filter id={`${id}-glow`} x="-300%" y="-300%" width="700%" height="700%">
      <feGaussianBlur stdDeviation="6" result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <filter id={`${id}-glow2`} x="-300%" y="-300%" width="700%" height="700%">
      <feGaussianBlur stdDeviation="14" result="b" />
      <feMerge>
        <feMergeNode in="b" />
        <feMergeNode in="b" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={FLAT2.skyTop} />
      <stop offset="1" stopColor={FLAT2.skyLow} />
    </linearGradient>
    <linearGradient id={`${id}-sea`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={FLAT2.seaTop} />
      <stop offset="0.45" stopColor={FLAT2.seaMid} />
      <stop offset="1" stopColor={FLAT2.seaDeep} />
    </linearGradient>
  </defs>
);

/** Rounded rect lit from the left: base colour, a darker right side and a thin light top edge. */
export const ShadedRect: React.FC<{ x: number; y: number; w: number; h: number; r?: number; fill: string; shade?: number; edge?: boolean }> = ({
  x,
  y,
  w,
  h,
  r = 14,
  fill,
  shade = 0.2,
  edge = true,
}) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} />
    <clipPath id={`sr${Math.round(x)}_${Math.round(y)}_${Math.round(w)}`}>
      <rect x={x} y={y} width={w} height={h} rx={r} />
    </clipPath>
    <rect
      x={x + w * 0.62}
      y={y}
      width={w * 0.38}
      height={h}
      fill={FLAT2.ink}
      opacity={shade}
      clipPath={`url(#sr${Math.round(x)}_${Math.round(y)}_${Math.round(w)})`}
    />
    {edge && <rect x={x + r * 0.6} y={y + 2} width={w - r * 1.2} height={3} rx={1.5} fill="#fff" opacity={0.18} />}
  </g>
);

/** Rounded label drawn inside SVG (so it can sit in the same coordinate space as the art). */
export const SvgTag: React.FC<{ x: number; y: number; text: string; color?: string; size?: number; anchor?: "start" | "middle" | "end"; dark?: boolean }> = ({
  x,
  y,
  text,
  color = FLAT2.pink,
  size = 26,
  anchor = "middle",
  dark,
}) => {
  const w = text.length * size * 0.56 + size * 1.3;
  const h = size * 1.6;
  const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  return (
    <g>
      <rect x={x0} y={y - h / 2 + 3} width={w} height={h} rx={h * 0.42} fill={FLAT2.shadow} />
      <rect x={x0} y={y - h / 2} width={w} height={h} rx={h * 0.42} fill={color} />
      <text x={x0 + w / 2} y={y + size * 0.36} textAnchor="middle" fontFamily={POP} fontWeight={600} fontSize={size} fill={dark ? FLAT2.ink : "#fff"}>
        {text}
      </text>
    </g>
  );
};

/** Plain SVG text in the house font. */
export const SvgText: React.FC<{
  x: number;
  y: number;
  text: string;
  size?: number;
  color?: string;
  weight?: number;
  anchor?: "start" | "middle" | "end";
  opacity?: number;
}> = ({ x, y, text, size = 28, color = FLAT2.white, weight = 600, anchor = "middle", opacity = 1 }) => (
  <text x={x} y={y} textAnchor={anchor} fontFamily={POP} fontWeight={weight} fontSize={size} fill={color} opacity={opacity}>
    {text}
  </text>
);

/** Square-wave path for a bit pattern: high for 1, low for 0, `slot` px per bit. */
export const squareWave = (bits: string, x: number, y: number, slot: number, amp: number) => {
  let d = `M${x},${y + (bits[0] === "1" ? -amp : amp)}`;
  [...bits].forEach((b, i) => {
    const yy = y + (b === "1" ? -amp : amp);
    if (i > 0) d += ` L${x + i * slot},${yy}`;
    d += ` L${x + (i + 1) * slot},${yy}`;
  });
  return d;
};

/** Smooth wave path; `ampAt(t)` (t in 0..1 along the wave) shapes the height so a wave can carry "shapes". */
export const wavePath = (x: number, y: number, len: number, wavelength: number, ampAt: (t: number) => number, phase = 0) => {
  const n = Math.max(2, Math.round(len / 4));
  let d = "";
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const xx = x + t * len;
    const yy = y + Math.sin(((xx - x) / wavelength) * Math.PI * 2 + phase) * ampAt(t);
    d += `${i ? " L" : "M"}${xx.toFixed(1)},${yy.toFixed(1)}`;
  }
  return d;
};

/** A whole flat scene: gradient backdrop, optional stars, one SVG canvas (with FlatDefs), HTML overlay slot. */
export const FlatStage: React.FC<{ stars?: boolean; bg?: string; children?: React.ReactNode; overlay?: React.ReactNode }> = ({
  stars = true,
  bg,
  children,
  overlay,
}) => {
  const { width: W, height: H } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: bg ?? `radial-gradient(ellipse at 50% 35%, #1d1556 0%, ${FLAT.sky} 72%)` }}>
      {stars && <StarField count={120} />}
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute" }}>
        <FlatDefs />
        {children}
      </svg>
      {overlay}
    </AbsoluteFill>
  );
};
