import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { clamp, ease, fade } from "../anim";
import { fonts, theme } from "../theme";

type Timing = [number, number, number?, number?];
const appear = (frame: number, t: Timing) => ({
  opacity: fade(frame, t[0], t[1], t[2], t[3]),
  y: interpolate(frame, [t[0], t[1] + 4], [14, 0], { ...clamp, easing: ease.out }),
});

/** Series title card: big spaced title + kicker line, thin rules that draw outward. */
export const SeriesTitle: React.FC<{ title: string; kicker: string; timing: Timing }> = ({ title, kicker, timing }) => {
  const frame = useCurrentFrame();
  const a = appear(frame, timing);
  if (a.opacity <= 0) return null;
  const rule = interpolate(frame, [timing[0] + 4, timing[1] + 18], [0, 1], { ...clamp, easing: ease.out });
  const spacing = interpolate(frame, [timing[0], timing[1] + 30], [22, 14], { ...clamp, easing: ease.out });
  return (
    <div
      style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: a.opacity }}
    >
      <div style={{ width: 760 * rule, height: 1, background: "linear-gradient(90deg, transparent, rgba(140,200,255,0.7), transparent)", marginBottom: 34 }} />
      <div
        style={{
          fontFamily: fonts.sans,
          fontWeight: 700,
          fontSize: 92,
          letterSpacing: spacing,
          color: theme.text,
          textShadow: "0 0 40px rgba(60,202,255,0.35)",
          paddingLeft: spacing,
        }}
      >
        {title}
      </div>
      <div style={{ fontFamily: fonts.sans, fontWeight: 600, fontSize: 24, letterSpacing: 8, color: theme.kicker, marginTop: 22, paddingLeft: 8 }}>
        {kicker}
      </div>
      <div style={{ width: 760 * rule, height: 1, background: "linear-gradient(90deg, transparent, rgba(140,200,255,0.7), transparent)", marginTop: 34 }} />
    </div>
  );
};

/** Info card: title + lines (optionally mono). Positioned absolutely. */
export const InfoCard: React.FC<{
  x: number;
  y: number;
  title?: string;
  lines: (string | { text: string; color?: string; mono?: boolean })[];
  timing: Timing;
  width?: number;
  size?: number;
  accent?: string;
}> = ({ x, y, title, lines, timing, width, size = 26, accent = theme.accent }) => {
  const frame = useCurrentFrame();
  const a = appear(frame, timing);
  if (a.opacity <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y + a.y,
        width,
        opacity: a.opacity,
        padding: "18px 24px",
        background: theme.panelBg,
        border: `1px solid ${theme.panelBorder}`,
        borderLeft: `3px solid ${accent}`,
        borderRadius: 10,
        color: theme.text,
        fontFamily: fonts.sans,
      }}
    >
      {title && <div style={{ fontWeight: 700, fontSize: size * 0.72, letterSpacing: 3, color: theme.kicker, marginBottom: 8 }}>{title}</div>}
      {lines.map((l, i) => {
        const o = typeof l === "string" ? { text: l } : l;
        return (
          <div
            key={i}
            style={{ fontSize: o.mono ? size * 0.85 : size, fontFamily: o.mono ? fonts.mono : fonts.sans, color: o.color ?? theme.text, lineHeight: 1.45 }}
          >
            {o.text}
          </div>
        );
      })}
    </div>
  );
};

/** One line of big caption text (definitions, formulas) centred at the bottom or top. */
export const Caption: React.FC<{ text: React.ReactNode; timing: Timing; y?: number; size?: number; mono?: boolean; color?: string }> = ({
  text,
  timing,
  y = 930,
  size = 38,
  mono,
  color = theme.text,
}) => {
  const frame = useCurrentFrame();
  const a = appear(frame, timing);
  if (a.opacity <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y + a.y, textAlign: "center", opacity: a.opacity }}>
      <span
        style={{
          fontFamily: mono ? fonts.mono : fonts.sans,
          fontWeight: mono ? 600 : 700,
          fontSize: size,
          color,
          padding: "10px 26px",
          background: "rgba(5,8,14,0.6)",
          borderRadius: 10,
        }}
      >
        {text}
      </span>
    </div>
  );
};

