import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { rng } from "../three/textures";
import { styleFonts } from "../fonts";

/**
 * Style "kurzgesagt" (look only — never the channel's name/branding in a video): flat-vector space.
 * Deep navy-purple sky, twinkling stars + 4-point sparkles, flat planets lit from one side with a dark
 * crescent and a soft glow, bright rounded pill tags, white caption low in frame.
 * Port of claude-animation-skills /kurzgesagt (MIT) as reusable SVG pieces.
 */
const POP = styleFonts.poppins();
export const FLAT = {
  sky: "#0d0930",
  night: "#1c1653",
  starA: "#6f5fd6",
  starB: "#d9d2ff",
  sparkle: "#b9aaff",
  pink: "#ff3d6e",
  gold: "#ffc93b",
  ink: "#2a1250",
};

export const StarField: React.FC<{ count?: number; seed?: number }> = ({ count = 170, seed = 11 }) => {
  const f = useCurrentFrame();
  const { width: W, height: H, fps } = useVideoConfig();
  const stars = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, (_, i) => ({
      x: r() * W,
      y: r() * H,
      rad: r() < 0.85 ? 1 + r() * 2.2 : 3 + r() * 1.5,
      c: r() < 0.6 ? FLAT.starA : FLAT.starB,
      o: 0.35 + r() * 0.6,
      tw: i % 4 === 0 ? 0.5 + r() * 0.6 : 0,
      ph: r() * 6,
    }));
  }, [count, seed, W, H]);
  const sparkles = useMemo(() => {
    const r = rng(seed + 1);
    return Array.from({ length: 14 }, () => ({ x: r() * W, y: r() * H, s: 6 + r() * 7, ph: r() * 6 }));
  }, [seed, W, H]);
  const t = f / fps;
  return (
    <svg width={W} height={H} style={{ position: "absolute" }}>
      {stars.map((s, i) => (
        <circle
          key={i}
          cx={s.x}
          cy={s.y}
          r={s.rad}
          fill={s.c}
          opacity={s.tw ? 0.12 + (s.o - 0.12) * (0.5 + 0.5 * Math.cos((t / s.tw) * Math.PI + s.ph)) : s.o}
        />
      ))}
      {sparkles.map((p, i) => (
        <path
          key={`p${i}`}
          d={`M${p.x},${p.y - p.s} Q${p.x},${p.y} ${p.x + p.s},${p.y} Q${p.x},${p.y} ${p.x},${p.y + p.s} Q${p.x},${p.y} ${p.x - p.s},${p.y} Q${p.x},${p.y} ${p.x},${p.y - p.s}Z`}
          fill={FLAT.sparkle}
          opacity={0.2 + 0.5 * (0.5 + 0.5 * Math.cos(t * 4.5 + p.ph))}
        />
      ))}
    </svg>
  );
};

