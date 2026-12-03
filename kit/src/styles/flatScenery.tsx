import React from "react";
import { rng } from "../three/textures";
import { FLAT2 } from "./flatKit";
import { ProcRock } from "./flatProcedural";

/**
 * Flat-space scenery: the background life that keeps a scene from feeling empty (style brief §3–§4).
 * All SVG, all deterministic: animate by passing `t` (seconds). Sizes are in scene pixels.
 * Pieces: Moon, FlatCloud, CloudLayer, Skyline, StreetLamp, Tree, FlatCar, Person, Fish, FishSchool,
 * Seaweed, Bubbles, Rock, LightRays, Ship, WaterSurface.
 */

/** Full moon with a soft halo and craters, radius r. */
export const Moon: React.FC<{ x: number; y: number; r?: number }> = ({ x, y, r = 46 }) => (
  <g>
    <circle cx={x} cy={y} r={r * 2.2} fill="#fff6d8" opacity={0.06} />
    <circle cx={x} cy={y} r={r * 1.5} fill="#fff6d8" opacity={0.08} />
    <circle cx={x} cy={y} r={r} fill="#fff1c4" />
    <circle cx={x + r * 0.35} cy={y - r * 0.2} r={r * 0.85} fill={FLAT2.sky} opacity={0.0} />
    <circle cx={x - r * 0.3} cy={y - r * 0.25} r={r * 0.16} fill="#ead9a4" />
    <circle cx={x + r * 0.25} cy={y + r * 0.3} r={r * 0.22} fill="#ead9a4" />
    <circle cx={x + r * 0.4} cy={y - r * 0.35} r={r * 0.1} fill="#ead9a4" />
  </g>
);

/** One flat cloud, width ≈ 3 × s. variant: 0 classic · 1 long and low · 2 tall puffy. */
export const FlatCloud: React.FC<{ x: number; y: number; s?: number; color?: string; opacity?: number; variant?: number }> = ({
  x,
  y,
  s = 60,
  color = "#3b2f7e",
  opacity = 0.9,
  variant = 0,
}) => {
  const v = variant % 3;
  return (
    <g opacity={opacity}>
      {v === 0 && (
        <>
          <rect x={x - s * 1.5} y={y - s * 0.1} width={s * 3} height={s * 0.6} rx={s * 0.3} fill={color} />
          <circle cx={x - s * 0.7} cy={y} r={s * 0.5} fill={color} />
          <circle cx={x} cy={y - s * 0.25} r={s * 0.7} fill={color} />
          <circle cx={x + s * 0.75} cy={y + s * 0.05} r={s * 0.45} fill={color} />
        </>
      )}
      {v === 1 && (
        <>
          <rect x={x - s * 2} y={y} width={s * 4} height={s * 0.45} rx={s * 0.22} fill={color} />
          <circle cx={x - s * 0.9} cy={y + s * 0.05} r={s * 0.32} fill={color} />
          <circle cx={x + s * 0.1} cy={y - s * 0.05} r={s * 0.42} fill={color} />
          <circle cx={x + s * 1.1} cy={y + s * 0.08} r={s * 0.3} fill={color} />
        </>
      )}
      {v === 2 && (
        <>
          <rect x={x - s} y={y} width={s * 2} height={s * 0.6} rx={s * 0.3} fill={color} />
          <circle cx={x - s * 0.4} cy={y} r={s * 0.55} fill={color} />
          <circle cx={x + s * 0.2} cy={y - s * 0.45} r={s * 0.6} fill={color} />
          <circle cx={x + s * 0.55} cy={y + s * 0.05} r={s * 0.45} fill={color} />
          <circle cx={x - s * 0.1} cy={y - s * 0.8} r={s * 0.35} fill={color} />
        </>
      )}
    </g>
  );
};

/** A drifting row of clouds that wraps around horizontally. */
export const CloudLayer: React.FC<{
  t: number;
  y: number;
  width: number;
  count?: number;
  speed?: number;
  s?: number;
  color?: string;
  opacity?: number;
  seed?: number;
  x0?: number;
}> = ({ t, y, width, count = 5, speed = 12, s = 60, color, opacity, seed = 3, x0 = 0 }) => {
  const r = rng(seed);
  const cl = Array.from({ length: count }, (_, i) => ({ x: (i + r() * 0.6) * (width / count), dy: (r() - 0.5) * s * 1.2, k: 0.7 + r() * 0.6 }));
  return (
    <g>
      {cl.map((c, i) => {
        const xx = x0 + ((((c.x + t * speed * c.k) % width) + width) % width) - s * 2;
        return <FlatCloud key={i} x={xx} y={y + c.dy} s={s * c.k} color={color} opacity={opacity} variant={variantOf(i, 3, seed)} />;
      })}
    </g>
  );
};

