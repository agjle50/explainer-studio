import React from "react";
import { rng } from "../three/textures";
import { FLAT2, ShadedRect, SvgText } from "./flatKit";
import { LightPool, organic } from "./flatFx";
import { shadeHex, useSvgId } from "./flatProcedural";

/**
 * Everyday and period props in the flat-space look (2D SVG, lit from the upper left, soft light that falls off).
 * Each draws at (x, y) in the parent <svg>, sized by `s`; animate by passing props. Repeated parts (tubes, lights)
 * are generated from a `seed`, never cloned.
 *   <FlatLightSwitch/>  wall plate with a rocker; `on` 0..1
 *   <FlatLamp/>         floor lamp; `on` 0..1 lights the shade, a warm pool and the wall behind
 *   <Odometer/>         mechanical counter drums that roll and carry like the real thing; `value` may be fractional
 *   <CarDashboard/>     a night dashboard: speedometer dial + an <Odometer/> in it
 *   <Typewriter/>       a desk typewriter with paper; `text` types out with `typed` 0..1
 *   <Desk/>, <Blackboard/>  furniture for period rooms
 *   <VacuumTubeRack/>   a computer rack of glowing valves (generated: heights, glow, flicker); one can `pop`
 *   <Mainframe/>        a generic 1960s computer cabinet: spinning tape reels or a blinking light panel
 *   <PeriodRoom/>       a room backdrop: wall, panelling, floor, a night window and a warm wall light; `tint` for era
 * First used by Networking video 1 (scenes 1–3).
 */

/** Wall light switch, 80 × 130 at s = 1, centred on (x, y). */
export const FlatLightSwitch: React.FC<{ x: number; y: number; s?: number; on: number }> = ({ x, y, s = 1, on }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={-38} y={-62} width={80} height={130} rx={14} fill={FLAT2.shadow} />
    <rect x={-40} y={-65} width={80} height={130} rx={14} fill="#efe7ff" />
    <rect x={10} y={-65} width={30} height={130} rx={14} fill="#c9bde8" opacity={0.6} />
    <rect x={-18} y={-36} width={36} height={72} rx={8} fill="#d8cff2" />
    {/* the rocker tilts: top pressed when on */}
    <path d={on > 0.5 ? "M-16,-34 L16,-34 L16,0 L-16,0 Z" : "M-16,0 L16,0 L16,34 L-16,34 Z"} fill="#fff" opacity={0.95} />
    <path d={on > 0.5 ? "M-16,0 L16,0 L16,34 L-16,34 Z" : "M-16,-34 L16,-34 L16,0 L-16,0 Z"} fill="#bfb2e3" />
    <circle cx={0} cy={-50} r={3} fill="#a79ad6" />
    <circle cx={0} cy={50} r={3} fill="#a79ad6" />
    <circle cx={26} cy={-50} r={4} fill={on > 0.5 ? "#ffcf6b" : "#7c6fae"} opacity={0.4 + 0.6 * on} />
  </g>
);

