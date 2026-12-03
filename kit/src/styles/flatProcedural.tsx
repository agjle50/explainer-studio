import React from "react";
import { rng } from "../three/textures";

/**
 * Procedural flat props: every call with a new `seed` draws a genuinely different shape (outline, proportions, facets,
 * cracks, speckles, colour), so repeated things never look copy-pasted. Rule (docs/guide/styles/flat-space.md "Variation"):
 * variation is generated, not picked from 3–4 presets.
 *
 *   rockPath(seed, opts)   the outline maths (also usable for any blob: bushes, clouds, islands)
 *   <ProcRock/>            one shaded rock: shadow side, lit face, highlight, optional crack and speckles
 *   <Pebbles/>             a scatter of many small stones in a region (underground, seabed gravel, a path)
 *   shadeHex(hex, k)       lighten (k > 0) or darken (k < 0) a #rrggbb colour
 * All deterministic: same seed, same drawing, on every frame and every render chunk.
 */

/** Lighten (k > 0, towards white) or darken (k < 0, towards black) a #rrggbb colour by |k| in 0..1. */
export const shadeHex = (hex: string, k: number) => {
  const n = parseInt(hex.replace("#", ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k)));
  return `#${ch.map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, "0")).join("")}`;
};

/** A clean id for SVG url(#…) references (React's useId contains colons). */
export const useSvgId = (prefix: string) => `${prefix}${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

export type RockOpts = {
  /** width and height of the shape before scaling (default 100 × 60) */
  w?: number;
  h?: number;
  /** points on the outline (default 6–10, random) */
  points?: number;
  /** 0 = every corner rounded (river stone) · 1 = every corner sharp (broken rock); default random per rock */
  sharpness?: number;
  /** cut the bottom flat so it rests on y = 0 (default true); false = a whole stone centred on (0, 0), e.g. buried */
  flatBottom?: boolean;
};

/** Outline of a random rock/blob. Returns the SVG path, its points and the bounding size. */
export const rockPath = (seed: number, o: RockOpts = {}) => {
  const r = rng(seed * 7919 + 13);
  const w = o.w ?? 100;
  const h = o.h ?? 60;
  const k = o.points ?? 6 + Math.floor(r() * 5);
  const sharp = o.sharpness ?? r();
  const flat = o.flatBottom ?? true;
  const cy = flat ? -h * 0.42 : 0;
  const phase = r() * Math.PI * 2;
  const pts: [number, number][] = [];
  for (let i = 0; i < k; i++) {
    const a = phase + ((i + (r() - 0.5) * 0.55) / k) * Math.PI * 2;
    const rad = 0.78 + r() * 0.32;
    let px = Math.cos(a) * (w / 2) * rad;
    let py = cy + Math.sin(a) * (h / 2) * rad * (flat && Math.sin(a) < 0 ? 1.25 : 1);
    if (flat) py = Math.min(py, 0);
    pts.push([px, py]);
  }
  // per corner: rounded (quadratic through the midpoints) or sharp (straight in)
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const f = (n: number) => n.toFixed(1);
  const m0 = mid(pts[k - 1], pts[0]);
  let d = `M${f(m0[0])},${f(m0[1])}`;
  for (let i = 0; i < k; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % k]);
    d += r() < sharp ? ` L${f(p[0])},${f(p[1])} L${f(m[0])},${f(m[1])}` : ` Q${f(p[0])},${f(p[1])} ${f(m[0])},${f(m[1])}`;
  }
  return { d: `${d} Z`, pts, w, h, cy };
};

/**
 * One flat-shaded rock, ~`s` px wide, base (or centre when !flatBottom) at (x, y). Light comes from the upper left:
 * a dark shadow side, a lit face, a soft highlight, and (random per seed) a crack and a few speckles.
 */
export const ProcRock: React.FC<{
  x: number;
  y: number;
  s?: number;
  seed: number;
  color?: string;
  aspect?: number;
  rotate?: number;
  flatBottom?: boolean;
  sharpness?: number;
  /** 0..1: how strong the light/shadow facets are (default 1) */
  contrast?: number;
}> = ({ x, y, s = 100, seed, color = "#3a2f63", aspect, rotate = 0, flatBottom = true, sharpness, contrast = 1 }) => {
  const id = useSvgId("rk");
  const r = rng(seed * 104729 + 7);
  const asp = aspect ?? (flatBottom ? 0.38 + r() * 0.42 : 0.5 + r() * 0.4); // buried stones: rounder, no slivers
  const shape = rockPath(seed, { w: 100, h: 100 * asp, flatBottom, sharpness });
  const k = s / 100;
  const H = shape.h;
  const crack = r() < 0.45;
  const speck = Math.floor(r() * 4);
  const cx0 = (r() - 0.5) * 30;
  // rotate only the outline: the light keeps coming from the upper left on every stone
  const rot = `rotate(${rotate} 0 ${shape.cy})`;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <defs>
        <clipPath id={id}>
          <path d={shape.d} transform={rot} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <path d={shape.d} transform={rot} fill={shadeHex(color, -0.32 * contrast)} />
        <path d={shape.d} fill={color} transform={`translate(${-8 - r() * 8} ${-H * (0.1 + r() * 0.08)}) ${rot}`} />
        <path
          d={shape.d}
          fill={shadeHex(color, 0.22 * contrast)}
          opacity={0.75}
          transform={`translate(${-22 + cx0 * 0.3} ${shape.cy - H * 0.32}) scale(${0.5 + r() * 0.15}) translate(0 ${-shape.cy}) ${rot}`}
        />
        {crack && (
          <path
            d={`M${cx0},${shape.cy - H * 0.5} l${(r() - 0.5) * 14},${H * 0.22} l${(r() - 0.5) * 16},${H * 0.2} l${(r() - 0.5) * 10},${H * 0.16}`}
            stroke={shadeHex(color, -0.45)}
            strokeWidth={2.4 / Math.max(0.5, k)}
            strokeLinecap="round"
            fill="none"
            opacity={0.8}
          />
        )}
        {Array.from({ length: speck }, (_, i) => (
          <circle
            key={i}
            cx={(r() - 0.5) * 60}
            cy={shape.cy + (r() - 0.5) * H * 0.6}
            r={1.5 + r() * 2.5}
            fill={shadeHex(color, i % 2 ? 0.25 : -0.3)}
            opacity={0.7}
          />
        ))}
      </g>
    </g>
  );
};

/**
 * Many small stones scattered in a rect (optionally clipped to any path, e.g. a ground layer). Sizes skew small
 * (lots of grit, a few bigger pebbles), stones never overlap, each has its own outline, tilt, colour and shade.
 * `resting` puts their flat side down (gravel on a seabed); default is buried (whole stones in soil).
 */
export const Pebbles: React.FC<{
  x: number;
  y: number;
  width: number;
  height: number;
  n?: number;
  seed?: number;
  /** min and max width in px */
  size?: [number, number];
  colors?: string[];
  /** restrict to this path (same coordinates as x/y) */
  clip?: string;
  resting?: boolean;
  /** 0..1: deeper stones fade towards the soil colour (pass `fadeTo`) */
  depthFade?: number;
  fadeTo?: string;
  opacity?: number;
}> = ({
  x,
  y,
  width,
  height,
  n = 60,
  seed = 1,
  size = [8, 30],
  colors = ["#5a3a78", "#674785", "#4c3068", "#73548f"],
  clip,
  resting = false,
  depthFade = 0,
  fadeTo,
  opacity = 1,
}) => {
  const id = useSvgId("pb");
  const r = rng(seed * 31337 + 5);
  const stones: { x: number; y: number; s: number; c: string; rot: number; sd: number }[] = [];
  for (let tries = 0; stones.length < n && tries < n * 30; tries++) {
    const s = size[0] + (size[1] - size[0]) * Math.pow(r(), 1.5);
    const px = x + r() * width;
    const py = y + r() * height;
    if (stones.some((q) => Math.hypot(q.x - px, q.y - py) < (q.s + s) * 0.55)) continue;
    let c = colors[Math.floor(r() * colors.length)];
    c = shadeHex(c, (r() - 0.5) * 0.25);
    if (depthFade && fadeTo) {
      const k = ((py - y) / height) * depthFade;
      c = mixHex(c, fadeTo, k);
    }
    stones.push({ x: px, y: py, s, c, rot: resting ? (r() - 0.5) * 16 : r() * 360, sd: Math.floor(r() * 1e6) });
  }
  return (
    <g opacity={opacity}>
      {clip && (
        <defs>
          <clipPath id={id}>
            <path d={clip} />
          </clipPath>
        </defs>
      )}
      <g clipPath={clip ? `url(#${id})` : undefined}>
        {stones.map((q) => (
          <ProcRock key={q.sd} x={q.x} y={q.y} s={q.s} seed={q.sd} color={q.c} rotate={q.rot} flatBottom={resting} contrast={q.s < 10 ? 0.8 : 1.2} />
        ))}
      </g>
    </g>
  );
};

/** Mix two #rrggbb colours (k = 0 → a, 1 → b). */
export const mixHex = (a: string, b: string, k: number) => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = [16, 8, 0].map((sh) => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
};
