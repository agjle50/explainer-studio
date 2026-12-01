import React from "react";
import { FLAT2, LightPool, ShadedRect, SvgText, organic, shadeHex, useSvgId } from "@kit";

/**
 * Signals and the machines that make them, in the flat-space style (2D SVG). First used by Networking video 1
 * (scenes 4–8). Pure functions of props.
 *   <FlatLaptop/>      a laptop seen from the front; `children` draw on its screen (240 × 150 units)
 *   <Teleprinter/>     a 1960s teleprinter with its paper roll; `lines` print, `feed` scrolls, `carriage` 0..1
 *   <CodeChart/>       a code table board (char · code · bits) with a sliding highlight
 *   <RetroTerminal/>   a 1970s terminal: beige case, green text that types out
 *   <Trace/>           a signal trace from a list of levels: square or smooth, optional noise, reveal, glow
 *   levelsFromBits / manchesterLevels  helpers for <Trace/>
 *   <TwistedPair/>     two wires twisted round each other (front / back crossings)
 *   <CableCutaway/>    an Ethernet cable whose jacket peels back to 4 colour-coded twisted pairs
 *   <Constellation/>   the grid of "wave shapes" (QAM): n × n dots, blur with noise, one dot lit
 *   <FibreCore/>       a glass fibre: cladding, core, a zig-zag ray (total internal reflection), coloured pulses
 *   <FlatTelegraphKey/> a brass telegraph key on a wooden base; `press` 0..1
 *   <Repeater/>        an undersea amplifier on a cable
 */

/** Laptop, 300 wide at s = 1, base centred at (x, y). The screen area is (−120, −186) to (120, −36). */
export const FlatLaptop: React.FC<{ x: number; y: number; s?: number; t?: number; children?: React.ReactNode; glow?: number }> = ({
  x,
  y,
  s = 1,
  t = 0,
  children,
  glow = 1,
}) => {
  const id = useSvgId("lap");
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {glow > 0.01 && <LightPool x={0} y={-110} r={260} color="#9fe7ff" strength={0.12 * glow} t={t} flicker={0.2} seed={61} />}
      <ellipse cx={0} cy={2} rx={170} ry={10} fill="#000" opacity={0.25} />
      <rect x={-136} y={-200} width={272} height={176} rx={14} fill="#3a3070" />
      <rect x={40} y={-200} width={96} height={176} rx={14} fill="#000" opacity={0.15} />
      <clipPath id={`${id}-s`}>
        <rect x={-120} y={-186} width={240} height={150} rx={6} />
      </clipPath>
      <rect x={-120} y={-186} width={240} height={150} rx={6} fill="#14103a" />
      <g clipPath={`url(#${id}-s)`}>{children}</g>
      <path d="M-160,-24 L160,-24 L176,0 L-176,0 Z" fill="#4a3d86" />
      <rect x={-40} y={-18} width={80} height={8} rx={4} fill="#2d2470" />
    </g>
  );
};

/** A teleprinter (~380 × 330 at s = 1, base centred at (x, y)): typed `lines` show on the paper; `feed` (lines, may be
 * fractional) scrolls the paper up; `carriage` 0..1 moves the print head across. */
export const Teleprinter: React.FC<{ x: number; y: number; s?: number; lines?: string[]; feed?: number; carriage?: number; color?: string }> = ({
  x,
  y,
  s = 1,
  lines = [],
  feed = 0,
  carriage = 0,
  color = "#7f8a78",
}) => {
  const id = useSvgId("tty");
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={2} rx={210} ry={12} fill="#000" opacity={0.25} />
      {/* paper */}
      <clipPath id={`${id}-p`}>
        <rect x={-130} y={-330} width={260} height={150} />
      </clipPath>
      <rect x={-130} y={-330} width={260} height={150} fill="#fbf6e6" />
      <g clipPath={`url(#${id}-p)`}>
        {lines.map((ln, i) => (
          <text
            key={i}
            x={-112}
            y={-200 - (lines.length - 1 - i) * 26 - (feed % 1) * 26}
            fontFamily="Courier New, monospace"
            fontWeight={700}
            fontSize={20}
            fill="#2a2238"
          >
            {ln}
          </text>
        ))}
      </g>
      <rect x={-150} y={-190} width={300} height={22} rx={11} fill="#3a3a44" />
      <rect x={-118 + carriage * 210} y={-196} width={26} height={30} rx={6} fill="#c9c2a8" />
      {/* body */}
      <ShadedRect x={-190} y={-170} w={380} h={130} r={20} fill={color} />
      <path d="M-200,-40 L200,-40 L220,0 L-220,0 Z" fill={shadeHex(color, -0.15)} />
      {Array.from({ length: 3 }, (_, row) =>
        Array.from({ length: 11 - row }, (_, k) => (
          <circle key={`${row}-${k}`} cx={-150 + row * 14 + k * 28} cy={-126 + row * 26} r={10} fill="#efe9d6" stroke="#2c2b33" strokeWidth={3} />
        )),
      )}
    </g>
  );
};

