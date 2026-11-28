import React from "react";
import { AbsoluteFill } from "remotion";
import { ease, kf, progress } from "../anim";
import { SvgTag } from "./flatKit";
import { FoleySound } from "../foley";

/**
 * Shot recipes: the animated building blocks every flat scene reuses, so a new scene is mostly assembly.
 * All frame-driven (pass the scene-relative frame `f`) and cue-driven (pass frames from useScene().at / .word).
 *   camera(f, keys)          → { view, far } SVG transforms (camera + 30 % parallax far layer)
 *   pop(f, at) / <Popped>    → overshoot pop-in for labels and props
 *   <Shots>                  → cross-fades between shots at cue frames
 *   <ZoomThrough>            → shrink + fade a shot toward a point (zoom-through transition)
 *   <DrawPath>               → a path that draws itself (glow optional)
 *   <LabelSet>               → staggered labels with leader lines and a dot on the thing they name
 * Inside <Foley> (kit/src/foley.tsx) these also make their own sounds: cut, zoom, label ticks, draw, and pop when
 * <Popped> gets `at` + `f`.
 * Used first by Networking video 1's cold open (studio/src/videos/V01/ColdOpen.tsx).
 */

/** Overshoot pop-in, 0 → ~1.08 → 1 over 12 frames from `at`. */
export const pop = (f: number, at: number, len = 12) => Math.min(1.08, progress(f, at, at + len, ease.backOut(2.2)));

/** Scales its children around (x, y) by p (0 hides them); opacity follows p. Give `at` + `f` for a foley pop. */
export const Popped: React.FC<{ p: number; x: number; y: number; children: React.ReactNode; at?: number; f?: number }> = ({ p, x, y, children, at, f }) => (
  <>
    {at !== undefined && <FoleySound role="pop" at={at} f={f} />}
    {p > 0.001 ? (
      <g opacity={Math.min(1, p)} transform={`translate(${x} ${y}) scale(${p}) translate(${-x} ${-y})`}>
        {children}
      </g>
    ) : null}
  </>
);

/**
 * Camera over a 1920 × 1080 world: keys are [frame, [centreX, centreY, zoom]]. Returns the main view transform and a
 * far-layer transform that moves `parallax` (0..1) as much, for depth.
 */
export const camera = (f: number, keys: [number, [number, number, number]][], parallax = 0.3, W = 1920, H = 1080) => {
  const [cx, cy, z] = kf(f, keys) as number[];
  const zf = 1 + (z - 1) * parallax;
  return {
    cx,
    cy,
    z,
    view: `translate(${W / 2} ${H / 2}) scale(${z}) translate(${-cx} ${-cy})`,
    far: `translate(${W / 2} ${H / 2}) scale(${zf}) translate(${-(cx * parallax + (W / 2) * (1 - parallax))} ${-(cy * parallax + (H / 2) * (1 - parallax))})`,
  };
};

/**
 * Shots cross-faded at cue frames: shots = [[startFrame, <element>], …] in order; each shot shows from its start until
 * the next one's start, with `xf` frames of cross-fade. Shots outside their window aren't rendered at all (fast).
 */
export const Shots: React.FC<{ f: number; shots: [number, React.ReactNode][]; end: number; xf?: number }> = ({ f, shots, end, xf = 14 }) => (
  <AbsoluteFill>
    {shots.slice(1).map(([a], i) => (
      <FoleySound key={`cut${a}`} role="cut" at={a - xf / 2} f={f} seed={i} />
    ))}
    {shots.map(([a, el], i) => {
      const b = i + 1 < shots.length ? shots[i + 1][0] : end + xf;
      if (f < a - xf || f >= b) return null;
      const o = Math.min(progress(f, a - xf, a, ease.linear), 1 - progress(f, b - xf, b, ease.linear));
      return (
        <AbsoluteFill key={a} style={{ opacity: i === 0 ? 1 - progress(f, b - xf, b, ease.linear) : o }}>
          {el}
        </AbsoluteFill>
      );
    })}
  </AbsoluteFill>
);

/** Zoom-through: from `at`, shrink the content toward (x, y) and fade it out over `len` frames (the next shot fades in). */
export const ZoomThrough: React.FC<{ f: number; at: number; x?: number; y?: number; len?: number; children: React.ReactNode }> = ({
  f,
  at,
  x = 960,
  y = 540,
  len = 18,
  children,
}) => {
  const k = progress(f, at, at + len, ease.inOut3);
  return (
    <AbsoluteFill style={{ opacity: 1 - k }}>
      <FoleySound role="zoom" at={at} f={f} />
      <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: "absolute" }}>
        <g transform={`translate(${x} ${y}) scale(${1 - k * 0.8}) translate(${-x} ${-y})`}>{children}</g>
      </svg>
    </AbsoluteFill>
  );
};

/** A path that draws itself from `from` to `to` frames (dark under-stroke + coloured stroke, optional glow filter id). */
export const DrawPath: React.FC<{ d: string; f: number; from: number; to: number; color: string; width?: number; under?: string; glow?: string }> = ({
  d,
  f,
  from,
  to,
  color,
  width = 6,
  under,
  glow,
}) => (
  <g>
    <FoleySound role="draw" at={from} f={f} />
    {under && <path d={d} stroke={under} strokeWidth={width * 2.6} fill="none" strokeLinejoin="round" />}
    <path
      d={d}
      pathLength={1}
      strokeDasharray={`${progress(f, from, to, ease.travel)} 1`}
      stroke={color}
      strokeWidth={width}
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
      filter={glow ? `url(#${glow})` : undefined}
    />
  </g>
);

export type LabelSpec = { at: number; text: string; color: string; tag: [number, number]; point: [number, number]; from?: [number, number] };

/** Labels that pop in one by one, each with a leader line from the tag (or `from`) to a dot on the thing it names. */
export const LabelSet: React.FC<{ f: number; labels: LabelSpec[]; size?: number }> = ({ f, labels, size = 22 }) => (
  <g>
    {labels.map((l, i) => (
      <FoleySound key={`snd${l.text}`} role="label" at={l.at} f={f} seed={i} />
    ))}
    {labels.map((l) => {
      const p = pop(f, l.at);
      if (p <= 0.001) return null;
      const [fx, fy] = l.from ?? l.tag;
      return (
        <g key={l.text}>
          <line x1={fx} y1={fy} x2={l.point[0]} y2={l.point[1]} stroke="#fff" strokeWidth={2.5} opacity={0.75 * Math.min(1, p)} />
          <circle cx={l.point[0]} cy={l.point[1]} r={5} fill="#fff" opacity={Math.min(1, p)} />
          <Popped p={p} x={l.tag[0]} y={l.tag[1]}>
            <SvgTag x={l.tag[0]} y={l.tag[1]} text={l.text} color={l.color} size={size} />
          </Popped>
        </g>
      );
    })}
  </g>
);
