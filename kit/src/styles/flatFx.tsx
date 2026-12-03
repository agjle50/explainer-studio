import React from "react";
import { noise2D, noise3D } from "@remotion/noise";
import { rng } from "../three/textures";
import { useSvgId } from "./flatProcedural";

/**
 * Flat-style effects toolkit: the "after effects" layer for 2D scenes. Light is never a flat shape here: it has a
 * soft edge, a falloff, and it moves. Everything is deterministic (seeded noise from @remotion/noise, driven by `t`
 * in seconds), SVG/CSS only (no extra renderer), and safe for chunked renders.
 *
 *   <GodRays/>       soft volumetric light shafts: each one different (width, angle, length, brightness), drifting
 *                    and breathing on noise, with a glowing source at the surface
 *   <Caustics/>      the moving net of light on a seabed or under water (two noise layers sliding against each other)
 *   <Motes/>         floating dust / plankton / sparkles, noise-driven, bounded to their region, each unique
 *   <LightPool/>     soft radial light (lamps, windows, screens) with optional flicker
 *   <Haze/>          drifting fog bands for depth
 *   <Grain/>         animated film grain over a whole frame (HTML overlay)
 *   <Vignette/>      darkened corners (HTML overlay)
 *   <Bloom/>         glow around its children (blurred copy, screen-blended); use on small hero elements only
 *   <Graded/>        colour grade for a whole shot (CSS filter)
 * Render cost: Caustics and Grain use feTurbulence; measure with tools/setup/benchmark.mjs or a 96-frame render.
 */

/** Seeded organic value in [-1, 1] that changes smoothly with t (re-export-free helper over @remotion/noise). */
export const organic = (seed: string | number, t: number, speed = 0.3, offset = 0) => noise2D(String(seed), t * speed, offset);

const useId = (prefix: string, seed: number | string) => useSvgId(`${prefix}${seed}`);

/**
 * Volumetric light shafts from a surface (sunlight through water, light through a window or fog). (x, y) = where the
 * light enters, `width` = how far the rays spread along it, `length` = how deep they reach. Each ray is built like real
 * light: a wide faint halo, a brighter core, and a few thin fibres inside it, all fading with depth and drifting and
 * breathing on their own noise. Every ray differs (width, tilt, length, brightness, fibres). Optional: `floorY` adds the
 * soft lit pools where rays land, `dust` lights particles that float inside the beams (the volumetric look).
 */