export type CodeRow = { ch: string; code: string; bits: string };

/** A code table on a board (w wide, top-left at x, y): header + rows; `hot` (fractional OK) slides a highlight down. */
export const CodeChart: React.FC<{ x: number; y: number; w?: number; rows: CodeRow[]; hot?: number; title?: string; rowH?: number; glowBits?: number }> = ({
  x,
  y,
  w = 760,
  rows,
  hot = -1,
  title,
  rowH = 58,
  glowBits = 0,
}) => {
  const h = 110 + rows.length * rowH;
  const hi = Math.max(0, Math.min(rows.length - 1, hot));
  return (
    <g>
      <rect x={x + 8} y={y + 10} width={w} height={h} rx={22} fill={FLAT2.shadow} />
      <rect x={x} y={y} width={w} height={h} rx={22} fill="#221a5c" />
      <rect x={x + w * 0.64} y={y} width={w * 0.36} height={h} rx={22} fill="#000" opacity={0.12} />
      {title && <SvgText x={x + 34} y={y + 52} text={title} size={32} color={FLAT2.sparkle} anchor="start" />}
      <SvgText x={x + 60} y={y + 92} text="char" size={22} color="#8b84c9" anchor="middle" />
      <SvgText x={x + 200} y={y + 92} text="code" size={22} color="#8b84c9" anchor="middle" />
      <SvgText x={x + w - 190} y={y + 92} text="bits" size={22} color="#8b84c9" anchor="middle" />
      {hot >= 0 && <rect x={x + 16} y={y + 104 + hi * rowH} width={w - 32} height={rowH - 8} rx={12} fill="#2b6fd6" />}
      {rows.map((r, i) => {
        const isHot = hot >= 0 && Math.abs(hi - i) < 0.5;
        return (
          <g key={i}>
            <SvgText x={x + 60} y={y + 142 + i * rowH} text={r.ch} size={32} color="#fff" weight={700} />
            <SvgText x={x + 200} y={y + 142 + i * rowH} text={r.code} size={30} color={isHot ? "#fff" : "#cfc8ff"} weight={500} />
            <text
              x={x + w - 190}
              y={y + 142 + i * rowH}
              textAnchor="middle"
              fontFamily="Courier New, monospace"
              fontWeight={700}
              fontSize={30}
              fill={isHot && glowBits > 0.5 ? FLAT2.cyan : isHot ? "#fff" : "#9f98d6"}
            >
              {r.bits}
            </text>
          </g>
        );
      })}
    </g>
  );
};

