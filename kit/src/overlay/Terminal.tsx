import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { clamp, ease, fade } from "../anim";
import { fonts, theme } from "../theme";

/**
 * Animated terminal for "do it yourself" segments.
 *
 * - `cmd` lines are TYPED (deterministic human-ish rhythm) after the prompt.
 * - `out` lines appear at their frame (instantly, like real output).
 * - `marks` highlight a substring of any line and pin an explanation to it,
 *   so the viewer learns what each part of the output MEANS.
 * Monospace maths: JetBrains Mono advance = 0.6em, so substrings are located exactly.
 */
export type TermLine = { kind: "cmd"; text: string; at: number; cps?: number; prompt?: string } | { kind: "out"; text: string; at: number; color?: string };

export type TermMark = {
  line: number; // index into lines
  match: string; // substring to highlight (first occurrence)
  at: number;
  until?: number;
  color?: string;
  note?: string; // explanation shown under/over the highlight
  notePos?: "below" | "above";
};

export type TerminalProps = {
  lines: TermLine[];
  marks?: TermMark[];
  prompt?: string;
  title?: string;
  /** window rect in px (1920×1080 frame) */
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fontSize?: number;
  /** fade the window in/out: [in0, in1, out0?, out1?] */
  timing?: [number, number, number?, number?];
};

const CHAR = 0.6; // em advance for JetBrains Mono

/** chars of `text` visible `elapsed` frames after typing starts (deterministic jitter). */
const typed = (text: string, elapsed: number, cps: number, fps: number) => {
  if (elapsed <= 0) return 0;
  let t = 0;
  for (let i = 0; i < text.length; i++) {
    const jitter = 0.65 + ((((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1) * 0.7;
    const pause = text[i - 1] === " " ? 1.6 : 1;
    t += (fps / cps) * jitter * pause;
    if (t > elapsed) return i;
  }
  return text.length;
};

export const typingFrames = (text: string, cps = 16, fps = 24) => {
  let f = 0;
  while (typed(text, f, cps, fps) < text.length) f++;
  return f;
};

export const Terminal: React.FC<TerminalProps> = ({
  lines,
  marks = [],
  prompt = "$",
  title = "Terminal",
  x = 120,
  y = 170,
  width = 1100,
  height = 560,
  fontSize = 26,
  timing = [0, 10],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = fade(frame, timing[0], timing[1], timing[2], timing[3]);
  if (opacity <= 0) return null;
  const rise = interpolate(frame, [timing[0], timing[1] + 4], [18, 0], { ...clamp, easing: ease.out });
  const lh = fontSize * 1.5;
  const padX = 28;
  const top = 64;
  const cw = fontSize * CHAR;

  // which lines are visible + typed text
  const rendered = lines
    .map((l, i) => {
      if (frame < l.at) return null;
      if (l.kind === "out") return { i, prefix: "", text: l.text, color: l.color ?? "#aab6c8", typing: false };
      const p = l.prompt ?? prompt;
      const n = typed(l.text, frame - l.at, l.cps ?? 16, fps);
      return { i, prefix: `${p} `, text: l.text.slice(0, n), color: "#ffffff", typing: n < l.text.length };
    })
    .filter(Boolean) as { i: number; prefix: string; text: string; color: string; typing: boolean }[];

  // scroll if content exceeds the window
  const maxRows = Math.floor((height - top - 24) / lh);
  const scroll = Math.max(0, rendered.length - maxRows);
  const rows = rendered.slice(scroll);
  const last = rendered[rendered.length - 1];
  const cursorOn = Math.floor(frame / 12) % 2 === 0 || last?.typing;
  const rowOf = (lineIdx: number) => rows.findIndex((r) => r.i === lineIdx);

  // Focus: while a mark is showing, every other line dims so the eye goes to the highlight.
  const activeMarks = marks.filter((m) => frame >= m.at && (m.until === undefined || frame <= m.until + 8));
  const focus = new Set(activeMarks.map((m) => m.line));
  const focusAmt = Math.max(0, ...activeMarks.map((m) => fade(frame, m.at, m.at + 6, m.until, m.until !== undefined ? m.until + 8 : undefined)));

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y + rise,
        width,
        height,
        opacity,
        borderRadius: 14,
        background: "rgba(9,13,21,0.94)",
        border: "1px solid rgba(140,200,255,0.22)",
        boxShadow: "0 30px 80px rgba(0,0,0,0.55), 0 0 0 1px rgba(0,0,0,0.4)",
        overflow: "hidden",
      }}
    >
      {/* title bar */}
      <div style={{ height: 44, background: "rgba(24,32,46,0.95)", display: "flex", alignItems: "center", padding: "0 18px", gap: 9 }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <div key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c, opacity: 0.85 }} />
        ))}
        <div style={{ flex: 1, textAlign: "center", fontFamily: fonts.sans, fontSize: 17, color: "#8ea0b8", marginRight: 60 }}>{title}</div>
      </div>

      {/* text */}
      <div style={{ position: "absolute", left: padX, top, fontFamily: fonts.mono, fontSize, lineHeight: `${lh}px`, whiteSpace: "pre" }}>
        {rows.map((r) => (
          <div key={r.i} style={{ height: lh, opacity: focus.size && !focus.has(r.i) ? 1 - 0.68 * focusAmt : 1 }}>
            <span style={{ color: theme.accent }}>{r.prefix}</span>
            <span style={{ color: r.color }}>{r.text}</span>
            {r === last && cursorOn && (
              <span
                style={{
                  display: "inline-block",
                  width: cw * 0.9,
                  height: fontSize * 1.05,
                  background: theme.accent,
                  verticalAlign: "middle",
                  marginLeft: 2,
                  opacity: 0.9,
                }}
              />
            )}
          </div>
        ))}
      </div>

      {/* highlights + notes */}
      {marks.map((m, mi) => {
        const row = rowOf(m.line);
        const line = lines[m.line];
        if (row < 0 || frame < m.at || (m.until !== undefined && frame > m.until + 8)) return null;
        const prefixLen = line.kind === "cmd" ? (line.prompt ?? prompt).length + 1 : 0;
        const idx = line.text.indexOf(m.match);
        if (idx < 0) return null;
        const o = fade(frame, m.at, m.at + 6, m.until, m.until !== undefined ? m.until + 8 : undefined);
        const color = m.color ?? theme.warn;
        const left = padX + (prefixLen + idx) * cw - 6;
        const topPx = top + row * lh + 2;
        const w = m.match.length * cw + 12;
        const below = (m.notePos ?? "below") === "below";
        return (
          <div key={mi} style={{ opacity: o }}>
            <div
              style={{
                position: "absolute",
                left,
                top: topPx,
                width: w,
                height: lh - 4,
                borderRadius: 6,
                border: `2px solid ${color}`,
                background: `${color}22`,
              }}
            />
            {m.note && (
              <div
                style={{
                  position: "absolute",
                  // keep the note inside the window
                  left: Math.max(padX - 6, Math.min(left, width - (m.note.length * 21 * 0.56 + 40))),
                  top: below ? topPx + lh + 6 : topPx - 46,
                  fontFamily: fonts.sans,
                  fontSize: 21,
                  fontWeight: 600,
                  color,
                  background: "rgba(5,8,14,0.92)",
                  padding: "6px 12px",
                  borderRadius: 8,
                  border: `1px solid ${color}55`,
                  whiteSpace: "nowrap",
                }}
              >
                {m.note}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