export const GodRays: React.FC<{
  x: number;
  y: number;
  width: number;
  length: number;
  t: number;
  n?: number;
  seed?: number;
  color?: string;
  tilt?: number;
  intensity?: number;
  /** y of the floor the rays land on: adds a soft pool of light under each ray */
  floorY?: number;
  /** particles per ray lit by the beam (0 = none) */
  dust?: number;
}> = ({ x, y, width, length, t, n = 7, seed = 1, color = "#d8f4ff", tilt = 14, intensity = 1, floorY, dust = 4 }) => {
  const id = useId("rays", seed);
  const r = rng(seed);
  const rays = Array.from({ length: n }, (_, i) => ({
    u: (i + 0.15 + r() * 0.7) / n,
    w: 22 + r() * 80,
    spread: 1.5 + r() * 1.9,
    len: 0.55 + r() * 0.45,
    tilt: tilt + (r() - 0.5) * 10,
    base: 0.3 + r() * 0.7,
    fibres: Array.from({ length: 1 + Math.floor(r() * 3) }, () => ({ at: r() - 0.5, w: 2 + r() * 5, o: 0.35 + r() * 0.5 })),
    motes: Array.from({ length: dust }, () => ({ v: r(), u: r() - 0.5, s: 1.2 + r() * 2.6, sp: 0.5 + r() })),
    k: i,
  }));
  // geometry of one ray at time t (all layers share it so they stay aligned)
  const geo = rays.map((q) => {
    const drift = organic(`${seed}-d${q.k}`, t, 0.12) * 40;
    const pulse = q.base * (0.5 + 0.5 * (0.5 + 0.5 * organic(`${seed}-p${q.k}`, t, 0.35)));
    const x0 = x + q.u * width + drift;
    const L = floorY !== undefined ? floorY - y : length * q.len; // with a floor every ray reaches it (pools sit on the floor)
    const dx = Math.tan((q.tilt * Math.PI) / 180) * L;
    const w0 = q.w * (0.85 + 0.15 * organic(`${seed}-w${q.k}`, t, 0.2));
    const quad = (k: number, at = 0) => {
      const top = w0 * k;
      const bot = w0 * q.spread * k;
      const ox = at * w0;
      const oxb = at * w0 * q.spread;
      return `M${x0 + ox - top / 2},${y} L${x0 + ox + top / 2},${y} L${x0 + dx + oxb + bot / 2},${y + L} L${x0 + dx + oxb - bot / 2},${y + L} Z`;
    };
    return { q, pulse, x0, L, dx, w0, quad };
  });
  return (
    <g style={{ mixBlendMode: "screen" }} clipPath={`url(#${id}-clip)`}>
      <defs>
        {/* light only exists below the surface it enters through: nothing glows up into the air */}
        <clipPath id={`${id}-clip`}>
          <rect x={x - width - 400} y={y} width={width * 3 + 800} height={length + 400} />
        </clipPath>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={0.7 * intensity} />
          <stop offset="0.18" stopColor={color} stopOpacity={0.42 * intensity} />
          <stop offset="0.6" stopColor={color} stopOpacity={0.14 * intensity} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
        <filter id={`${id}-halo`} x="-60%" y="-10%" width="220%" height="120%">
          <feGaussianBlur stdDeviation="28 10" />
        </filter>
        <filter id={`${id}-core`} x="-50%" y="-10%" width="200%" height="120%">
          <feGaussianBlur stdDeviation="7 3" />
        </filter>
        <filter id={`${id}-fib`} x="-50%" y="-10%" width="200%" height="120%">
          <feGaussianBlur stdDeviation="2 1" />
        </filter>
        <radialGradient id={`${id}-src`}>
          <stop offset="0" stopColor={color} stopOpacity={0.55 * intensity} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </radialGradient>
      </defs>
      {/* halo: wide, faint, very soft */}
      <g filter={`url(#${id}-halo)`}>
        {geo.map((g) => (
          <path key={g.q.k} d={g.quad(2.4)} fill={`url(#${id}-g)`} opacity={g.pulse * 0.45} />
        ))}
      </g>
      {/* core: the beam itself */}
      <g filter={`url(#${id}-core)`}>
        {geo.map((g) => (
          <path key={g.q.k} d={g.quad(1)} fill={`url(#${id}-g)`} opacity={g.pulse} />
        ))}
      </g>
      {/* fibres: thin brighter streaks inside each beam, each breathing on its own */}
      <g filter={`url(#${id}-fib)`}>
        {geo.flatMap((g) =>
          g.q.fibres.map((fb, j) => (
            <path
              key={`${g.q.k}-${j}`}
              d={g.quad(fb.w / g.w0, fb.at * 0.8)}
              fill={`url(#${id}-g)`}
              opacity={g.pulse * fb.o * (0.6 + 0.4 * organic(`${seed}-f${g.q.k}-${j}`, t, 0.5))}
            />
          )),
        )}
      </g>
      {/* lit pools where rays land */}
      {floorY !== undefined &&
        geo.map((g) => (
          <ellipse
            key={g.q.k}
            cx={g.x0 + g.dx}
            cy={y + g.L}
            rx={g.w0 * g.q.spread * 0.75}
            ry={g.w0 * g.q.spread * 0.12 + 6}
            fill={`url(#${id}-src)`}
            opacity={g.pulse * 0.9}
          />
        ))}
      {/* dust floating inside the beams, lit only while in the light */}
      {geo.flatMap((g) =>
        g.q.motes.map((m, j) => {
          const v = (m.v + t * 0.012 * m.sp) % 1;
          const wv = g.w0 * (1 + (g.q.spread - 1) * v);
          const px = g.x0 + g.dx * v + m.u * wv * 0.8 + organic(`${seed}-m${g.q.k}-${j}`, t, 0.15) * 8;
          const py = y + g.L * v;
          const fade = Math.min(1, v / 0.1, (1 - v) / 0.25) * (1 - v * 0.6);
          return <circle key={`${g.q.k}-${j}`} cx={px} cy={py} r={m.s} fill={color} opacity={Math.max(0, fade) * g.pulse * 0.8} />;
        }),
      )}
      <ellipse cx={x + width / 2} cy={y} rx={width * 0.55} ry={46} fill={`url(#${id}-src)`} opacity={0.8 + 0.2 * organic(`${seed}-s`, t, 0.3)} />
    </g>
  );
};