/** A 1970s terminal (~320 × 330 at s = 1, base centred at (x, y)); `text` types out with `typed` 0..1. */
export const RetroTerminal: React.FC<{ x: number; y: number; s?: number; text: string; typed?: number; t?: number; color?: string; bad?: boolean }> = ({
  x,
  y,
  s = 1,
  text,
  typed = 1,
  t = 0,
  color = "#d8cdb0",
  bad,
}) => {
  const n = Math.floor(text.length * Math.min(1, typed) + 0.0001);
  const ink = bad ? "#ff9d6b" : "#7dff9e";
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <LightPool x={0} y={-200} r={220} color={ink} strength={0.12} t={t} flicker={0.5} seed={bad ? 3 : 4} />
      <ellipse cx={0} cy={2} rx={180} ry={10} fill="#000" opacity={0.25} />
      <ShadedRect x={-160} y={-330} w={320} h={250} r={26} fill={color} />
      <rect x={-130} y={-304} width={260} height={180} rx={20} fill="#0c1a12" />
      <rect x={-130} y={-304} width={260} height={180} rx={20} fill={ink} opacity={0.05 + 0.02 * Math.sin(t * 20)} />
      <text x={-110} y={-200} fontFamily="Courier New, monospace" fontWeight={700} fontSize={46} fill={ink}>
        {text.slice(0, n)}
        {n < text.length || Math.floor(t * 2) % 2 ? "_" : ""}
      </text>
      <path d="M-180,-60 L180,-60 L200,0 L-200,0 Z" fill={shadeHex(color, -0.12)} />
      <rect x={-140} y={-80} width={280} height={20} rx={6} fill={shadeHex(color, -0.25)} />
    </g>
  );
};

/** Levels (+1 / −1) for a bit string, one per slot. */
export const levelsFromBits = (bits: string) => [...bits].map((b) => (b === "1" ? 1 : -1));
/** Manchester (10 Mb/s Ethernet, IEEE 802.3): each bit is two half-slots, 0 = high→low, 1 = low→high. */
export const manchesterLevels = (bits: string) => [...bits].flatMap((b) => (b === "1" ? [-1, 1] : [1, -1]));

/**
 * A signal trace across `slot` px per level from (x, y): levels −1..1 times `amp` (up is +). Square by default (sharp
 * steps), `smooth` rounds them. `noise` adds organic jitter (amount in px, `t` animates it), `reveal` 0..1 draws it from
 * the left, `atten` 0..1 shrinks it toward the right (attenuation). Glow = a wider translucent stroke under it.
 */
export const Trace: React.FC<{
  x: number;
  y: number;
  slot: number;
  levels: number[];
  amp: number;
  color?: string;
  width?: number;
  noise?: number;
  t?: number;
  seed?: string;
  reveal?: number;
  atten?: number;
  smooth?: boolean;
  baseline?: boolean;
}> = ({ x, y, slot, levels, amp, color = FLAT2.cyan, width = 6, noise = 0, t = 0, seed = "tr", reveal = 1, atten = 0, smooth, baseline = true }) => {
  const len = levels.length * slot;
  const step = noise > 0 || atten > 0 || smooth ? 4 : 0;
  let d = "";
  if (!step) {
    levels.forEach((v, i) => {
      const yy = y - v * amp;
      d += i === 0 ? `M${x},${yy}` : ` L${x + i * slot},${yy}`;
      d += ` L${x + (i + 1) * slot},${yy}`;
    });
  } else {
    const n = Math.ceil(len / step);
    for (let k = 0; k <= n; k++) {
      const px = k * step;
      const i = Math.min(levels.length - 1, Math.floor(px / slot));
      let v = levels[i];
      if (smooth) {
        const fr = px / slot - i;
        const nx = levels[Math.min(levels.length - 1, i + 1)];
        const e = Math.max(0, (fr - 0.82) / 0.18);
        v = v + (nx - v) * e * e * (3 - 2 * e);
      }
      const a = 1 - atten * (px / len);
      const jitter = noise ? organic(`${seed}${k}`, t, 3) * noise + organic(`${seed}b`, t + px * 0.05, 1) * noise * 0.6 : 0;
      d += `${k ? " L" : "M"}${(x + px).toFixed(1)},${(y - v * amp * a + jitter).toFixed(1)}`;
    }
  }
  const dash = reveal < 1 ? { pathLength: 1, strokeDasharray: `${Math.max(0, reveal)} 1` } : {};
  return (
    <g>
      {baseline && <line x1={x} y1={y} x2={x + len} y2={y} stroke="#fff" strokeOpacity={0.12} strokeWidth={2} strokeDasharray="6 8" />}
      <path d={d} fill="none" stroke={color} strokeWidth={width * 3.4} strokeOpacity={0.16} strokeLinejoin="round" {...dash} />
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" {...dash} />
    </g>
  );
};