/** Floor lamp, ~420 tall at s = 1, base centred at (x, y). `on` 0..1 lights it (with a breathing warm pool). */
export const FlatLamp: React.FC<{ x: number; y: number; s?: number; on: number; t?: number; seed?: number; color?: string }> = ({
  x,
  y,
  s = 1,
  on,
  t = 0,
  seed = 1,
  color = "#ffd27a",
}) => {
  const id = useSvgId("lamp");
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {on > 0.01 && (
        <>
          <LightPool x={0} y={-330} r={420} color={color} strength={0.32 * on} t={t} flicker={0.4} seed={seed} />
          <LightPool x={0} y={-6} r={170} color={color} strength={0.22 * on} t={t} flicker={0.3} seed={seed + 5} />
        </>
      )}
      <defs>
        <linearGradient id={`${id}-c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={0.45 * on} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {/* soft cone under the shade (fades with distance, never a hard shape) */}
      <path d="M-58,-300 L58,-300 L170,-10 L-170,-10 Z" fill={`url(#${id}-c)`} style={{ mixBlendMode: "screen" }} />
      <ellipse cx={0} cy={-2} rx={56} ry={10} fill="#000" opacity={0.25} />
      <rect x={-46} y={-14} width={92} height={14} rx={7} fill="#3b2f6e" />
      <rect x={-5} y={-330} width={10} height={320} rx={5} fill="#4a3d86" />
      <path d="M-70,-300 L70,-300 L46,-390 L-46,-390 Z" fill={on > 0.5 ? "#ffe2a6" : "#8e7fc4"} />
      <path d="M20,-300 L70,-300 L46,-390 L14,-390 Z" fill={FLAT2.ink} opacity={0.18} />
      <ellipse cx={0} cy={-300} rx={70} ry={8} fill={on > 0.5 ? "#fff3cf" : "#6f61a8"} opacity={0.9} />
    </g>
  );
};

/**
 * Mechanical odometer: `digits` drums in a dark window. `value` can be fractional: the ones drum rolls continuously and
 * every higher drum only turns while all the drums to its right are rolling from 9 to 0 (the real carry). `hot` lights
 * the drum(s) that are carrying right now. Each drum 46 × 70 at s = 1; centred on (x, y).
 */
export const Odometer: React.FC<{ x: number; y: number; s?: number; value: number; digits?: number; showCarry?: boolean }> = ({
  x,
  y,
  s = 1,
  value,
  digits = 3,
  showCarry = true,
}) => {
  const id = useSvgId("odo");
  const W = 46;
  const H = 70;
  const total = digits * (W + 6) - 6;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-total / 2 - 14} y={-H / 2 - 12} width={total + 28} height={H + 24} rx={12} fill="#120c2a" />
      {Array.from({ length: digits }, (_, k) => {
        const i = digits - 1 - k; // place: 0 = ones
        const p = 10 ** i;
        const below = value % p; // what the lower drums show
        const whole = Math.floor(value / p);
        // this drum turns only while every lower drum is between 9 and 10 (i.e. below > p - 1)
        const frac = i === 0 ? value - Math.floor(value) : Math.max(0, below - (p - 1));
        const d = whole % 10;
        const dx = -total / 2 + k * (W + 6);
        const carrying = showCarry && frac > 0.02 && frac < 0.98 && i > 0;
        return (
          <g key={k}>
            <clipPath id={`${id}-${k}`}>
              <rect x={dx} y={-H / 2} width={W} height={H} rx={6} />
            </clipPath>
            <rect x={dx} y={-H / 2} width={W} height={H} rx={6} fill={carrying ? "#fff4d2" : "#f4efe4"} />
            <g clipPath={`url(#${id}-${k})`}>
              {[0, 1].map((n) => (
                <text
                  key={n}
                  x={dx + W / 2}
                  y={18 - frac * H + n * H}
                  textAnchor="middle"
                  fontFamily="Poppins, sans-serif"
                  fontWeight={700}
                  fontSize={48}
                  fill="#1d1640"
                >
                  {(d + n) % 10}
                </text>
              ))}
              {/* the drum's curvature: darker top and bottom */}
              <rect x={dx} y={-H / 2} width={W} height={14} fill="#000" opacity={0.25} />
              <rect x={dx} y={H / 2 - 14} width={W} height={14} fill="#000" opacity={0.25} />
            </g>
            {carrying && <rect x={dx - 3} y={-H / 2 - 3} width={W + 6} height={H + 6} rx={8} fill="none" stroke={FLAT2.gold} strokeWidth={4} />}
          </g>
        );
      })}
    </g>
  );
};

/** A car's night dashboard (~900 × 420 at s = 1, centred on (x, y)): glowing speedometer with an odometer inside. */
export const CarDashboard: React.FC<{ x: number; y: number; s?: number; t?: number; value: number; digits?: number; speed?: number }> = ({
  x,
  y,
  s = 1,
  t = 0,
  value,
  digits = 3,
  speed = 0,
}) => {
  const a = -220 + speed * 260;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-470,210 L-470,-90 Q-470,-210 -300,-210 L300,-210 Q470,-210 470,-90 L470,210 Z" fill="#1a1238" />
      <path d="M-440,190 L-440,-80 Q-440,-180 -290,-180 L290,-180 Q440,-180 440,-80 L440,190 Z" fill="#231a4a" />
      <LightPool x={0} y={10} r={300} color="#3ee6ff" strength={0.16} t={t} flicker={0.2} seed={3} />
      <circle cx={0} cy={10} r={170} fill="#0f0a26" />
      <circle cx={0} cy={10} r={170} fill="none" stroke="#3ee6ff" strokeOpacity={0.35} strokeWidth={4} />
      {Array.from({ length: 14 }, (_, i) => {
        const ang = ((-220 + i * 20) * Math.PI) / 180;
        return (
          <line
            key={i}
            x1={Math.cos(ang) * 150}
            y1={10 + Math.sin(ang) * 150}
            x2={Math.cos(ang) * (i % 2 ? 136 : 124)}
            y2={10 + Math.sin(ang) * (i % 2 ? 136 : 124)}
            stroke="#bfefff"
            strokeWidth={i % 2 ? 2 : 4}
            opacity={0.8}
          />
        );
      })}
      <line
        x1={0}
        y1={10}
        x2={Math.cos((a * Math.PI) / 180) * 120}
        y2={10 + Math.sin((a * Math.PI) / 180) * 120}
        stroke="#ff5f7e"
        strokeWidth={6}
        strokeLinecap="round"
      />
      <circle cx={0} cy={10} r={12} fill="#ff5f7e" />
      <Odometer x={0} y={95} s={0.62} value={value} digits={digits} />
      {[-330, 330].map((dx) => (
        <g key={dx}>
          <circle cx={dx} cy={20} r={92} fill="#0f0a26" />
          <circle cx={dx} cy={20} r={92} fill="none" stroke="#ffb347" strokeOpacity={0.3} strokeWidth={3} />
          <line x1={dx} y1={20} x2={dx + (dx < 0 ? -40 : 52)} y2={-36} stroke="#ffb347" strokeWidth={4} strokeLinecap="round" opacity={0.8} />
        </g>
      ))}
    </g>
  );
};

/** Desk typewriter (~460 wide at s = 1, base centred at (x, y)). `text` appears on the paper as `typed` goes 0 → 1;
 * `glow` lights characters [from, to) (e.g. the "y" of "byte"). */