/** Far city skyline with windows that switch on and off slowly. Base line at y. */
export const Skyline: React.FC<{ x: number; y: number; width: number; t: number; color?: string; seed?: number; height?: number }> = ({
  x,
  y,
  width,
  t,
  color = "#251a5c",
  seed = 9,
  height = 220,
}) => {
  const r = rng(seed);
  const bs: { x: number; w: number; h: number }[] = [];
  for (let xx = 0; xx < width; ) {
    const w = 40 + r() * 70;
    bs.push({ x: xx, w, h: height * (0.35 + r() * 0.65) });
    xx += w + 6 + r() * 14;
  }
  return (
    <g>
      {bs.map((b, i) => (
        <g key={i}>
          <rect x={x + b.x} y={y - b.h} width={b.w} height={b.h} fill={color} />
          {Array.from({ length: Math.floor(b.h / 26) }, (_, row) =>
            Array.from({ length: Math.max(1, Math.floor(b.w / 22)) }, (_, col) => {
              const seedv = Math.sin(i * 12.9 + row * 78.2 + col * 37.7) * 43758.5;
              const on = (seedv - Math.floor(seedv) + Math.floor(t / 7 + (seedv % 3))) % 1 > 0.55;
              return on ? (
                <rect
                  key={`${row}-${col}`}
                  x={x + b.x + 8 + col * 22}
                  y={y - b.h + 12 + row * 26}
                  width={9}
                  height={11}
                  rx={1.5}
                  fill="#ffd56b"
                  opacity={0.75}
                />
              ) : null;
            }),
          )}
        </g>
      ))}
    </g>
  );
};