/** Two wires twisted round each other from (x, y) over `len` px: `twists` full turns, amplitude `amp`. */
export const TwistedPair: React.FC<{
  x: number;
  y: number;
  len: number;
  amp?: number;
  twists?: number;
  a?: string;
  b?: string;
  width?: number;
  glowA?: number;
  glowB?: number;
}> = ({ x, y, len, amp = 16, twists = 8, a = FLAT2.copper, b = "#f4e2cf", width = 10, glowA = 0, glowB = 0 }) => {
  const n = Math.max(24, twists * 16);
  const pt = (k: number, ph: number) => {
    const u = k / n;
    return [x + u * len, y + Math.sin(u * twists * Math.PI * 2 + ph) * amp] as const;
  };
  // draw in half-twist segments so the strand in front alternates
  const segs: React.ReactNode[] = [];
  const per = n / (twists * 2);
  for (let s = 0; s < twists * 2; s++) {
    const k0 = Math.floor(s * per);
    const k1 = Math.ceil((s + 1) * per);
    const path = (ph: number) => {
      let d = "";
      for (let k = k0; k <= k1; k++) {
        const [px, py] = pt(k, ph);
        d += `${k === k0 ? "M" : " L"}${px.toFixed(1)},${py.toFixed(1)}`;
      }
      return d;
    };
    const front = s % 2 === 0;
    const pa = <path key={`a${s}`} d={path(0)} stroke={a} strokeWidth={width} fill="none" strokeLinecap="round" />;
    const pb = <path key={`b${s}`} d={path(Math.PI)} stroke={b} strokeWidth={width} fill="none" strokeLinecap="round" />;
    segs.push(...(front ? [pb, pa] : [pa, pb]));
  }
  return (
    <g>
      {glowA > 0.01 && <path d={`M${x},${y} L${x + len},${y}`} stroke={FLAT2.cyan} strokeWidth={amp * 2 + width * 3} strokeOpacity={0.14 * glowA} />}
      {glowB > 0.01 && <path d={`M${x},${y} L${x + len},${y}`} stroke="#ff5f7e" strokeWidth={amp * 2 + width * 3} strokeOpacity={0.14 * glowB} />}
      {segs}
    </g>
  );
};

/** The four pairs' colours (TIA-568: orange, green, blue, brown, each with a white partner). */
export const PAIR_COLORS = ["#ff8a3d", "#3fd28f", "#3e7bff", "#8a5a3c"];

/**
 * An Ethernet cable from (x, y) going right for `len` px: the jacket covers it up to `peel` (0..1 of len from the
 * right end back), and from there the four twisted pairs fan out.
 */
export const CableCutaway: React.FC<{ x: number; y: number; len: number; peel: number; spread?: number }> = ({ x, y, len, peel, spread = 1 }) => {
  const cut = x + len * (1 - 0.55 * peel);
  const gap = 46 * spread;
  return (
    <g>
      {peel > 0.01 &&
        PAIR_COLORS.map((c, i) => {
          const py = y + (i - 1.5) * gap;
          return (
            <g key={c}>
              <path d={`M${cut - 30},${y} C${cut + 30},${y} ${cut + 30},${py} ${cut + 80},${py}`} stroke={c} strokeWidth={10} fill="none" />
              <TwistedPair
                x={cut + 80}
                y={py}
                len={x + len - cut - 80}
                amp={9}
                twists={Math.max(3, Math.round((x + len - cut) / 60))}
                a={c}
                b="#f4f1ff"
                width={9}
              />
            </g>
          );
        })}
      <rect x={x} y={y - 34} width={cut - x} height={68} rx={34} fill="#3e5aa8" />
      <rect x={x} y={y - 34} width={cut - x} height={14} rx={7} fill="#fff" opacity={0.15} />
      <ellipse cx={cut} cy={y} rx={14} ry={34} fill="#2c3f7a" />
    </g>
  );
};

/**
 * The constellation of wave shapes (QAM) centred on (cx, cy), `side` × `side` dots in a square `size` px. `blur` 0..1
 * jitters every dot (noise), `hot` lights one dot [col, row], `t` animates the jitter.
 */