export const Typewriter: React.FC<{ x: number; y: number; s?: number; text: string; typed: number; glow?: [number, number]; t?: number; color?: string }> = ({
  x,
  y,
  s = 1,
  text,
  typed,
  glow,
  t = 0,
  color = "#3f6f6a",
}) => {
  const n = Math.floor(text.length * Math.min(1, typed) + 0.0001);
  const cw = 26;
  const carriage = -n * cw * 0.5;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={2} rx={250} ry={14} fill="#000" opacity={0.25} />
      {/* paper */}
      <g transform={`translate(${carriage} 0)`}>
        <rect x={-150} y={-330} width={300} height={190} rx={4} fill="#fbf6e6" />
        <rect x={60} y={-330} width={90} height={190} fill="#e8dfc4" opacity={0.5} />
        {[...text.slice(0, n)].map((ch, i) => {
          const hot = glow && i >= glow[0] && i < glow[1];
          return (
            <g key={i}>
              {hot && <circle cx={-120 + i * cw + 10} cy={-196} r={22} fill={FLAT2.gold} opacity={0.35 + 0.15 * Math.sin(t * 6)} />}
              <text x={-120 + i * cw} y={-186} fontFamily="Courier New, monospace" fontWeight={700} fontSize={34} fill={hot ? "#b5651d" : "#2a2238"}>
                {ch}
              </text>
            </g>
          );
        })}
        <rect x={-200} y={-160} width={400} height={26} rx={13} fill="#2c2440" />
        <circle cx={-212} cy={-147} r={18} fill="#2c2440" />
        <circle cx={212} cy={-147} r={18} fill="#2c2440" />
      </g>
      {/* body */}
      <path d="M-230,0 L-200,-140 L200,-140 L230,0 Z" fill={color} />
      <path d="M60,-140 L200,-140 L230,0 L80,0 Z" fill={FLAT2.ink} opacity={0.2} />
      {Array.from({ length: 3 }, (_, row) =>
        Array.from({ length: 10 - row }, (_, k) => (
          <circle key={`${row}-${k}`} cx={-150 + row * 16 + k * 32} cy={-92 + row * 28} r={11} fill="#f3ecd8" stroke="#1f1a2c" strokeWidth={3} />
        )),
      )}
      <rect x={-90} y={-14} width={180} height={12} rx={6} fill="#f3ecd8" />
    </g>
  );
};

/** A wooden desk, `w` wide, top surface at y (legs go down 150). */
export const Desk: React.FC<{ x: number; y: number; w?: number; color?: string }> = ({ x, y, w = 520, color = "#8a5a3c" }) => (
  <g>
    <rect x={x - w / 2 + 6} y={y + 8} width={w} height={26} rx={6} fill={FLAT2.shadow} />
    <rect x={x - w / 2} y={y} width={w} height={26} rx={6} fill={color} />
    <rect x={x - w / 2} y={y} width={w} height={6} rx={3} fill="#fff" opacity={0.12} />
    {[-1, 1].map((k) => (
      <rect key={k} x={x + k * (w / 2 - 40) - 12} y={y + 26} width={24} height={150} rx={6} fill={shadeHex(color, -0.25)} />
    ))}
    <rect x={x + w / 2 - 190} y={y + 26} width={150} height={90} rx={6} fill={shadeHex(color, -0.12)} />
    <rect x={x + w / 2 - 135} y={y + 64} width={40} height={8} rx={4} fill={shadeHex(color, 0.25)} />
  </g>
);

/** A chalkboard (w × h, top-left at x, y) with a wooden frame; children draw on it in chalk (use white/pastels). */
export const Blackboard: React.FC<{ x: number; y: number; w: number; h: number; children?: React.ReactNode }> = ({ x, y, w, h, children }) => (
  <g>
    <rect x={x - 14 + 6} y={y - 14 + 8} width={w + 28} height={h + 28} rx={10} fill={FLAT2.shadow} />
    <rect x={x - 14} y={y - 14} width={w + 28} height={h + 28} rx={10} fill="#7a4e34" />
    <rect x={x} y={y} width={w} height={h} rx={4} fill="#1f3b36" />
    <rect x={x + w * 0.62} y={y} width={w * 0.38} height={h} fill="#000" opacity={0.12} />
    <ellipse cx={x + w * 0.3} cy={y + h * 0.5} rx={w * 0.3} ry={h * 0.35} fill="#fff" opacity={0.03} />
    <rect x={x + 20} y={y + h + 6} width={w * 0.3} height={10} rx={4} fill="#5d3a26" />
    <rect x={x + 40} y={y + h + 1} width={34} height={7} rx={3} fill="#f6f2e8" />
    {children}
  </g>
);

/**
 * A rack of vacuum tubes (valves): `cols` × `rows` glowing glass bulbs on shelves, every tube generated from `seed`
 * (height, width, glow colour, flicker). `pop` = index of a tube that burns out (0..1 dark + flash at the start).
 * Rack is cols × 54 + 40 wide, rows × 120 + 30 tall at s = 1, top-left at (x, y).
 */