/** Street lamp, 140 tall at s = 1, foot at (x, y), with a soft warm pool of light. */
export const StreetLamp: React.FC<{ x: number; y: number; s?: number; flicker?: number }> = ({ x, y, s = 1, flicker = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-60,0 L-14,-118 L14,-118 L60,0 Z" fill="#ffd56b" opacity={0.08 * flicker} />
    <rect x={-3} y={-130} width={6} height={130} rx={3} fill="#4b3f7d" />
    <rect x={-14} y={-136} width={28} height={10} rx={5} fill="#5b4f95" />
    <circle cx={0} cy={-124} r={7} fill="#ffe08a" />
    <circle cx={0} cy={-124} r={16} fill="#ffe08a" opacity={0.25 * flicker} />
  </g>
);

/**
 * Pick a stable variant for item i of a repeated set (rocks, plants, fish…): never the same shape twice in a row.
 * Rule (docs/guide/styles/flat-space.md "Variation"): multiples always vary in shape, size, colour, rotation and timing.
 */
export const variantOf = (i: number, n: number, seed = 0) => {
  const v = Math.floor(Math.abs(Math.sin((i + 1) * 12.9898 + seed * 78.233)) * 43758.5453) % n;
  return v === Math.floor(Math.abs(Math.sin(i * 12.9898 + seed * 78.233)) * 43758.5453) % n ? (v + 1) % n : v;
};

/** Flat tree, ~120 tall at s = 1, foot at (x, y), swaying with t. variant: 0 round · 1 pine · 2 tall bush · 3 small lollipop. */
export const Tree: React.FC<{ x: number; y: number; s?: number; t?: number; color?: string; variant?: number }> = ({
  x,
  y,
  s = 1,
  t = 0,
  color = "#2f8f6a",
  variant = 0,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${Math.sin(t * 1.3 + x) * 1.5})`}>
    <rect x={-5} y={-50} width={10} height={50} rx={4} fill="#5a3b4f" />
    {variant % 4 === 0 && (
      <>
        <circle cx={0} cy={-82} r={40} fill={color} />
        <circle cx={14} cy={-82} r={26} fill="#000" opacity={0.12} />
        <circle cx={-12} cy={-96} r={12} fill="#fff" opacity={0.1} />
      </>
    )}
    {variant % 4 === 1 && (
      <>
        <path d="M-38,-40 L0,-110 L38,-40 Z" fill={color} />
        <path d="M-30,-72 L0,-140 L30,-72 Z" fill={color} />
        <path d="M0,-140 L30,-72 L0,-72 Z M0,-110 L38,-40 L0,-40 Z" fill="#000" opacity={0.12} />
      </>
    )}
    {variant % 4 === 2 && (
      <>
        <ellipse cx={0} cy={-95} rx={28} ry={55} fill={color} />
        <ellipse cx={10} cy={-90} rx={16} ry={44} fill="#000" opacity={0.12} />
        <circle cx={-10} cy={-120} r={8} fill="#fff" opacity={0.1} />
      </>
    )}
    {variant % 4 === 3 && (
      <>
        <circle cx={0} cy={-66} r={26} fill={color} />
        <circle cx={-18} cy={-52} r={16} fill={color} />
        <circle cx={18} cy={-54} r={14} fill="#000" opacity={0.12} />
      </>
    )}
  </g>
);

/** Small flat car, 120 × 50 at s = 1, wheels on y. Headlight glow to the right. */
export const FlatCar: React.FC<{ x: number; y: number; s?: number; color?: string; flip?: boolean }> = ({ x, y, s = 1, color = "#ff6b8b", flip }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
    <path d="M60,-30 L180,-12 L180,-4 L60,-22 Z" fill="#ffe08a" opacity={0.18} />
    <rect x={-60} y={-38} width={120} height={26} rx={10} fill={color} />
    <path d="M-34,-38 L-20,-58 L22,-58 L38,-38 Z" fill={color} />
    <path d="M-26,-40 L-16,-53 L-2,-53 L-2,-40 Z M4,-40 L4,-53 L18,-53 L30,-40 Z" fill="#9fd8ff" opacity={0.8} />
    <circle cx={-34} cy={-10} r={11} fill="#1b1538" />
    <circle cx={34} cy={-10} r={11} fill="#1b1538" />
    <circle cx={56} cy={-28} r={4} fill="#ffe08a" />
  </g>
);

/** A simple seated person holding a phone (screen glow), about 150 tall at s = 1, seat at (x, y). */
export const Person: React.FC<{ x: number; y: number; s?: number; t?: number; skin?: string; shirt?: string; glow?: number }> = ({
  x,
  y,
  s = 1,
  t = 0,
  skin = "#f2b48c",
  shirt = "#3fd28f",
  glow = 1,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={-34} y={-10} width={70} height={22} rx={10} fill="#3b2f7e" />
    <path d="M-26,-6 Q-30,-70 0,-84 Q30,-70 26,-6 Z" fill={shirt} />
    <circle cx={0} cy={-108 + Math.sin(t * 2) * 1.2} r={22} fill={skin} />
    <path d="M-22,-112 Q-18,-138 6,-134 Q24,-130 22,-108 Q8,-122 -22,-112 Z" fill="#3b2a52" />
    <path d="M18,-52 Q40,-44 34,-70" stroke={skin} strokeWidth={9} fill="none" strokeLinecap="round" />
    <rect x={26} y={-90} width={16} height={26} rx={4} fill="#1d1747" transform="rotate(-12 34 -77)" />
    <rect x={28} y={-88} width={12} height={20} rx={3} fill="#9fe7ff" opacity={0.9} transform="rotate(-12 34 -77)" />
    <circle cx={34} cy={-80} r={30} fill="#9fe7ff" opacity={0.12 * glow} />
  </g>
);

const FISH_COLORS = ["#ff9f5a", "#ffb36b", "#ff7f9e", "#ffd56b", "#7fd8ff", "#c99bff"];

/** One fish, ~60 long at s = 1, swimming right (flip for left), tail wagging with t. variant: 0 oval · 1 slim · 2 round striped · 3 angular. */
export const Fish: React.FC<{ x: number; y: number; s?: number; t?: number; color?: string; flip?: boolean; variant?: number }> = ({
  x,
  y,
  s = 1,
  t = 0,
  color = "#ff9f5a",
  flip,
  variant = 0,
}) => {
  const wag = Math.sin(t * 9) * 4;
  const v = variant % 4;
  const body = [
    <ellipse key="b" cx={0} cy={0} rx={32} ry={15} fill={color} />,
    <ellipse key="b" cx={2} cy={0} rx={40} ry={9} fill={color} />,
    <circle key="b" cx={0} cy={0} r={20} fill={color} />,
    <path key="b" d="M-30,0 L4,-18 L34,0 L4,18 Z" fill={color} />,
  ][v];
  const tailX = [-30, -36, -18, -28][v];
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d={`M${tailX},0 L${tailX - 16},${-12 + wag} L${tailX - 12},0 L${tailX - 16},${12 + wag} Z`} fill={color} />
      {body}
      {v === 2 && [-6, 6].map((sx) => <rect key={sx} x={sx - 2} y={-18} width={4} height={36} rx={2} fill="#fff" opacity={0.35} />)}
      {v !== 2 && <path d="M-6,-12 L6,-22 L14,-10 Z" fill={color} />}
      <circle cx={[18, 26, 10, 18][v]} cy={-3} r={3} fill={FLAT2.ink} />
    </g>
  );
};

/**
 * A small school of fish crossing a region left→right, centred vertically on y. The school only ever swims inside
 * [x0, x0 + width] (bounded motion: it enters and leaves at the region's edges, never over land); each fish gets its
 * own variant, colour, size and wiggle.
 */
export const FishSchool: React.FC<{
  t: number;
  y: number;
  width: number;
  x0?: number;
  n?: number;
  speed?: number;
  color?: string;
  seed?: number;
  s?: number;
}> = ({ t, y, width, x0 = 0, n = 6, speed = 60, color, seed = 5, s = 0.6 }) => {
  const r = rng(seed);
  const f = Array.from({ length: n }, (_, i) => ({
    dx: r() * 220,
    dy: (r() - 0.5) * 120,
    k: 0.75 + r() * 0.5,
    v: variantOf(i, 4, seed),
    c: FISH_COLORS[Math.floor(r() * FISH_COLORS.length)],
  }));
  const head = x0 + ((t * speed) % (width + 260));
  const id = `fs${seed}_${Math.round(x0)}_${Math.round(y)}`;
  return (
    <g>
      <clipPath id={id}>
        <rect x={x0} y={y - 400} width={width} height={800} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {f.map((q, i) => (
          <Fish key={i} x={head - q.dx} y={y + q.dy + Math.sin(t * 2 + i) * 6} s={s * q.k} t={t + i} color={color ?? q.c} variant={q.v} />
        ))}
      </g>
    </g>
  );
};

/** Swaying sea plant, h tall, foot at (x, y). variant: 0 strand · 1 kelp with leaves · 2 grass clump · 3 branching coral. */
export const Seaweed: React.FC<{ x: number; y: number; h?: number; t?: number; color?: string; variant?: number }> = ({
  x,
  y,
  h = 120,
  t = 0,
  color = "#2fae7a",
  variant = 0,
}) => {
  const sw = Math.sin(t * 1.4 + x * 0.01) * 14;
  const strand = (dx: number, hh: number, w: number, k = 1) => (
    <path
      key={`${dx}-${hh}`}
      d={`M${x + dx},${y} C${x + dx + sw * k},${y - hh * 0.35} ${x + dx - sw * k},${y - hh * 0.7} ${x + dx + sw * 1.4 * k},${y - hh}`}
      stroke={color}
      strokeWidth={w}
      fill="none"
      strokeLinecap="round"
    />
  );
  const v = variant % 4;
  if (v === 1)
    return (
      <g>
        {strand(0, h, 7)}
        {[0.3, 0.5, 0.7, 0.88].map((k, i) => (
          <ellipse
            key={k}
            cx={x + sw * (k < 0.5 ? k : 1.4 - k) + (i % 2 ? 10 : -10)}
            cy={y - h * k}
            rx={10}
            ry={5}
            fill={color}
            transform={`rotate(${i % 2 ? 30 : -30} ${x} ${y - h * k})`}
          />
        ))}
      </g>
    );
  if (v === 2) return <g>{[-10, 0, 10].map((dx, i) => strand(dx, h * (0.45 + 0.15 * i), 6, 0.6))}</g>;
  if (v === 3)
    return (
      <g stroke="#ff8fb1" strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.9}>
        <path d={`M${x},${y} L${x + sw * 0.2},${y - h * 0.5}`} />
        <path
          d={`M${x + sw * 0.2},${y - h * 0.5} L${x - 20 + sw * 0.3},${y - h * 0.8} M${x + sw * 0.2},${y - h * 0.5} L${x + 22 + sw * 0.3},${y - h * 0.75}`}
        />
        <path d={`M${x + sw * 0.1},${y - h * 0.3} L${x - 18},${y - h * 0.45}`} />
      </g>
    );
  return strand(0, h, 10);
};

/** Rising bubbles in a column, wrapping from y0 up to y1. */
export const Bubbles: React.FC<{ x: number; y0: number; y1: number; t: number; n?: number; seed?: number }> = ({ x, y0, y1, t, n = 6, seed = 2 }) => {
  const r = rng(seed);
  const b = Array.from({ length: n }, () => ({ o: r(), dx: (r() - 0.5) * 30, rad: 3 + r() * 6, v: 0.6 + r() * 0.6 }));
  return (
    <g>
      {b.map((q, i) => {
        const k = (q.o + t * 0.08 * q.v) % 1;
        return (
          <circle
            key={i}
            cx={x + q.dx + Math.sin(t * 2 + i) * 6}
            cy={y0 - (y0 - y1) * k}
            r={q.rad}
            fill="none"
            stroke="#bfe9ff"
            strokeWidth={2}
            opacity={0.6 * (1 - k)}
          />
        );
      })}
    </g>
  );
};

const ROCKS = [
  ["M-50,0 Q-46,-34 -10,-40 Q30,-44 48,-14 L52,0 Z", "M10,-41 Q34,-38 48,-14 L52,0 L20,0 Z"], // lumpy
  ["M-40,0 Q-44,-46 0,-50 Q42,-46 40,0 Z", "M8,-50 Q42,-46 40,0 L14,0 Z"], // round boulder
  ["M-62,0 L-52,-16 L40,-22 L60,-6 L62,0 Z", "M20,-21 L40,-22 L60,-6 L62,0 L30,0 Z"], // flat slab
  ["M-36,0 L-20,-30 L4,-58 L30,-26 L42,0 Z", "M4,-58 L30,-26 L42,0 L14,0 Z"], // pointy
];
/**
 * Flat rock, ~100 wide at s = 1, base at (x, y). Give `seed` for a generated, one-of-a-kind rock (ProcRock: own
 * outline, facets, crack, speckles): use that whenever there is more than one. `variant` (0 lumpy · 1 round · 2 flat
 * slab · 3 pointy) is the old fixed set, kept for existing scenes.
 */
export const Rock: React.FC<{ x: number; y: number; s?: number; color?: string; variant?: number; flip?: boolean; seed?: number }> = ({
  x,
  y,
  s = 1,
  color = "#3a2f63",
  variant = 0,
  flip,
  seed,
}) => {
  if (seed !== undefined) return <ProcRock x={x} y={y} s={100 * s} seed={seed} color={color} />;
  const [body, shade] = ROCKS[variant % 4];
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d={body} fill={color} />
      <path d={shade} fill="#000" opacity={0.15} />
      {variant % 4 === 3 && <path d="M2,-40 L-4,-26 L4,-16" stroke="#000" strokeOpacity={0.25} strokeWidth={2.5} fill="none" />}
    </g>
  );
};

/** Old flat light shafts (one flat trapezoid each). @deprecated use GodRays (flatFx): soft, layered, each ray different. */
export const LightRays: React.FC<{ x: number; y: number; width: number; height: number; t: number; n?: number }> = ({ x, y, width, height, t, n = 4 }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const xx = x + ((i + 0.5) / n) * width;
      const o = 0.03 + 0.025 * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 1.7));
      return <path key={i} d={`M${xx},${y} L${xx + 90},${y} L${xx + 30 + i * 18},${y + height} L${xx - 70},${y + height} Z`} fill="#fff" opacity={o} />;
    })}
  </g>
);

/** Flat ship hull + cabin, 240 wide at s = 1, waterline at y, bobbing with t. */
export const Ship: React.FC<{ x: number; y: number; s?: number; t?: number; color?: string }> = ({ x, y, s = 1, t = 0, color = "#ff5f7e" }) => (
  <g transform={`translate(${x} ${y + Math.sin(t * 1.6) * 3}) scale(${s}) rotate(${Math.sin(t * 1.2) * 1.5})`}>
    <path d="M-120,-30 L120,-30 L92,18 L-92,18 Z" fill={color} />
    <path d="M40,-30 L120,-30 L92,18 L60,18 Z" fill="#000" opacity={0.15} />
    <rect x={-50} y={-70} width={90} height={42} rx={8} fill="#f4f1ff" />
    {[-36, -12, 12].map((wx) => (
      <rect key={wx} x={wx} y={-60} width={14} height={12} rx={3} fill="#ffd56b" />
    ))}
    <rect x={14} y={-96} width={14} height={28} rx={4} fill="#3b2f7e" />
  </g>
);

/** Animated water surface line with small waves; fill below = sea colour handled by the scene. */
export const WaterSurface: React.FC<{ x: number; y: number; width: number; t: number; color?: string }> = ({ x, y, width, t, color = "#8fd3ff" }) => {
  let d = `M${x},${y}`;
  for (let xx = 0; xx <= width; xx += 20) d += ` L${x + xx},${y + Math.sin(xx / 60 + t * 2) * 4}`;
  return <path d={d} stroke={color} strokeWidth={4} fill="none" opacity={0.55} />;
};