export const Constellation: React.FC<{
  cx: number;
  cy: number;
  size: number;
  side: number;
  blur?: number;
  t?: number;
  hot?: [number, number];
  frame?: boolean;
  color?: string;
}> = ({ cx, cy, size, side, blur = 0, t = 0, hot, frame = true, color = FLAT2.cyan }) => {
  const step = size / side;
  const r = Math.max(2.4, Math.min(10, step * 0.3));
  return (
    <g>
      {frame && (
        <>
          <rect x={cx - size / 2 - 26} y={cy - size / 2 - 26} width={size + 52} height={size + 52} rx={22} fill="#0f0a2c" />
          <line x1={cx} y1={cy - size / 2 - 14} x2={cx} y2={cy + size / 2 + 14} stroke="#fff" strokeOpacity={0.12} strokeWidth={2} />
          <line x1={cx - size / 2 - 14} y1={cy} x2={cx + size / 2 + 14} y2={cy} stroke="#fff" strokeOpacity={0.12} strokeWidth={2} />
        </>
      )}
      {Array.from({ length: side }, (_, j) =>
        Array.from({ length: side }, (_, i) => {
          const k = j * side + i;
          const jx = blur ? organic(`cx${k}`, t, 2.5) * step * 0.9 * blur : 0;
          const jy = blur ? organic(`cy${k}`, t, 2.5) * step * 0.9 * blur : 0;
          const isHot = hot && hot[0] === i && hot[1] === j;
          return (
            <circle
              key={k}
              cx={cx - size / 2 + (i + 0.5) * step + jx}
              cy={cy - size / 2 + (j + 0.5) * step + jy}
              r={isHot ? r * 1.8 : r}
              fill={isHot ? FLAT2.gold : color}
              opacity={isHot ? 1 : 0.85}
            />
          );
        }),
      )}
    </g>
  );
};

/**
 * A glass fibre from (x, y) (centre line) running `len` px: cladding, core, and light. `zigzag` 0..1 shows the ray
 * bouncing off the core's edge (total internal reflection) moving with `t`; `pulses` are coloured blinks travelling
 * down the core (each its own bit pattern), `laser` draws the source box at the left end.
 */
export const FibreCore: React.FC<{
  x: number;
  y: number;
  len: number;
  r?: number;
  t: number;
  zigzag?: number;
  pulses?: { color: string; bits: string; speed?: number; lane?: number }[];
  laser?: boolean;
  on?: boolean;
}> = ({ x, y, len, r = 60, t, zigzag = 0, pulses = [], laser = true, on = true }) => {
  const id = useSvgId("fib");
  const core = r * 0.45;
  return (
    <g>
      <clipPath id={`${id}-c`}>
        <rect x={x} y={y - core} width={len} height={core * 2} />
      </clipPath>
      <rect x={x} y={y - r} width={len} height={r * 2} rx={r} fill="#bfe8ff" opacity={0.25} />
      <rect x={x} y={y - r} width={len} height={8} rx={4} fill="#fff" opacity={0.3} />
      <rect x={x} y={y - core} width={len} height={core * 2} fill="#e8f8ff" opacity={0.32} />
      <g clipPath={`url(#${id}-c)`}>
        {zigzag > 0.01 &&
          (() => {
            const seg = core * 3.2;
            const n = Math.ceil(len / seg) + 2;
            let d = `M${x},${y}`;
            for (let k = 0; k <= n; k++) d += ` L${x + seg * 0.5 + k * seg},${y + (k % 2 ? core * 0.95 : -core * 0.95)}`;
            const off = (t * 280) % (seg * 2);
            return (
              <g opacity={zigzag}>
                <path d={d} stroke="#fff6c2" strokeWidth={14} strokeOpacity={0.18} fill="none" />
                <path d={d} stroke="#fff6c2" strokeWidth={4} fill="none" strokeDasharray={`${seg * 1.2} ${seg * 0.8}`} strokeDashoffset={-off} />
              </g>
            );
          })()}
        {pulses.map((p, pi) => {
          const sp = p.speed ?? 220;
          const pitch = 70;
          const lane = p.lane ?? 0;
          return [...p.bits].map((b, i) => {
            if (b !== "1") return null;
            const px = x + ((((t * sp - i * pitch) % (len + pitch * p.bits.length)) + len + pitch * p.bits.length) % (len + pitch * p.bits.length)) - pitch * 2;
            if (px < x - 40 || px > x + len) return null;
            return (
              <rect
                key={`${pi}-${i}`}
                x={px}
                y={y - core * 0.7 + lane * core * 0.45}
                width={46}
                height={core * 0.36}
                rx={core * 0.18}
                fill={p.color}
                opacity={0.95}
              />
            );
          });
        })}
      </g>
      {laser && (
        <g>
          <rect x={x - 90} y={y - 46} width={96} height={92} rx={14} fill="#4a3d86" />
          <rect x={x - 30} y={y - 46} width={36} height={92} rx={14} fill="#000" opacity={0.15} />
          <circle cx={x - 42} cy={y - 24} r={7} fill={on ? "#ff5f7e" : "#5a3a5a"} />
          {on && <LightPool x={x} y={y} r={120} color="#fff6c2" strength={0.35} t={t} flicker={0.3} seed={88} />}
        </g>
      )}
    </g>
  );
};

