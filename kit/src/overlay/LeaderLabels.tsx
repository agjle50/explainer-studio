import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { ease } from "../anim";
import { fonts, theme } from "../theme";
import type { Shot } from "../three/shot";

/**
 * A column of numbered callouts, each tied to a 3D point by a dot → elbow → line (the /breakdown look).
 * Labels are stacked automatically: sorted by their anchor's screen height at `settleFrame`, pushed apart
 * by `gap`, numbered 01, 02… top to bottom. Use for teardowns / "what's inside" (max ~6).
 */
export type LeaderItem = { anchor: (frame: number) => THREE.Vector3; title: string; note?: string };

export const LeaderLabels: React.FC<{
  shot: Shot;
  items: LeaderItem[];
  /** frame the first line starts drawing, frames between labels */
  start: number;
  stagger?: number;
  /** frame used to decide the stacking (pick one where the view is settled) */
  settleFrame: number;
  /** column x in px (default 64% of width); side "right" draws labels right of the column */
  column?: number;
  gap?: number;
  top?: number;
  bottom?: number;
  accent?: string;
  numbered?: boolean;
  /** frame they fade out (optional) */
  end?: number;
}> = ({ shot, items, start, stagger = 3, settleFrame, column, gap, top, bottom, accent = theme.leader, numbered = true, end }) => {
  const frame = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const LX = column ?? W * 0.64;
  const GAP = gap ?? H * 0.11;
  const TOP = top ?? H * 0.16;
  const BOT = bottom ?? H * 0.86;
  // stacking — computed from the settled view so labels don't jump around
  const ys = items.map((it) => shot.project(it.anchor(settleFrame), settleFrame, W, H).y);
  const order = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const LY: number[] = [];
  let prev = -1e9;
  order.forEach(([y, i]) => {
    const yy = Math.max(y, prev + GAP, TOP);
    LY[i] = yy;
    prev = yy;
  });
  const over = Math.max(0, prev - BOT);
  for (let i = 0; i < LY.length; i++) LY[i] -= over;
  const num: number[] = [];
  order.forEach(([, i], k) => (num[i] = k + 1));
  const out = end !== undefined ? 1 - Math.min(1, Math.max(0, (frame - end) / 8)) : 1;
  if (out <= 0) return null;
  const sm = (a: number, b: number) => ease.smooth(Math.min(1, Math.max(0, (frame - a) / (b - a))));

  return (
    <div style={{ position: "absolute", inset: 0, opacity: out, pointerEvents: "none" }}>
      <svg width={W} height={H} style={{ position: "absolute" }}>
        {items.map((it, i) => {
          const a = sm(start + i * stagger, start + i * stagger + 8);
          if (a <= 0) return null;
          const p = shot.project(it.anchor(frame), frame, W, H);
          const ey = LY[i];
          const mx = Math.max(p.x + 40, LX - 90);
          const s0 = Math.hypot(mx - p.x, ey - p.y),
            s1 = LX - mx;
          let rem = a * (s0 + s1);
          const pts: [number, number][] = [[p.x, p.y]];
          if (rem <= s0) pts.push([p.x + ((mx - p.x) * rem) / s0, p.y + ((ey - p.y) * rem) / s0]);
          else {
            pts.push([mx, ey]);
            rem -= s0;
            pts.push([mx + rem, ey]);
          }
          return (
            <g key={i}>
              <polyline
                points={pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ")}
                fill="none"
                stroke="#c9ccd1"
                strokeWidth={2}
                opacity={0.85}
              />
              <circle cx={p.x} cy={p.y} r={6} fill={accent} />
            </g>
          );
        })}
      </svg>
      {items.map((it, i) => {
        const la = sm(start + i * stagger + 5, start + i * stagger + 13);
        if (la <= 0) return null;
        return (
          <div key={i} style={{ position: "absolute", left: LX + 22 + 18 * (1 - la), top: LY[i] - 30, opacity: la, color: theme.text }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              {numbered && <span style={{ fontFamily: fonts.mono, fontSize: 22, color: accent }}>{String(num[i]).padStart(2, "0")}</span>}
              <span style={{ fontFamily: fonts.sans, fontWeight: 700, fontSize: 34 }}>{it.title}</span>
            </div>
            {it.note && (
              <div style={{ fontFamily: fonts.mono, fontSize: 22, color: theme.textDim, marginTop: 4, marginLeft: numbered ? 42 : 0 }}>{it.note}</div>
            )}
          </div>
        );
      })}
    </div>
  );
};