export const VacuumTubeRack: React.FC<{
  x: number;
  y: number;
  s?: number;
  cols?: number;
  rows?: number;
  t?: number;
  seed?: number;
  pop?: { index: number; k: number };
}> = ({ x, y, s = 1, cols = 8, rows = 4, t = 0, seed = 1, pop }) => {
  const r = rng(seed * 131 + 7);
  const W = cols * 54 + 40;
  const H = rows * 120 + 30;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={8} y={10} width={W} height={H} rx={10} fill={FLAT2.shadow} />
      <rect x={0} y={0} width={W} height={H} rx={10} fill="#3a2a4e" />
      <rect x={W * 0.66} y={0} width={W * 0.34} height={H} rx={10} fill="#000" opacity={0.18} />
      {Array.from({ length: rows }, (_, j) => (
        <g key={j}>
          <rect x={10} y={j * 120 + 118} width={W - 20} height={10} rx={3} fill="#2a1d3a" />
          {Array.from({ length: cols }, (_, i) => {
            const idx = j * cols + i;
            const h = 60 + r() * 34;
            const w = 26 + r() * 12;
            const warm = r();
            const ph = r() * 10;
            const dead = pop && pop.index === idx ? pop.k : 0;
            const fl = 0.75 + 0.25 * organic(`tube${seed}-${idx}`, t + ph, 1.3);
            const glow = (1 - dead) * fl;
            const cx = 40 + i * 54;
            const base = j * 120 + 118;
            const col = warm > 0.5 ? "#ffb347" : "#ff8a3d";
            return (
              <g key={i}>
                {glow > 0.05 && <circle cx={cx} cy={base - h * 0.45} r={w * 1.6} fill={col} opacity={0.18 * glow} />}
                <rect x={cx - w / 2} y={base - h} width={w} height={h - 8} rx={w / 2} fill="#cfe6ff" opacity={0.28} />
                <rect x={cx - w * 0.22} y={base - h * 0.62} width={w * 0.44} height={h * 0.34} rx={4} fill={col} opacity={0.25 + 0.75 * glow} />
                <rect x={cx - w * 0.36} y={base - h + 4} width={w * 0.18} height={h * 0.5} rx={3} fill="#fff" opacity={0.35} />
                <rect x={cx - w * 0.55} y={base - 10} width={w * 1.1} height={12} rx={3} fill="#1d1428" />
                {pop && pop.index === idx && pop.k > 0 && pop.k < 0.25 && (
                  <circle cx={cx} cy={base - h * 0.5} r={w * (1 + pop.k * 8)} fill="#fff" opacity={0.6 * (1 - pop.k * 4)} />
                )}
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
};

/**
 * Generic 1960s computer cabinet (no maker): 260 × 520 at s = 1, base centred at (x, y). kind "tape" = two spinning
 * tape reels; kind "lights" = a panel of blinking lamps and switches. Generated from `seed`.
 */
export const Mainframe: React.FC<{ x: number; y: number; s?: number; t?: number; seed?: number; kind?: "tape" | "lights"; color?: string }> = ({
  x,
  y,
  s = 1,
  t = 0,
  seed = 1,
  kind = "tape",
  color = "#5d6fa8",
}) => {
  const r = rng(seed * 53 + 11);
  const spin = t * (120 + r() * 120);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={2} rx={150} ry={12} fill="#000" opacity={0.25} />
      <ShadedRect x={-130} y={-520} w={260} h={520} r={10} fill={color} />
      <rect x={-130} y={-520} width={260} height={22} rx={8} fill={shadeHex(color, -0.25)} />
      {kind === "tape" ? (
        <>
          <rect x={-104} y={-470} width={208} height={250} rx={10} fill="#1a1636" />
          {[-1, 1].map((k) => (
            <g key={k} transform={`translate(${k * 50} -390) rotate(${spin * (k > 0 ? 1.15 : 1)})`}>
              <circle r={46} fill="#3a3366" />
              <circle r={36} fill="#5b4d2a" />
              {[0, 1, 2].map((q) => (
                <rect key={q} x={-4} y={-34} width={8} height={26} rx={4} fill="#1a1636" transform={`rotate(${q * 120})`} />
              ))}
              <circle r={9} fill="#cfc6ee" />
            </g>
          ))}
          <path d="M-50,-344 L-30,-260 L30,-260 L50,-344" stroke="#5b4d2a" strokeWidth={4} fill="none" />
        </>
      ) : (
        <rect x={-104} y={-470} width={208} height={250} rx={10} fill="#1a1636" />
      )}
      {Array.from({ length: kind === "tape" ? 2 : 7 }, (_, row) =>
        Array.from({ length: 8 }, (_, k) => {
          const ph = r();
          const on = Math.sin(t * (2 + ph * 5) + ph * 20) > 0.1;
          const yy = kind === "tape" ? -190 + row * 26 : -450 + row * 32;
          return <circle key={`${row}-${k}`} cx={-84 + k * 24} cy={yy} r={7} fill={on ? (ph > 0.7 ? "#ff6b6b" : "#ffd56b") : "#3a2f5c"} />;
        }),
      )}
      {Array.from({ length: 8 }, (_, k) => (
        <rect key={k} x={-88 + k * 24} y={-120} width={8} height={30} rx={3} fill="#cfc6ee" />
      ))}
      <rect x={-110} y={-70} width={220} height={40} rx={6} fill={shadeHex(color, -0.18)} />
    </g>
  );
};

/**
 * A room backdrop for period scenes and indoor shots: wall, panelling, floor, skirting, a night window (stars + moon
 * glow) and a warm wall light. Region x..x+w, y..y+h; the floor line sits at `floorY` (default 78 % down).
 * `tint` shifts the palette for an era ("warm" 1940s–60s, "cool" modern, "sepia" older).
 */
export const PeriodRoom: React.FC<{
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  floorY?: number;
  t?: number;
  tint?: "warm" | "cool" | "sepia";
  window?: number | false;
  lamp?: number | false;
  seed?: number;
}> = ({ x = 0, y = 0, w = 1920, h = 1080, floorY, t = 0, tint = "warm", window: winX = 1380, lamp: lampX = 360, seed = 1 }) => {
  const id = useSvgId("room");
  const pal =
    tint === "cool"
      ? { wall: "#2e2468", panel: "#271e5a", floor: "#1c1546", skirt: "#3a2f80", light: "#ffd27a" }
      : tint === "sepia"
        ? { wall: "#4a3446", panel: "#3e2b3c", floor: "#2b1d2a", skirt: "#5a3f50", light: "#ffcf8a" }
        : { wall: "#3f2d5c", panel: "#36264f", floor: "#24183a", skirt: "#4d3a6e", light: "#ffcf7a" };
  const fy = floorY ?? y + h * 0.78;
  return (
    <g>
      <defs>
        <clipPath id={`${id}-w`}>
          <rect x={(winX || 0) - 130} y={y + h * 0.16} width={260} height={300} rx={10} />
        </clipPath>
      </defs>
      <rect x={x} y={y} width={w} height={fy - y} fill={pal.wall} />
      {/* panelling on the lower wall */}
      <rect x={x} y={fy - 220} width={w} height={220} fill={pal.panel} />
      {Array.from({ length: Math.ceil(w / 240) }, (_, i) => (
        <rect key={i} x={x + 30 + i * 240} y={fy - 196} width={190} height={170} rx={8} fill="none" stroke="#fff" strokeOpacity={0.05} strokeWidth={4} />
      ))}
      <rect x={x} y={fy - 226} width={w} height={10} fill={pal.skirt} />
      <rect x={x} y={fy} width={w} height={y + h - fy} fill={pal.floor} />
      <rect x={x} y={fy - 14} width={w} height={14} fill={pal.skirt} />
      {Array.from({ length: Math.ceil(w / 160) }, (_, i) => (
        <line key={i} x1={x + i * 160} y1={fy} x2={x + i * 160 - 120} y2={y + h} stroke="#000" strokeOpacity={0.12} strokeWidth={3} />
      ))}
      {winX !== false && (
        <g>
          <rect x={winX - 140} y={y + h * 0.16 - 10} width={280} height={320} rx={14} fill={pal.skirt} />
          <g clipPath={`url(#${id}-w)`}>
            <rect x={winX - 130} y={y + h * 0.16} width={260} height={300} fill="#120c3a" />
            {(() => {
              const sr = rng(seed * 17 + 4);
              return Array.from({ length: 22 }, (_, i) => {
                const ph = sr() * 6;
                return (
                  <circle
                    key={i}
                    cx={winX - 130 + sr() * 260}
                    cy={y + h * 0.16 + sr() * 300}
                    r={1 + sr() * 2}
                    fill="#d9d2ff"
                    opacity={0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.5 + ph))}
                  />
                );
              });
            })()}
            <circle cx={winX + 60} cy={y + h * 0.16 + 70} r={26} fill="#fff4cf" />
            <circle cx={winX + 60} cy={y + h * 0.16 + 70} r={60} fill="#fff4cf" opacity={0.08} />
          </g>
          <rect x={winX - 4} y={y + h * 0.16} width={8} height={300} fill={pal.skirt} />
          <rect x={winX - 130} y={y + h * 0.16 + 146} width={260} height={8} fill={pal.skirt} />
        </g>
      )}
      {lampX !== false && (
        <g>
          <LightPool x={lampX} y={y + h * 0.3} r={360} color={pal.light} strength={0.24} t={t} flicker={0.3} seed={seed} />
          <rect x={lampX - 6} y={y + h * 0.3 - 4} width={12} height={40} rx={4} fill="#2a1d3a" />
          <path
            d={`M${lampX - 40},${y + h * 0.3 - 10} L${lampX + 40},${y + h * 0.3 - 10} L${lampX + 26},${y + h * 0.3 - 60} L${lampX - 26},${y + h * 0.3 - 60} Z`}
            fill="#ffe2a6"
          />
        </g>
      )}
    </g>
  );
};

/** A sign / label in a room at text size (for posters and memos); kept here so period rooms can label their walls. */
export const WallNote: React.FC<{ x: number; y: number; text: string; w?: number; rot?: number }> = ({ x, y, text, w = 220, rot = -2 }) => (
  <g transform={`rotate(${rot} ${x} ${y})`}>
    <rect x={x - w / 2 + 4} y={y - 40 + 6} width={w} height={80} rx={4} fill={FLAT2.shadow} />
    <rect x={x - w / 2} y={y - 40} width={w} height={80} rx={4} fill="#f6efd9" />
    <SvgText x={x} y={y + 10} text={text} size={26} color="#3a2f5c" />
  </g>
);

/** A diner booth at night (~760 × 520 at s = 1, floor centred at (x, y)): two bench seats, a table with a lamp over
 * it, and a window with the night outside. People sit on the benches (draw them before the table). */
export const DinerBooth: React.FC<{ x: number; y: number; s?: number; t?: number; seed?: number; children?: React.ReactNode }> = ({
  x,
  y,
  s = 1,
  t = 0,
  seed = 1,
  children,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={-300} y={-560} width={600} height={300} rx={16} fill="#18123e" />
    {Array.from({ length: 14 }, (_, i) => {
      const r = rng(seed * 31 + i);
      return (
        <circle key={i} cx={-280 + r() * 560} cy={-540 + r() * 260} r={1 + r() * 2} fill="#d9d2ff" opacity={0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.7 + i))} />
      );
    })}
    <rect x={-300} y={-560} width={600} height={300} rx={16} fill="none" stroke="#c94f6a" strokeWidth={14} />
    <rect x={-6} y={-560} width={12} height={300} fill="#c94f6a" />
    <LightPool x={0} y={-250} r={380} color="#ffcf7a" strength={0.3} t={t} flicker={0.4} seed={seed + 3} />
    <rect x={-3} y={-640} width={6} height={260} fill="#2a1d3a" />
    <path d="M-60,-380 L60,-380 L36,-430 L-36,-430 Z" fill="#ffe2a6" />
    {[-1, 1].map((k) => (
      <g key={k}>
        <rect x={k * 250 - 70} y={-330} width={140} height={330} rx={26} fill="#c94f6a" />
        <rect x={k * 250 - 70} y={-330} width={140} height={30} rx={14} fill="#fff" opacity={0.12} />
      </g>
    ))}
    {children}
    {[-1, 1].map((k) => (
      <rect key={k} x={k * 250 - 110} y={-140} width={220} height={60} rx={22} fill="#b0425b" />
    ))}
    <rect x={-170} y={-200} width={340} height={26} rx={10} fill="#e9e1d0" />
    <rect x={-14} y={-174} width={28} height={174} fill="#9aa3c7" />
    <ellipse cx={0} cy={-2} rx={80} ry={10} fill="#9aa3c7" />
  </g>
);

/** A ruler, `len` px long, top-left at (x, y), with `marks` major marks labelled every 5 (unit after the last). */
export const Ruler: React.FC<{ x: number; y: number; len: number; marks?: number; unit?: string; color?: string }> = ({
  x,
  y,
  len,
  marks = 30,
  unit = "cm",
  color = "#e8c15a",
}) => (
  <g>
    <rect x={x - 14} y={y + 8} width={len + 40} height={70} rx={8} fill={FLAT2.shadow} />
    <rect x={x - 20} y={y} width={len + 40} height={70} rx={8} fill={color} />
    <rect x={x - 20} y={y} width={len + 40} height={8} rx={4} fill="#fff" opacity={0.25} />
    {Array.from({ length: marks * 2 + 1 }, (_, i) => {
      const px = x + (i / (marks * 2)) * len;
      return <rect key={i} x={px - 1.5} y={y} width={3} height={i % 2 === 0 ? 26 : 14} fill="#5a3a10" />;
    })}
    {Array.from({ length: marks + 1 }, (_, i) =>
      i % 5 === 0 ? (
        <SvgText key={i} x={x + (i / marks) * len} y={y + 56} text={i === marks ? `${i} ${unit}` : String(i)} size={20} color="#5a3a10" weight={700} />
      ) : null,
    )}
  </g>
);

/** A stopwatch centred on (cx, cy), radius r; the hand points at `k` (0..1 of a turn); `label` inside. */
export const Stopwatch: React.FC<{ cx: number; cy: number; r?: number; k: number; label?: string; color?: string }> = ({
  cx,
  cy,
  r = 110,
  k,
  label,
  color = FLAT2.cyan,
}) => {
  const a = k * Math.PI * 2 - Math.PI / 2;
  const kk = Math.min(0.9999, Math.max(0, k));
  const ea = kk * Math.PI * 2 - Math.PI / 2;
  return (
    <g>
      <rect x={cx - r * 0.18} y={cy - r * 1.32} width={r * 0.36} height={r * 0.3} rx={6} fill="#9aa3c7" />
      <circle cx={cx + 6} cy={cy + 8} r={r} fill={FLAT2.shadow} />
      <circle cx={cx} cy={cy} r={r} fill="#e9e6f8" />
      <circle cx={cx} cy={cy} r={r * 0.86} fill="#fff" />
      {Array.from({ length: 12 }, (_, i) => {
        const aa = (i / 12) * Math.PI * 2;
        return (
          <line
            key={i}
            x1={cx + Math.cos(aa) * r * 0.74}
            y1={cy + Math.sin(aa) * r * 0.74}
            x2={cx + Math.cos(aa) * r * 0.84}
            y2={cy + Math.sin(aa) * r * 0.84}
            stroke="#3a3456"
            strokeWidth={4}
          />
        );
      })}
      {kk > 0.001 && (
        <path
          d={`M${cx},${cy} L${cx},${cy - r * 0.86} A${r * 0.86},${r * 0.86} 0 ${kk > 0.5 ? 1 : 0} 1 ${cx + Math.cos(ea) * r * 0.86},${cy + Math.sin(ea) * r * 0.86} Z`}
          fill={color}
          opacity={0.25}
        />
      )}
      <line x1={cx} y1={cy} x2={cx + Math.cos(a) * r * 0.78} y2={cy + Math.sin(a) * r * 0.78} stroke="#ff5f7e" strokeWidth={6} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={9} fill="#ff5f7e" />
      {label && <SvgText x={cx} y={cy + r * 0.5} text={label} size={r * 0.22} color="#3a3456" weight={700} />}
    </g>
  );
};

/** A washing machine (~220 × 260 at s = 1, base centred at (x, y)); `spin` 0..1 turns the drum and shakes it. */
export const WashingMachine: React.FC<{ x: number; y: number; s?: number; t?: number; spin?: number }> = ({ x, y, s = 1, t = 0, spin = 1 }) => {
  const shake = spin * Math.sin(t * 40) * 2;
  return (
    <g transform={`translate(${x + shake} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={2} rx={120} ry={10} fill="#000" opacity={0.25} />
      <ShadedRect x={-110} y={-260} w={220} h={260} r={16} fill="#e6e2f4" />
      <rect x={-110} y={-260} width={220} height={50} rx={14} fill="#cfc9e6" />
      <circle cx={-70} cy={-235} r={10} fill="#5a4c9e" />
      <rect x={20} y={-242} width={66} height={14} rx={7} fill="#3fd28f" />
      <circle cx={0} cy={-110} r={78} fill="#9aa3c7" />
      <circle cx={0} cy={-110} r={62} fill="#2a2068" />
      <g transform={`rotate(${t * 600 * spin} 0 -110)`}>
        {[0, 1, 2].map((k) => (
          <path key={k} d="M-40,-110 a40,40 0 0 1 40,-40" stroke="#5b8cff" strokeWidth={12} fill="none" transform={`rotate(${k * 120} 0 -110)`} opacity={0.7} />
        ))}
      </g>
      <ellipse cx={-20} cy={-140} rx={20} ry={10} fill="#fff" opacity={0.2} />
    </g>
  );
};

/** A fish tank (w × h, top-left at x, y): water, gravel, a plant and generated fish swimming inside. */
export const FishTank: React.FC<{ x: number; y: number; w?: number; h?: number; t?: number; seed?: number }> = ({
  x,
  y,
  w = 260,
  h = 180,
  t = 0,
  seed = 1,
}) => {
  const id = useSvgId("tank");
  const r = rng(seed * 19 + 2);
  const fish = Array.from({ length: 4 }, () => ({
    y: 0.25 + r() * 0.5,
    sp: 0.3 + r() * 0.5,
    ph: r(),
    c: ["#ff8a3d", "#ffc93b", "#ff5f7e", "#3ee6ff"][Math.floor(r() * 4)],
  }));
  return (
    <g>
      <clipPath id={`${id}-w`}>
        <rect x={x} y={y} width={w} height={h} rx={10} />
      </clipPath>
      <rect x={x} y={y} width={w} height={h} rx={10} fill="#2f7ec9" opacity={0.75} />
      <g clipPath={`url(#${id}-w)`}>
        <rect x={x} y={y + h - 22} width={w} height={22} fill="#8a6a4a" />
        <path d={`M${x + w * 0.2},${y + h - 20} q-14,-50 6,-90 q-20,40 2,90 Z`} fill="#3fd28f" />
        {fish.map((fh, i) => {
          const u = ((t * fh.sp * 0.3 + fh.ph) % 1) * 2;
          const dir = u < 1 ? 1 : -1;
          const fx = x + 20 + (u < 1 ? u : 2 - u) * (w - 40);
          const fy = y + fh.y * h + Math.sin(t * 2 + i) * 6;
          return (
            <g key={i} transform={`translate(${fx} ${fy}) scale(${dir} 1)`}>
              <ellipse cx={0} cy={0} rx={14} ry={8} fill={fh.c} />
              <path d="M-12,0 L-24,-8 L-24,8 Z" fill={fh.c} />
              <circle cx={7} cy={-2} r={2} fill="#1d1640" />
            </g>
          );
        })}
      </g>
      <rect x={x} y={y} width={w} height={h} rx={10} fill="none" stroke="#cfe9ff" strokeWidth={6} opacity={0.7} />
      <rect x={x - 10} y={y + h} width={w + 20} height={16} rx={6} fill="#3b2f6e" />
    </g>
  );
};

/** A medal (gold disc + ribbon) centred on (cx, cy), radius r; `t` makes it glint. */
export const Medal: React.FC<{ cx: number; cy: number; r?: number; t?: number }> = ({ cx, cy, r = 70, t = 0 }) => (
  <g>
    <path
      d={`M${cx - r * 0.7},${cy - r * 2.2} L${cx - r * 0.1},${cy - r * 0.6} L${cx + r * 0.3},${cy - r * 0.8} L${cx - r * 0.2},${cy - r * 2.2} Z`}
      fill="#3e7bff"
    />
    <path
      d={`M${cx + r * 0.7},${cy - r * 2.2} L${cx + r * 0.1},${cy - r * 0.6} L${cx - r * 0.3},${cy - r * 0.8} L${cx + r * 0.2},${cy - r * 2.2} Z`}
      fill="#ff5f7e"
    />
    <circle cx={cx + 5} cy={cy + 7} r={r} fill={FLAT2.shadow} />
    <circle cx={cx} cy={cy} r={r} fill="#e8b83a" />
    <circle cx={cx} cy={cy} r={r * 0.78} fill="#f6cf5a" />
    <circle cx={cx} cy={cy} r={r * 0.78} fill="none" stroke="#c99a26" strokeWidth={4} />
    <path
      d={`M${cx - r * 0.3},${cy + r * 0.05} l${r * 0.2},${r * 0.2} l${r * 0.4},-${r * 0.4}`}
      stroke="#c99a26"
      strokeWidth={6}
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx={cx - r * 0.35 + Math.sin(t * 2) * r * 0.1} cy={cy - r * 0.4} rx={r * 0.2} ry={r * 0.1} fill="#fff" opacity={0.45} />
  </g>
);

/** The generated "photo" colour at (u, v) in 0..1: night sky gradient, moon with halo, two hills, a lake. */
export const photoColor = (u: number, v: number): [number, number, number] => {
  const mix = (a: number[], b: number[], k: number) => a.map((c, i) => Math.round(c + (b[i] - c) * Math.max(0, Math.min(1, k)))) as [number, number, number];
  const hill1 = 0.62 - 0.08 * Math.sin(u * 5.2 + 0.6) - 0.05 * Math.sin(u * 11 + 2);
  const hill2 = 0.72 - 0.05 * Math.sin(u * 3.1 + 2.2);
  const md = Math.hypot(u - 0.72, (v - 0.24) * 0.66);
  if (v > 0.84) return [40, 84, 150];
  if (v > hill2) return [52, 36, 96];
  if (v > hill1) return [74, 52, 128];
  if (md < 0.06) return [255, 244, 207];
  const sky = mix([22, 16, 66], [118, 72, 160], v / 0.7);
  return md < 0.16 ? mix([200, 170, 200], sky, (md - 0.06) / 0.1) : sky;
};

/**
 * A generated "photo" (night landscape) in (x, y, w, h). `pixelate` 0..1 cross-fades to `cell`-px pixels, each sampling
 * photoColor so the pixel version matches the smooth one; `hot` outlines one pixel [col, row].
 */
export const PhotoLandscape: React.FC<{ x: number; y: number; w: number; h: number; pixelate?: number; cell?: number; hot?: [number, number] }> = ({
  x,
  y,
  w,
  h,
  pixelate = 0,
  cell = 30,
  hot,
}) => {
  const id = useSvgId("photo");
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
  const hills: [(u: number) => number, string][] = [
    [(u) => 0.62 - 0.08 * Math.sin(u * 5.2 + 0.6) - 0.05 * Math.sin(u * 11 + 2), "rgb(74,52,128)"],
    [(u) => 0.72 - 0.05 * Math.sin(u * 3.1 + 2.2), "rgb(52,36,96)"],
  ];
  return (
    <g>
      <clipPath id={`${id}-c`}>
        <rect x={x} y={y} width={w} height={h} rx={8} />
      </clipPath>
      <g clipPath={`url(#${id}-c)`}>
        {pixelate < 0.99 && (
          <g opacity={1 - pixelate}>
            {Array.from({ length: 40 }, (_, j) => (
              <rect key={j} x={x} y={y + (j / 40) * h} width={w} height={h / 40 + 1} fill={rgb(photoColor(0.1, j / 40))} />
            ))}
            <circle cx={x + 0.72 * w} cy={y + 0.24 * h} r={0.16 * w} fill="#c8aac8" opacity={0.35} />
            <circle cx={x + 0.72 * w} cy={y + 0.24 * h} r={0.06 * w} fill="#fff4cf" />
            {hills.map(([fn, col], k) => {
              let d = `M${x},${y + h}`;
              for (let i = 0; i <= 40; i++) d += ` L${x + (i / 40) * w},${y + fn(i / 40) * h}`;
              d += ` L${x + w},${y + h} Z`;
              return <path key={k} d={d} fill={col} />;
            })}
            <rect x={x} y={y + 0.84 * h} width={w} height={0.16 * h} fill="rgb(40,84,150)" />
          </g>
        )}
        {pixelate > 0.01 && (
          <g opacity={pixelate}>
            {Array.from({ length: rows }, (_, j) =>
              Array.from({ length: cols }, (_, i) => (
                <rect
                  key={`${i}-${j}`}
                  x={x + i * cell}
                  y={y + j * cell}
                  width={cell - 1.5}
                  height={cell - 1.5}
                  fill={rgb(photoColor((i + 0.5) / cols, (j + 0.5) / rows))}
                />
              )),
            )}
          </g>
        )}
      </g>
      {hot && <rect x={x + hot[0] * cell - 3} y={y + hot[1] * cell - 3} width={cell + 4} height={cell + 4} fill="none" stroke={FLAT2.gold} strokeWidth={5} />}
    </g>
  );
};