/** A brass telegraph key on a wooden base (~320 wide at s = 1, base centred at (x, y)); `press` 0..1 tips the lever. */
export const FlatTelegraphKey: React.FC<{ x: number; y: number; s?: number; press?: number }> = ({ x, y, s = 1, press = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx={0} cy={2} rx={180} ry={12} fill="#000" opacity={0.3} />
    <rect x={-160} y={-40} width={320} height={40} rx={10} fill="#7a4e34" />
    <rect x={40} y={-40} width={120} height={40} rx={10} fill="#000" opacity={0.15} />
    <rect x={-160} y={-40} width={320} height={6} rx={3} fill="#fff" opacity={0.12} />
    <rect x={-120} y={-62} width={60} height={22} rx={6} fill="#c9a24a" />
    <rect x={-100} y={-96} width={20} height={40} rx={6} fill="#d9b25c" />
    <g transform={`rotate(${press * 6} -90 -86)`}>
      <rect x={-100} y={-96} width={230} height={16} rx={8} fill="#e8c15a" />
      <rect x={120} y={-108} width={20} height={20} rx={4} fill="#d9b25c" />
      <ellipse cx={130} cy={-116} rx={40} ry={14} fill="#2a1d22" />
      <ellipse cx={124} cy={-120} rx={18} ry={5} fill="#fff" opacity={0.15} />
    </g>
    <rect x={110} y={-62} width={40} height={22} rx={6} fill="#c9a24a" />
    <circle cx={-140} cy={-20} r={7} fill="#c9a24a" />
    <circle cx={140} cy={-20} r={7} fill="#c9a24a" />
  </g>
);

/** An undersea amplifier (repeater) on a cable, centred on (x, y), `s` scale; `glow` 0..1 lights it. */
export const Repeater: React.FC<{ x: number; y: number; s?: number; glow?: number; t?: number }> = ({ x, y, s = 1, glow = 0.6, t = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {glow > 0.01 && <LightPool x={0} y={0} r={90} color={FLAT2.cyan} strength={0.25 * glow} t={t} flicker={0.4} seed={91} />}
    <path d="M-80,-10 Q-60,-34 -30,-36 L30,-36 Q60,-34 80,-10 L80,10 Q60,34 30,36 L-30,36 Q-60,34 -80,10 Z" fill="#5d6b8a" />
    <path d="M-80,-10 Q-60,-34 -30,-36 L30,-36 Q60,-34 80,-10 Z" fill="#fff" opacity={0.12} />
    {[-40, 0, 40].map((k) => (
      <rect key={k} x={k - 3} y={-36} width={6} height={72} fill="#3d4866" />
    ))}
    <circle cx={0} cy={0} r={6} fill={FLAT2.cyan} opacity={0.4 + 0.6 * glow} />
  </g>
);