/**
 * Moving caustic light (the bright web sunlight makes through waves) inside a rect, brightest at the top and fading
 * with depth (`fade`). Two noise layers slide against each other, so the web keeps changing. Blend: screen.
 * Note: the noise is generated in the element's own coordinates, so the layers are moved with a transform (moving
 * x/y would only move the window, not the pattern).
 */
export const Caustics: React.FC<{
  x: number;
  y: number;
  width: number;
  height: number;
  t: number;
  seed?: number;
  opacity?: number;
  scale?: number;
  fade?: boolean;
}> = ({ x, y, width, height, t, seed = 3, opacity = 0.06, scale = 1, fade = true }) => {
  const id = useId("caus", seed);
  const a = t * 18 * scale;
  return (
    <g style={{ mixBlendMode: "screen" }} opacity={opacity}>
      <defs>
        <clipPath id={`${id}-c`}>
          <rect x={x} y={y} width={width} height={height} />
        </clipPath>
        <linearGradient id={`${id}-mg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity={fade ? 0 : 1} />
        </linearGradient>
        <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x={x} y={y} width={width} height={height}>
          <rect x={x} y={y} width={width} height={height} fill={`url(#${id}-mg)`} />
        </mask>
        {[0, 1].map((k) => (
          <filter key={k} id={`${id}-f${k}`}>
            <feTurbulence
              type="turbulence"
              baseFrequency={k ? `${0.011 / scale} ${0.022 / scale}` : `${0.014 / scale} ${0.018 / scale}`}
              numOctaves={2}
              seed={seed + k}
            />
            {/* keep only the thin bright veins: invert the turbulence and push its contrast up */}
            <feColorMatrix type="matrix" values="0 0 0 0 0.8  0 0 0 0 0.95  0 0 0 0 1  -2.6 -2.6 -2.6 0 2.2" />
          </filter>
        ))}
      </defs>
      <g clipPath={`url(#${id}-c)`} mask={`url(#${id}-m)`}>
        {[
          [a, a * 0.4, 0, 1],
          [-a * 0.8, a * 0.2, 1, 0.7],
        ].map(([dx, dy, k, o]) => (
          // the group moves the noise; the rect is shifted back so it keeps covering the window
          <g key={k} transform={`translate(${dx} ${dy})`}>
            <rect x={x - 100 - dx} y={y - 100 - dy} width={width + 200} height={height + 200} filter={`url(#${id}-f${k})`} opacity={o} />
          </g>
        ))}
      </g>
    </g>
  );
};

/**
 * Floating particles inside a region: dust in light, plankton in water, sparkles in space. Every mote has its own size,
 * brightness, drift path (noise) and twinkle; positions wrap only inside the region, fading at its edges (bounded).
 */
export const Motes: React.FC<{
  x: number;
  y: number;
  width: number;
  height: number;
  t: number;
  n?: number;
  seed?: number;
  color?: string;
  size?: number;
  rise?: number;
}> = ({ x, y, width, height, t, n = 40, seed = 7, color = "#e8f7ff", size = 3, rise = 6 }) => {
  const r = rng(seed);
  const ms = Array.from({ length: n }, (_, i) => ({ u: r(), v: r(), s: size * (0.4 + r() * 1.2), o: 0.25 + r() * 0.6, k: i, sp: 0.6 + r() * 0.8 }));
  return (
    <g>
      {ms.map((m) => {
        const px = x + ((((m.u * width + organic(`${seed}x${m.k}`, t, 0.08 * m.sp) * 60) % width) + width) % width);
        const py = y + ((((m.v * height - t * rise * m.sp + organic(`${seed}y${m.k}`, t, 0.1 * m.sp) * 40) % height) + height) % height);
        const edge = Math.min(1, (px - x) / 40, (x + width - px) / 40, (py - y) / 40, (y + height - py) / 40);
        const tw = 0.6 + 0.4 * organic(`${seed}t${m.k}`, t, 0.8);
        return <circle key={m.k} cx={px} cy={py} r={m.s} fill={color} opacity={Math.max(0, edge) * m.o * tw} />;
      })}
    </g>
  );
};

/** Soft radial light (lamp, window, screen glow). flicker 0..1 = how much it breathes. */
export const LightPool: React.FC<{ x: number; y: number; r: number; color?: string; strength?: number; t?: number; flicker?: number; seed?: number }> = ({
  x,
  y,
  r,
  color = "#ffd56b",
  strength = 0.35,
  t = 0,
  flicker = 0,
  seed = 1,
}) => {
  const id = useId("pool", seed);
  const k = 1 + flicker * 0.15 * organic(`${seed}-f`, t, 1.2);
  return (
    <g style={{ mixBlendMode: "screen" }}>
      <defs>
        <radialGradient id={id}>
          <stop offset="0" stopColor={color} stopOpacity={strength * k} />
          <stop offset="0.45" stopColor={color} stopOpacity={strength * 0.35 * k} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r} fill={`url(#${id})`} />
    </g>
  );
};

/** Drifting fog bands for depth (each band its own height, speed, thickness). */
export const Haze: React.FC<{
  x: number;
  y: number;
  width: number;
  height: number;
  t: number;
  bands?: number;
  color?: string;
  opacity?: number;
  seed?: number;
}> = ({ x, y, width, height, t, bands = 3, color = "#8f7fd6", opacity = 0.12, seed = 2 }) => {
  const id = useId("haze", seed);
  const r = rng(seed);
  return (
    <g>
      <defs>
        <filter id={id} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
      </defs>
      <g filter={`url(#${id})`}>
        {Array.from({ length: bands }, (_, i) => {
          const yy = y + (i + 0.5) * (height / bands) + organic(`${seed}h${i}`, t, 0.05) * 20;
          const th = 18 + r() * 40;
          const dx = organic(`${seed}x${i}`, t, 0.03) * 120;
          return (
            <rect key={i} x={x + dx - 100} y={yy - th / 2} width={width + 200} height={th} rx={th / 2} fill={color} opacity={opacity * (0.6 + r() * 0.8)} />
          );
        })}
      </g>
    </g>
  );
};

/** Animated film grain over everything (HTML overlay; put it last in the shot). */
export const Grain: React.FC<{ frame: number; opacity?: number; width?: number; height?: number }> = ({
  frame,
  opacity = 0.06,
  width = 1920,
  height = 1080,
}) => (
  <svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0, mixBlendMode: "overlay", opacity, pointerEvents: "none" }}>
    <filter id={`grain-${frame % 8}`}>
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={1} seed={frame % 8} stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>
    <rect width={width} height={height} filter={`url(#grain-${frame % 8})`} />
  </svg>
);