/** Flat planet with halo, bands or blotches, optional rings / Earth continents, night side lit from `light`. */
export const FlatPlanet: React.FC<{
  cx: number;
  cy: number;
  r: number;
  colors: string[];
  rings?: boolean;
  earth?: boolean;
  seed?: number;
  light?: "right" | "left";
  scale?: number;
}> = ({ cx, cy, r, colors, rings, earth, seed = 3, light = "right", scale = 1 }) => {
  const id = useMemo(() => `fp${Math.round(cx)}_${Math.round(cy)}_${Math.round(r)}`, [cx, cy, r]);
  const blot = useMemo(() => {
    const q = rng(seed);
    return Array.from({ length: 5 }, () => [(q() - 0.3) * 1.2, (q() - 0.5) * 1.4, 0.18 + q() * 0.2, 0.1 + q() * 0.12]);
  }, [seed]);
  const s = light === "right" ? 1 : -1;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${Math.max(1e-3, scale)}) translate(${-cx} ${-cy})`}>
      <defs>
        <clipPath id={id}>
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
        <filter id={`${id}g`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={r * 0.12} />
        </filter>
      </defs>
      <circle cx={cx} cy={cy} r={r * 1.12} fill={colors[0]} opacity={0.5} filter={`url(#${id}g)`} />
      {rings && (
        <ellipse
          cx={cx}
          cy={cy}
          rx={r * 2.15}
          ry={r * 0.42}
          fill="none"
          stroke="#e7c98d"
          strokeWidth={r * 0.2}
          opacity={0.85}
          transform={`rotate(-14 ${cx} ${cy})`}
        />
      )}
      <g clipPath={`url(#${id})`}>
        <circle cx={cx} cy={cy} r={r} fill={colors[0]} />
        {colors.length > 2
          ? Array.from({ length: 7 }, (_, k) => (
              <rect
                key={k}
                x={cx - r}
                y={cy - r + (k + 0.5) * ((2 * r) / 7) - r * 0.06 - (k % 2) * r * 0.03}
                width={2 * r}
                height={r * (0.1 + (k % 3) * 0.05)}
                fill={colors[1 + (k % (colors.length - 1))]}
                opacity={0.8}
              />
            ))
          : blot.map(([dx, dy, a, b], k) => (
              <ellipse key={k} cx={cx + dx * r} cy={cy + dy * r} rx={r * a} ry={r * b} fill={colors[1] ?? colors[0]} opacity={0.75} />
            ))}
        {earth &&
          [
            [-0.3, -0.2, 0.5, 0.35],
            [0.35, 0.25, 0.4, 0.3],
            [0.1, -0.55, 0.3, 0.18],
          ].map(([dx, dy, a, b], k) => <ellipse key={`e${k}`} cx={cx + dx * r} cy={cy + dy * r} rx={a * r} ry={b * r} fill="#3fd28f" />)}
        <ellipse cx={cx - s * r * 1.15} cy={cy} rx={r * 1.05} ry={r * 1.45} fill={FLAT.night} opacity={0.62} />
        <circle cx={cx + s * r * 0.42} cy={cy - r * 0.45} r={r * 0.16} fill="#fff" opacity={0.09} />
      </g>
      {rings && (
        <path
          d={`M${cx - r * 2.15},${cy} A${r * 2.15},${r * 0.42} 0 0 0 ${cx + r * 2.15},${cy}`}
          fill="none"
          stroke="#f3dca7"
          strokeWidth={r * 0.2}
          opacity={0.95}
          transform={`rotate(-14 ${cx} ${cy})`}
        />
      )}
    </g>
  );
};

/** Rounded bright label pill, pops in with scale (pass 0..1). */
export const PillTag: React.FC<{ x: number; y: number; text: string; color?: string; scale?: number; anchor?: "left" | "right"; big?: boolean }> = ({
  x,
  y,
  text,
  color = FLAT.pink,
  scale = 1,
  anchor = "left",
  big,
}) =>
  scale <= 0.001 ? null : (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(${anchor === "right" ? "-100%" : "0"}, -50%) scale(${scale})`,
        transformOrigin: anchor === "right" ? "100% 50%" : "0 50%",
        padding: big ? "14px 26px 16px" : "8px 18px 10px",
        borderRadius: big ? 16 : 12,
        background: color,
        color: "#fff",
        fontFamily: POP,
        fontWeight: 600,
        fontSize: big ? 36 : 27,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );

/** Full flat-space backdrop + caption slot. */
export const FlatSpace: React.FC<{ caption?: string; children?: React.ReactNode; overlay?: React.ReactNode }> = ({ caption, children, overlay }) => {
  const { width: W, height: H } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 40%, #1a1350 0%, ${FLAT.sky} 70%)` }}>
      <StarField />
      <svg width={W} height={H} style={{ position: "absolute" }}>
        {children}
      </svg>
      {overlay}
      {caption && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: H * (W > H ? 0.85 : 0.733),
            textAlign: "center",
            fontFamily: POP,
            fontWeight: 500,
            fontSize: 46,
            color: "#fff",
            textShadow: "0 2px 14px rgba(10,5,40,.6)",
          }}
        >
          {caption}
        </div>
      )}
    </AbsoluteFill>
  );
};
