import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { clamp, fade } from "../anim";
import { fonts, theme, type } from "../theme";
import type { Shot } from "../three/shot";

export type LabelRow = { key?: string; value: string; keyColor?: string; valueColor?: string };

export type Label3DProps = {
  shot: Shot;
  /** world-space anchor, or a function of frame for moving objects */
  anchor: THREE.Vector3 | ((frame: number) => THREE.Vector3);
  title: string;
  rows?: LabelRow[];
  /** frames: [fadeInStart, fadeInEnd, fadeOutStart?, fadeOutEnd?] */
  timing: [number, number, number?, number?];
  /** where the box sits relative to the anchor, in px. Default: straight up. */
  offset?: { x: number; y: number };
  /** panel = boxed card (default); bare = text only */
  variant?: "panel" | "bare";
  accent?: string;
  minWidth?: number;
};

/**
 * A callout that follows a 3D point: dot on the object, leader line, then the card.
 * Clutter rule (docs/guide/styles/branch-dark.md): max ~3 on screen; fade out when narration moves on.
 */
export const Label3D: React.FC<Label3DProps> = ({
  shot,
  anchor,
  title,
  rows = [],
  timing,
  offset = { x: 0, y: -120 },
  variant = "panel",
  accent = theme.leader,
  minWidth = 300,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const opacity = fade(frame, timing[0], timing[1], timing[2], timing[3]);
  if (opacity <= 0) return null;
  const p = typeof anchor === "function" ? anchor(frame) : anchor;
  const a = shot.project(p, frame, width, height);
  if (a.behind) return null;
  const slide = interpolate(frame, [timing[0], timing[1] + 2], [12, 0], clamp);
  const bx = a.x + offset.x;
  const by = a.y + offset.y;
  const elbowX = offset.x === 0 ? a.x : bx;

  return (
    <div style={{ position: "absolute", left: 0, top: 0, width, height, opacity, pointerEvents: "none" }}>
      <svg width={width} height={height} style={{ position: "absolute" }}>
        <polyline points={`${a.x},${a.y} ${elbowX},${by + 8}`} fill="none" stroke={accent} strokeWidth={2} />
        <circle cx={a.x} cy={a.y} r={4} fill={accent} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: bx - 14,
          top: by - 8 + slide,
          transform: "translateY(-100%)",
          ...(variant === "panel"
            ? {
                padding: "14px 20px",
                background: theme.panelBg,
                border: `1px solid ${theme.panelBorder}`,
                borderRadius: 10,
                backdropFilter: "blur(6px)",
                minWidth,
              }
            : {}),
          color: theme.text,
        }}
      >
        <div style={{ fontFamily: fonts.sans, fontWeight: 700, fontSize: type.labelTitle, letterSpacing: 1.5 }}>{title}</div>
        {rows.length > 0 && (
          <div style={{ fontFamily: fonts.mono, fontSize: type.labelRow, lineHeight: 1.55, marginTop: 6, color: theme.textDim }}>
            {rows.map((r, i) => (
              <div key={i} style={r.valueColor ? { color: r.valueColor } : undefined}>
                {r.key && <span style={{ color: r.keyColor ?? theme.ok }}>{r.key} </span>}
                {r.value}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