/** Row of bit cells (0/1) that can light up; `reveal` 0..1 reveals cells left→right. */
export const BitRow: React.FC<{ bits: string; x: number; y: number; cell?: number; reveal?: number; color?: string; timing: Timing; label?: string }> = ({
  bits,
  x,
  y,
  cell = 64,
  reveal = 1,
  color = theme.accent,
  timing,
  label,
}) => {
  const frame = useCurrentFrame();
  const a = appear(frame, timing);
  if (a.opacity <= 0) return null;
  const shown = Math.round(bits.length * reveal);
  return (
    <div style={{ position: "absolute", left: x, top: y + a.y, opacity: a.opacity, display: "flex", alignItems: "center", gap: 10 }}>
      {label && (
        <div style={{ fontFamily: fonts.mono, fontSize: cell * 0.5, color: theme.textDim, width: cell * 1.4, textAlign: "right", marginRight: 10 }}>
          {label}
        </div>
      )}
      {bits.split("").map((b, i) => (
        <div
          key={i}
          style={{
            width: cell,
            height: cell * 1.15,
            borderRadius: 8,
            border: `1px solid ${i < shown && b === "1" ? color : "rgba(140,200,255,0.25)"}`,
            background: i < shown && b === "1" ? `${color}33` : "rgba(8,14,24,0.7)",
            boxShadow: i < shown && b === "1" ? `0 0 24px ${color}66` : "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: fonts.mono,
            fontWeight: 600,
            fontSize: cell * 0.56,
            color: i < shown ? (b === "1" ? "#fff" : theme.textDim) : "transparent",
          }}
        >
          {b}
        </div>
      ))}
    </div>
  );
};

/** Oscilloscope-style trace of a bit string as voltage levels (+ optional noise and level count). */
export const ScopeTrace: React.FC<{
  bits: string;
  x: number;
  y: number;
  width: number;
  height: number;
  progress: number;
  noise?: number;
  levels?: number;
  values?: number[];
  timing: Timing;
  color?: string;
  label?: string;
  misread?: number;
}> = ({ bits, x, y, width, height, progress, noise = 0, levels = 2, values, timing, color = theme.accent, label, misread }) => {
  const frame = useCurrentFrame();
  const a = appear(frame, timing);
  if (a.opacity <= 0) return null;
  const vals = values ?? bits.split("").map((b) => (b === "1" ? 1 : 0));
  const n = vals.length;
  const pts: string[] = [];
  const steps = 400;
  for (let i = 0; i <= steps * progress; i++) {
    const u = i / steps;
    const k = Math.min(n - 1, Math.floor(u * n));
    const v = vals[k] / Math.max(1, levels - 1);
    const jitter = noise * (Math.sin(i * 12.9898) * 0.6 + Math.sin(i * 4.1 + 1.3) * 0.4);
    pts.push(`${(u * width).toFixed(1)},${(height * (0.88 - v * 0.76 + jitter)).toFixed(1)}`);
  }
  const gridLines = Array.from({ length: levels }, (_, i) => height * (0.88 - (i / Math.max(1, levels - 1)) * 0.76));
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y + a.y,
        width,
        height,
        opacity: a.opacity,
        background: "rgba(6,12,20,0.8)",
        border: `1px solid ${theme.panelBorder}`,
        borderRadius: 10,
      }}
    >
      <svg width={width} height={height} style={{ position: "absolute" }}>
        {gridLines.map((gy, i) => (
          <line key={i} x1={0} x2={width} y1={gy} y2={gy} stroke="rgba(140,200,255,0.12)" strokeDasharray="6 6" />
        ))}
        <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={3} style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        {misread !== undefined && progress > (misread + 0.5) / n && (
          <rect x={(misread / n) * width} y={4} width={width / n} height={height - 8} fill="rgba(255,90,95,0.18)" stroke="#ff5a5f" strokeWidth={2} rx={6} />
        )}
      </svg>
      {label && <div style={{ position: "absolute", left: 14, top: 10, fontFamily: fonts.mono, fontSize: 18, color: theme.textDim }}>{label}</div>}
    </div>
  );
};