/** Darkened corners (HTML overlay). */
export const Vignette: React.FC<{ strength?: number; color?: string }> = ({ strength = 0.55, color = "8,4,30" }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      pointerEvents: "none",
      background: `radial-gradient(ellipse at 50% 45%, rgba(${color},0) 55%, rgba(${color},${strength}) 100%)`,
    }}
  />
);

/** Glow: a blurred, screen-blended copy behind the children. Doubles their cost: use on small hero elements. */
export const Bloom: React.FC<{ radius?: number; strength?: number; seed?: number; children: React.ReactNode }> = ({
  radius = 10,
  strength = 0.8,
  seed = 0,
  children,
}) => {
  const id = useId("bloom", seed);
  return (
    <g>
      <defs>
        <filter id={id} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={radius} />
        </filter>
      </defs>
      <g filter={`url(#${id})`} opacity={strength} style={{ mixBlendMode: "screen" }}>
        {children}
      </g>
      {children}
    </g>
  );
};

/** Colour grade for a whole shot (HTML wrapper): warmth −1..1 shifts toward blue/orange. */
export const Graded: React.FC<{ saturate?: number; contrast?: number; brightness?: number; warmth?: number; children: React.ReactNode }> = ({
  saturate = 1.08,
  contrast = 1.05,
  brightness = 1,
  warmth = 0,
  children,
}) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      filter: `saturate(${saturate}) contrast(${contrast}) brightness(${brightness}) sepia(${Math.max(0, warmth) * 0.25}) hue-rotate(${warmth < 0 ? warmth * 12 : 0}deg)`,
    }}
  >
    {children}
  </div>
);

/** 3D noise helper for things that need an extra axis (e.g. per-element offsets). */
export const organic3 = (seed: string | number, x: number, y: number, t: number) => noise3D(String(seed), x, y, t);
