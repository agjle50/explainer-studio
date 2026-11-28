import React from "react";
import { ease, progress } from "../anim";
import { FLAT2, SvgText } from "./flatKit";

/**
 * Animated flat charts for explainers (any topic). Bars grow staggered, lines draw themselves, values count up,
 * one highlighted item can carry the point of the shot. Frame-driven: pass the scene frame `f` and a cue `at`.
 *   <BarChart/>   labelled bars (vertical), values counting up, optional highlight + unit
 *   <LineChart/>  a line that draws itself over its points, soft area under it, dots and x labels
 * Keep the data real and the source in the script (fact ledger checks numbers).
 */

const fmt = (v: number, digits: number) => v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });

export const BarChart: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  f: number;
  at?: number;
  data: { label: string; value: number; color?: string }[];
  max?: number;
  unit?: string;
  digits?: number;
  highlight?: number;
  stagger?: number;
}> = ({ x, y, w, h, f, at = 0, data, max, unit = "", digits = 0, highlight = -1, stagger = 5 }) => {
  const m = max ?? Math.max(...data.map((d) => d.value)) * 1.1;
  const slot = w / data.length;
  const bw = slot * 0.62;
  return (
    <g>
      <line x1={x} y1={y + h} x2={x + w} y2={y + h} stroke={FLAT2.steel} strokeWidth={3} opacity={progress(f, at - 6, at)} />
      {data.map((d, i) => {
        const k = progress(f, at + i * stagger, at + i * stagger + 22, ease.out);
        if (k <= 0) return null;
        const bh = (d.value / m) * h * k;
        const bx = x + i * slot + (slot - bw) / 2;
        const hl = i === highlight;
        const col = d.color ?? (hl ? FLAT2.gold : FLAT2.cyan);
        return (
          <g key={d.label}>
            <rect x={bx + 5} y={y + h - bh + 6} width={bw} height={bh} rx={10} fill={FLAT2.shadow} />
            <rect x={bx} y={y + h - bh} width={bw} height={bh} rx={10} fill={col} opacity={highlight >= 0 && !hl ? 0.55 : 1} />
            <rect x={bx + bw * 0.62} y={y + h - bh} width={bw * 0.38} height={bh} rx={10} fill={FLAT2.ink} opacity={0.18} />
            <SvgText x={bx + bw / 2} y={y + h - bh - 14} text={`${fmt(d.value * k, digits)}${unit}`} size={24} opacity={k} />
            <SvgText x={bx + bw / 2} y={y + h + 38} text={d.label} size={22} color={FLAT2.steel} weight={500} opacity={k} />
          </g>
        );
      })}
    </g>
  );
};

export const LineChart: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  f: number;
  at?: number;
  len?: number;
  points: { label?: string; value: number }[];
  min?: number;
  max?: number;
  color?: string;
  unit?: string;
}> = ({ x, y, w, h, f, at = 0, len = 40, points, min, max, color = FLAT2.cyan, unit = "" }) => {
  const lo = min ?? Math.min(...points.map((p) => p.value));
  const hi = max ?? Math.max(...points.map((p) => p.value));
  const px = (i: number) => x + (points.length === 1 ? w / 2 : (i * w) / (points.length - 1));
  const py = (v: number) => y + h - ((v - lo) / (hi - lo || 1)) * h;
  const k = progress(f, at, at + len, ease.travel);
  const d = points.map((p, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(p.value).toFixed(1)}`).join(" ");
  const shown = k * (points.length - 1);
  const id = `lc${Math.round(x)}${Math.round(y)}`;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-a`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={0.35} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
        <clipPath id={`${id}-c`}>
          <rect x={x - 10} y={y - 40} width={(w * shown) / Math.max(1, points.length - 1) + 20} height={h + 80} />
        </clipPath>
      </defs>
      <line x1={x} y1={y + h} x2={x + w} y2={y + h} stroke={FLAT2.steel} strokeWidth={3} opacity={progress(f, at - 6, at)} />
      <g clipPath={`url(#${id}-c)`}>
        <path d={`${d} L${px(points.length - 1)},${y + h} L${x},${y + h} Z`} fill={`url(#${id}-a)`} />
        <path d={d} stroke={color} strokeWidth={6} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      </g>
      {points.map((p, i) =>
        i <= shown + 0.001 ? (
          <g key={i}>
            <circle cx={px(i)} cy={py(p.value)} r={9} fill={FLAT2.white} stroke={color} strokeWidth={4} />
            {p.label && <SvgText x={px(i)} y={y + h + 38} text={p.label} size={22} color={FLAT2.steel} weight={500} />}
            {i === Math.floor(shown) && <SvgText x={px(i)} y={py(p.value) - 20} text={`${p.value}${unit}`} size={24} />}
          </g>
        ) : null,
      )}
    </g>
  );
};