/** Recap question card: question → think timer bar → answer. */
export const QuestionCard: React.FC<{ n: number; question: string; answer: string; start: number; answerAt: number; end: number }> = ({
  n,
  question,
  answer,
  start,
  answerAt,
  end,
}) => {
  const frame = useCurrentFrame();
  const o = fade(frame, start, start + 10, end - 10, end);
  if (o <= 0) return null;
  const think = interpolate(frame, [start + 10, answerAt], [0, 1], clamp);
  const ans = fade(frame, answerAt, answerAt + 8);
  return (
    <div style={{ position: "absolute", left: 260, right: 260, top: 300, opacity: o, fontFamily: fonts.sans, color: theme.text }}>
      <div style={{ fontSize: 22, letterSpacing: 6, color: theme.kicker, fontWeight: 600 }}>CHECK YOURSELF · {n} / 3</div>
      <div style={{ fontSize: 50, fontWeight: 700, lineHeight: 1.25, marginTop: 18 }}>{question}</div>
      <div style={{ height: 6, background: "rgba(140,200,255,0.15)", borderRadius: 3, marginTop: 36, overflow: "hidden" }}>
        <div style={{ width: `${think * 100}%`, height: "100%", background: theme.accent, boxShadow: `0 0 12px ${theme.accent}` }} />
      </div>
      <div style={{ opacity: ans, marginTop: 34, fontSize: 40, color: theme.ok, fontWeight: 600, transform: `translateY(${(1 - ans) * 10}px)` }}>{answer}</div>
    </div>
  );
};

/** ✗ wrong → ✓ right pair. */
export const MistakeCard: React.FC<{ wrong: string; right: string; y: number; timing: Timing; rightAt: number }> = ({ wrong, right, y, timing, rightAt }) => {
  const frame = useCurrentFrame();
  const a = appear(frame, timing);
  if (a.opacity <= 0) return null;
  const r = fade(frame, rightAt, rightAt + 8);
  return (
    <div style={{ position: "absolute", left: 200, right: 200, top: y + a.y, opacity: a.opacity, fontFamily: fonts.sans }}>
      <div style={{ fontSize: 40, color: theme.bad, fontWeight: 700, textDecoration: r > 0.5 ? "line-through" : "none", opacity: 1 - r * 0.45 }}>✗ {wrong}</div>
      <div style={{ fontSize: 40, color: theme.ok, fontWeight: 700, marginTop: 14, opacity: r }}>✓ {right}</div>
    </div>
  );
};

/** Corner timer like a stopwatch: shows seconds with 3 decimals. */
export const StopwatchTag: React.FC<{ value: number; timing: Timing; x?: number; y?: number; label?: string }> = ({
  value,
  timing,
  x = 1560,
  y = 70,
  label = "ELAPSED",
}) => {
  const frame = useCurrentFrame();
  const a = appear(frame, timing);
  if (a.opacity <= 0) return null;
  return (
    <div style={{ position: "absolute", left: x, top: y + a.y, opacity: a.opacity, fontFamily: fonts.mono, color: theme.text, textAlign: "right", width: 280 }}>
      <div style={{ fontSize: 16, letterSpacing: 4, color: theme.kicker }}>{label}</div>
      <div style={{ fontSize: 44, fontWeight: 600 }}>{value.toFixed(3)} s</div>
    </div>
  );
};

/** Horizontal scale bar with labelled stops; `active` index highlights one. */
export const ScaleBar: React.FC<{ stops: { label: string; sub: string }[]; active: number; timing: Timing; y?: number }> = ({
  stops,
  active,
  timing,
  y = 900,
}) => {
  const frame = useCurrentFrame();
  const a = appear(frame, timing);
  if (a.opacity <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 260,
        right: 260,
        top: y + a.y,
        opacity: a.opacity,
        display: "flex",
        justifyContent: "space-between",
        fontFamily: fonts.sans,
      }}
    >
      {stops.map((s, i) => (
        <div key={i} style={{ textAlign: "center", width: 300, opacity: i <= active ? 1 : 0.3 }}>
          <div style={{ fontSize: 40, fontWeight: 700, color: i === active ? theme.accent : theme.text }}>{s.label}</div>
          <div style={{ fontSize: 20, color: theme.textDim, marginTop: 4 }}>{s.sub}</div>
        </div>
      ))}
    </div>
  );
};
