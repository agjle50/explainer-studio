import React from "react";
import { FLAT2, LightPool, ShadedRect, SvgText, organic, organic3, shadeHex, useSvgId } from "@kit";
import { rng } from "@kit/three/textures";

/**
 * Inside the phone, in the flat-space style: the chip and its switches (2D SVG). First used by Networking video 1
 * (scenes 1–4). Everything is a pure function of props; repeated things are generated from a seed.
 *   <MiniTile/>          one small switch tile (rounded square + toggle dot); `on` 0..1 glows
 *   <SwitchCity/>        the chip's die seen close up: blocks of switch tiles, gold wiring streets, flicker waves,
 *                        optional ripple and pattern; `depth` 0 near / 1 far (smaller, hazier)
 *   <ChipPackage/>       a chip as it sits on the board: package, pins, lid, die window
 *   <PhoneInside/>       a phone with its back off: logic board, chip (CHIP_IN_PHONE), battery, camera
 *   <TransistorSection/> a real (simplified) MOSFET cross-section: silicon, source/drain, oxide, gate, channel
 *   <BitTray/>           a byte as a tray of 8 tiles (`split` opens the two nibbles)
 *   <HexCard/>           a card that flips from one face to the other (`flip` 0..1)
 *   <SpeedScreen/>, <WifiSettingsScreen/>  generic phone screens (draw inside <FlatPhone>, display units)
 */

const TILE_OFF = "#2a2068";
const TILE_ON = "#2b6fd6";

/** One switch tile, `size` square, top-left (x, y). on 0..1. */
export const MiniTile: React.FC<{ x: number; y: number; size?: number; on: number; dim?: number; digit?: boolean }> = ({
  x,
  y,
  size = 40,
  on,
  dim = 0,
  digit,
}) => {
  const r = size * 0.22;
  const lit = Math.max(0, Math.min(1, on));
  const base = lit > 0.5 ? TILE_ON : TILE_OFF;
  return (
    <g opacity={1 - dim}>
      {lit > 0.05 && <circle cx={x + size / 2} cy={y + size / 2} r={size * 0.95} fill={FLAT2.cyan} opacity={0.12 * lit} />}
      <rect x={x + size * 0.05} y={y + size * 0.08} width={size} height={size} rx={r} fill={FLAT2.shadow} />
      <rect x={x} y={y} width={size} height={size} rx={r} fill={base} />
      <rect x={x + size * 0.64} y={y} width={size * 0.36} height={size} rx={r} fill={FLAT2.ink} opacity={0.28} />
      <rect x={x + size * 0.34} y={y + size * 0.16} width={size * 0.32} height={size * 0.68} rx={size * 0.16} fill={lit > 0.5 ? "#0e2c63" : "#150f40"} />
      <circle cx={x + size / 2} cy={y + size * (0.66 - 0.32 * lit)} r={size * 0.14} fill={lit > 0.5 ? FLAT2.cyan : "#5a5196"} />
      {digit && (
        <SvgText x={x + size / 2} y={y + size * 1.55} text={lit > 0.5 ? "1" : "0"} size={size * 0.45} color={lit > 0.5 ? FLAT2.cyan : "#8b84c9"} weight={700} />
      )}
    </g>
  );
};

/**
 * The die of a chip seen close up: a landscape of switch tiles in blocks, with gold wiring "streets" between them.
 * Region (x, y, w, h). `tile` px per tile. Life: tiles flicker in slow waves (noise), plus an optional `ripple`
 * spreading from a point (k 0..1 = how far it has travelled) and a `pattern` that forces tiles (return 0/1 or undefined).
 * `activity` 0..1 scales how busy the flicker is. `depth` 0..1 pushes it back (darker, less glow) for far layers.
 */
export const SwitchCity: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  t: number;
  tile?: number;
  seed?: number;
  activity?: number;
  depth?: number;
  ripple?: { x: number; y: number; k: number; width?: number };
  pattern?: (gx: number, gy: number) => number | undefined;
}> = ({ x, y, w, h, t, tile = 34, seed = 1, activity = 1, depth = 0, ripple, pattern }) => {
  const gap = tile * 0.28;
  const step = tile + gap;
  const bw = 6; // tiles per block (across)
  const bh = 4; // tiles per block (down)
  const street = tile * 1.1;
  const blockW = bw * step + street;
  const blockH = bh * step + street;
  const cols = Math.ceil(w / blockW) + 1;
  const rows = Math.ceil(h / blockH) + 1;
  const r = rng(seed * 7 + 3);
  const fog = depth;
  const tiles: React.ReactNode[] = [];
  const traces: React.ReactNode[] = [];
  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      const ox = x + bx * blockW;
      const oy = y + by * blockH;
      // street (gold wiring) on the right and bottom of the block, with a few vias
      traces.push(
        <g key={`s${bx}-${by}`}>
          <rect x={ox + bw * step} y={oy} width={street * 0.16} height={blockH} fill="#c9a24a" opacity={0.35 * (1 - fog * 0.6)} />
          <rect x={ox} y={oy + bh * step} width={blockW} height={street * 0.16} fill="#c9a24a" opacity={0.35 * (1 - fog * 0.6)} />
          {r() > 0.5 && <circle cx={ox + bw * step + street * 0.08} cy={oy + r() * blockH} r={tile * 0.12} fill="#ffd56b" opacity={0.5 * (1 - fog)} />}
        </g>,
      );
      const busy = r(); // some blocks are busier than others
      for (let j = 0; j < bh; j++) {
        for (let i = 0; i < bw; i++) {
          const gx = bx * bw + i;
          const gy = by * bh + j;
          const tx = ox + i * step;
          const ty = oy + j * step;
          if (tx > x + w || ty > y + h) continue;
          let on = organic3(`city${seed}`, gx * 0.45, gy * 0.45, t * (0.25 + busy * 0.5)) * activity > 0.12 - busy * 0.25 ? 1 : 0;
          if (ripple) {
            const d = Math.hypot(tx - ripple.x, ty - ripple.y);
            const front = ripple.k * Math.hypot(w, h);
            const band = ripple.width ?? 160;
            if (d < front && d > front - band) on = 1;
          }
          const forced = pattern?.(gx, gy);
          if (forced !== undefined) on = forced;
          tiles.push(<MiniTile key={`${gx}-${gy}`} x={tx} y={ty} size={tile} on={on} dim={fog * 0.45} />);
        }
      }
    }
  }
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={shadeHex("#170f3e", -fog * 0.3)} />
      {traces}
      {tiles}
    </g>
  );
};

/** A chip package (square `size`, centred on (cx, cy)): dark body, pins on four sides, a die window. */
export const ChipPackage: React.FC<{ cx: number; cy: number; size?: number; t?: number; die?: number }> = ({ cx, cy, size = 300, t = 0, die = 1 }) => {
  const h = size / 2;
  const pins = 12;
  return (
    <g>
      <LightPool x={cx} y={cy} r={size * 1.1} color={FLAT2.cyan} strength={0.12 * die} t={t} flicker={0.4} seed={9} />
      {[0, 1, 2, 3].map((side) =>
        Array.from({ length: pins }, (_, i) => {
          const u = -h + (size / (pins + 1)) * (i + 1);
          const L = size * 0.09;
          const W = size * 0.035;
          const [px, py, pw, ph] =
            side === 0
              ? [cx + u - W / 2, cy - h - L, W, L]
              : side === 1
                ? [cx + h, cy + u - W / 2, L, W]
                : side === 2
                  ? [cx + u - W / 2, cy + h, W, L]
                  : [cx - h - L, cy + u - W / 2, L, W];
          return <rect key={`${side}-${i}`} x={px} y={py} width={pw} height={ph} rx={2} fill="#d9b25c" />;
        }),
      )}
      <rect x={cx - h + 8} y={cy - h + 12} width={size} height={size} rx={size * 0.06} fill={FLAT2.shadow} />
      <ShadedRect x={cx - h} y={cy - h} w={size} h={size} r={size * 0.06} fill="#2a2440" shade={0.3} />
      <rect x={cx - h * 0.56} y={cy - h * 0.56} width={h * 1.12} height={h * 1.12} rx={size * 0.03} fill="#9aa3c7" />
      <rect x={cx - h * 0.46} y={cy - h * 0.46} width={h * 0.92} height={h * 0.92} rx={size * 0.02} fill="#3a2f8a" opacity={die} />
      {/* the die's tiny grid glints */}
      {Array.from({ length: 6 }, (_, j) =>
        Array.from({ length: 6 }, (_, i) => {
          const on = organic3("chipglint", i * 0.7, j * 0.7, t * 0.6) > 0.1;
          return (
            <rect
              key={`${i}-${j}`}
              x={cx - h * 0.42 + i * h * 0.145}
              y={cy - h * 0.42 + j * h * 0.145}
              width={h * 0.11}
              height={h * 0.11}
              rx={2}
              fill={on ? FLAT2.cyan : "#2a2068"}
              opacity={die * (on ? 0.9 : 0.8)}
            />
          );
        }),
      )}
      <circle cx={cx - h * 0.78} cy={cy - h * 0.78} r={size * 0.03} fill="#4a4468" />
    </g>
  );
};

/** Where the main chip sits inside <PhoneInside> (phone units, 120 × 230 phone). */
export const CHIP_IN_PHONE = { x: 60, y: 92, size: 30 };

/** A phone with its back off (120 × 230 at s = 1, top-left at (x, y)): logic board, components, the chip, battery. */
export const PhoneInside: React.FC<{ x: number; y: number; s?: number; t?: number; seed?: number }> = ({ x, y, s = 1, t = 0, seed = 2 }) => {
  const r = rng(seed * 29 + 1);
  const parts = Array.from({ length: 16 }, () => ({
    x: 14 + r() * 86,
    y: 22 + r() * 110,
    w: 4 + r() * 12,
    h: 3 + r() * 8,
    c: r() > 0.7 ? "#d9b25c" : r() > 0.4 ? "#6c6496" : "#2a2440",
  })).filter((p) => Math.hypot(p.x + p.w / 2 - CHIP_IN_PHONE.x, p.y + p.h / 2 - CHIP_IN_PHONE.y) > 26);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={4} y={8} width={120} height={230} rx={22} fill={FLAT2.shadow} />
      <rect x={0} y={0} width={120} height={230} rx={22} fill="#2d2470" />
      <rect x={7} y={10} width={106} height={210} rx={14} fill="#1b1640" />
      {/* logic board */}
      <path d="M12,18 L108,18 L108,140 L72,140 L72,150 L12,150 Z" fill="#2f5d4f" />
      <path d="M78,18 L108,18 L108,140 L78,140 Z" fill="#000" opacity={0.15} />
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          d={`M${16 + i * 10},${150 - (i % 3) * 8} L${16 + i * 10},${120 - i * 3} L${30 + i * 8},${108 - i * 2}`}
          stroke="#d9b25c"
          strokeOpacity={0.35}
          strokeWidth={0.8}
          fill="none"
        />
      ))}
      {parts.map((p, i) => (
        <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={1} fill={p.c} />
      ))}
      <ChipPackage cx={CHIP_IN_PHONE.x} cy={CHIP_IN_PHONE.y} size={CHIP_IN_PHONE.size} t={t} />
      {/* camera module */}
      <rect x={16} y={24} width={22} height={22} rx={6} fill="#120e2a" />
      <circle cx={27} cy={35} r={6} fill="#2b2660" />
      <circle cx={25} cy={33} r={2} fill="#9fe7ff" opacity={0.7} />
      {/* battery */}
      <rect x={16} y={156} width={88} height={56} rx={6} fill="#4a3d86" />
      <rect x={70} y={156} width={34} height={56} rx={6} fill="#000" opacity={0.15} />
      <rect x={24} y={176} width={40} height={6} rx={3} fill="#fff" opacity={0.25} />
    </g>
  );
};

/**
 * A transistor (MOSFET) in cross-section, the real layout simplified: silicon base, two doped regions (source and
 * drain), a thin glass-like insulating layer, the gate on top, three connections with wires. `gate` 0..1 = the gate
 * voltage: past about 0.5 a conducting channel forms between source and drain and charges flow (`t` moves them).
 * 820 × 520 at s = 1, top-left at (x, y). `labels` 0..1 pops the part names in.
 */
export const TransistorSection: React.FC<{ x: number; y: number; s?: number; gate: number; t: number; labels?: number }> = ({
  x,
  y,
  s = 1,
  gate,
  t,
  labels = 1,
}) => {
  const id = useSvgId("tr");
  const ch = Math.max(0, Math.min(1, (gate - 0.35) / 0.3));
  const flow = ch;
  const L = (txt: string, lx: number, ly: number, k: number) =>
    k > 0.01 ? (
      <g opacity={Math.min(1, k)} transform={`translate(${lx} ${ly}) scale(${Math.min(1.06, k)}) translate(${-lx} ${-ly})`}>
        <rect x={lx - txt.length * 8 - 18} y={ly - 20} width={txt.length * 16 + 36} height={40} rx={18} fill="#4a3d9e" />
        <SvgText x={lx} y={ly + 9} text={txt} size={24} />
      </g>
    ) : null;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs>
        <linearGradient id={`${id}-si`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6a59a8" />
          <stop offset="1" stopColor="#3f3274" />
        </linearGradient>
        <clipPath id={`${id}-c`}>
          <rect x={0} y={260} width={820} height={260} rx={18} />
        </clipPath>
      </defs>
      {/* silicon base */}
      <rect x={8} y={270} width={820} height={260} rx={18} fill={FLAT2.shadow} />
      <rect x={0} y={260} width={820} height={260} rx={18} fill={`url(#${id}-si)`} />
      <g clipPath={`url(#${id}-c)`}>
        {Array.from({ length: 70 }, (_, i) => {
          const rr = rng(i * 13 + 5);
          return <circle key={i} cx={rr() * 820} cy={290 + rr() * 220} r={2 + rr() * 2} fill="#fff" opacity={0.06} />;
        })}
        {/* source and drain regions */}
        {[90, 560].map((sx) => (
          <path
            key={sx}
            d={`M${sx},260 L${sx + 170},260 L${sx + 170},320 Q${sx + 170},360 ${sx + 130},360 L${sx + 40},360 Q${sx},360 ${sx},320 Z`}
            fill="#3f8fd6"
          />
        ))}
        {/* the channel */}
        <rect x={260} y={262} width={300} height={34} fill={FLAT2.cyan} opacity={0.7 * ch} />
        <rect x={260} y={262} width={300} height={70} fill={FLAT2.cyan} opacity={0.15 * ch} />
      </g>
      {/* oxide (insulator) and gate */}
      <rect x={250} y={242} width={320} height={18} rx={4} fill="#d8f3ff" opacity={0.9} />
      <rect x={262} y={168} width={296} height={74} rx={10} fill="#9aa3c7" />
      <rect x={440} y={168} width={118} height={74} rx={10} fill="#000" opacity={0.14} />
      {/* gate charge (+) builds up with the voltage */}
      {Array.from({ length: 6 }, (_, i) => (
        <SvgText key={i} x={300 + i * 46} y={222} text="+" size={30} color="#ffd56b" opacity={gate > 0.05 ? Math.min(1, gate * 1.4) : 0} weight={700} />
      ))}
      {/* contacts + wires up to the three connections */}
      {[
        [175, 260],
        [410, 168],
        [645, 260],
      ].map(([wx, wy], i) => {
        const live = i === 1 ? gate : flow;
        return (
          <g key={i}>
            <rect x={wx - 26} y={wy - 14} width={52} height={16} rx={4} fill="#d9b25c" />
            <rect x={wx - 7} y={40} width={14} height={wy - 52} rx={6} fill="#d9b25c" />
            <rect x={wx - 7} y={40} width={14} height={wy - 52} rx={6} fill={i === 1 ? "#ffd56b" : FLAT2.cyan} opacity={0.6 * live} />
            <circle cx={wx} cy={36} r={18} fill="#2a2068" stroke="#d9b25c" strokeWidth={5} />
            <circle cx={wx} cy={36} r={9} fill={i === 1 ? "#ffd56b" : FLAT2.cyan} opacity={0.2 + 0.8 * live} />
          </g>
        );
      })}
      {/* moving charges: up the source wire, along the channel, up the drain wire */}
      {flow > 0.02 &&
        Array.from({ length: 14 }, (_, i) => {
          const u = (t * 0.45 + i / 14) % 1;
          // path: source contact (175,250) → channel (260..560, 279) → drain contact (645,250) → up to (645, 60)
          let px: number;
          let py: number;
          if (u < 0.15) {
            px = 175 + (u / 0.15) * 85;
            py = 250 + (u / 0.15) * 29;
          } else if (u < 0.65) {
            px = 260 + ((u - 0.15) / 0.5) * 300;
            py = 279 + organic(`e${i}`, t, 2) * 6;
          } else if (u < 0.75) {
            px = 560 + ((u - 0.65) / 0.1) * 85;
            py = 279 - ((u - 0.65) / 0.1) * 29;
          } else {
            px = 645;
            py = 250 - ((u - 0.75) / 0.25) * 190;
          }
          return <circle key={i} cx={px} cy={py} r={7} fill="#e8fbff" opacity={flow} />;
        })}
      {L("source", 175, 410, labels)}
      {L("gate", 410, 120, labels)}
      {L("drain", 645, 410, labels)}
      {L("silicon", 410, 480, labels * 0.999)}
      {L("insulator", 720, 200, labels)}
    </g>
  );
};

/** A byte as a tray of tiles, centred on (cx, cy). `split` 0..1 opens a gap between the two nibbles; `place` shows
 * place values over the tiles; `glow` lights the tray rim (it "clicks shut"). */
export const BitTray: React.FC<{ cx: number; cy: number; bits: string; size?: number; split?: number; glow?: number; place?: boolean; digits?: boolean }> = ({
  cx,
  cy,
  bits,
  size = 70,
  split = 0,
  glow = 0,
  place,
  digits = true,
}) => {
  const gap = size * 0.18;
  const n = bits.length;
  const half = Math.floor(n / 2);
  const sg = split * size * 0.8;
  const W = n * size + (n - 1) * gap + sg;
  const x0 = cx - W / 2;
  const tray = (from: number, to: number, ox: number) => {
    const w = (to - from) * size + (to - from - 1) * gap;
    return (
      <g key={from}>
        <rect
          x={ox - gap + 6}
          y={cy - size / 2 - gap + 8}
          width={w + gap * 2}
          height={size + gap * 2 + (digits ? size * 0.7 : 0)}
          rx={size * 0.3}
          fill={FLAT2.shadow}
        />
        <rect x={ox - gap} y={cy - size / 2 - gap} width={w + gap * 2} height={size + gap * 2 + (digits ? size * 0.7 : 0)} rx={size * 0.3} fill="#1a1450" />
        <rect
          x={ox - gap}
          y={cy - size / 2 - gap}
          width={w + gap * 2}
          height={size + gap * 2 + (digits ? size * 0.7 : 0)}
          rx={size * 0.3}
          fill="none"
          stroke={glow > 0.01 ? FLAT2.gold : "#3a2f8a"}
          strokeWidth={4}
          opacity={0.5 + 0.5 * glow}
        />
      </g>
    );
  };
  const xAt = (i: number) => x0 + i * (size + gap) + (i >= half ? sg : 0);
  return (
    <g>
      {split > 0.02 ? [tray(0, half, xAt(0)), tray(half, n, xAt(half))] : tray(0, n, xAt(0))}
      {[...bits].map((b, i) => (
        <g key={i}>
          {place && (
            <SvgText x={xAt(i) + size / 2} y={cy - size / 2 - gap - 16} text={String(2 ** (n - 1 - i))} size={size * 0.34} color={FLAT2.sparkle} weight={500} />
          )}
          <MiniTile x={xAt(i)} y={cy - size / 2} size={size} on={b === "1" ? 1 : 0} digit={digits} />
        </g>
      ))}
    </g>
  );
};

/** A card that flips from `front` to `back` as flip goes 0 → 1 (turns around its vertical axis), centred on (cx, cy). */
export const HexCard: React.FC<{
  cx: number;
  cy: number;
  front: string;
  back: string;
  flip: number;
  w?: number;
  h?: number;
  frontColor?: string;
  backColor?: string;
}> = ({ cx, cy, front, back, flip, w = 220, h = 150, frontColor = "#2a2068", backColor = "#ff8a3d" }) => {
  const a = Math.max(0, Math.min(1, flip)) * Math.PI;
  const sx = Math.abs(Math.cos(a));
  const showBack = flip > 0.5;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${Math.max(0.02, sx)} ${1 + 0.06 * Math.sin(a)})`}>
      <rect x={-w / 2 + 6} y={-h / 2 + 8} width={w} height={h} rx={22} fill={FLAT2.shadow} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={22} fill={showBack ? backColor : frontColor} />
      <rect x={w * 0.14} y={-h / 2} width={w * 0.36} height={h} rx={22} fill={FLAT2.ink} opacity={0.22} />
      <SvgText x={0} y={h * 0.16} text={showBack ? back : front} size={showBack ? h * 0.52 : h * 0.34} color={showBack ? "#fff" : FLAT2.cyan} weight={700} />
    </g>
  );
};

/**
 * A generic speed-test + download screen for <FlatPhone> (display units x 9–111, y 16–212). `gauge` 0..1 sweeps the
 * dial up to `mbps`; `bar` 0..1 fills the download; `rate` is the download speed text.
 */
export const SpeedScreen: React.FC<{ mbps: number; gauge: number; bar: number; rate: string; file?: string }> = ({
  mbps,
  gauge,
  bar,
  rate,
  file = "photos.zip",
}) => {
  const a0 = Math.PI * 0.85;
  const a1 = Math.PI * 2.15;
  const a = a0 + (a1 - a0) * gauge;
  const cx = 60;
  const cy = 82;
  const R = 34;
  const arc = (from: number, to: number) =>
    `M${cx + Math.cos(from) * R},${cy + Math.sin(from) * R} A${R},${R} 0 ${to - from > Math.PI ? 1 : 0} 1 ${cx + Math.cos(to) * R},${cy + Math.sin(to) * R}`;
  return (
    <g>
      <rect x={9} y={16} width={102} height={196} fill="#14103a" />
      <SvgText x={60} y={36} text="Speed test" size={8} color="#b9aaff" weight={600} />
      <path d={arc(a0, a1)} stroke="#2a2068" strokeWidth={7} fill="none" strokeLinecap="round" />
      {gauge > 0.01 && <path d={arc(a0, a)} stroke={FLAT2.cyan} strokeWidth={7} fill="none" strokeLinecap="round" />}
      <SvgText x={60} y={86} text={String(Math.round(mbps * gauge))} size={16} color="#fff" weight={700} />
      <SvgText x={60} y={98} text="Mbps" size={7} color={FLAT2.cyan} weight={600} />
      <rect x={16} y={134} width={88} height={54} rx={8} fill="#221a5c" />
      <SvgText x={22} y={148} text={file} size={7} color="#fff" weight={600} anchor="start" />
      <rect x={22} y={156} width={76} height={7} rx={3.5} fill="#14103a" />
      <rect x={22} y={156} width={76 * Math.max(0.02, bar)} height={7} rx={3.5} fill="#ffc93b" />
      <SvgText x={22} y={178} text={rate} size={8} color="#ffc93b" weight={700} anchor="start" />
    </g>
  );
};

/** A generic Wi-Fi settings screen for <FlatPhone>: network name, signal, and the device address (`mac`), glowing with `hot`. */
export const WifiSettingsScreen: React.FC<{ mac: string; hot?: number; network?: string }> = ({ mac, hot = 0, network = "Home" }) => (
  <g>
    <rect x={9} y={16} width={102} height={196} fill="#f4f1ff" />
    <SvgText x={16} y={38} text="Wi-Fi" size={12} color="#1d1640" weight={700} anchor="start" />
    <rect x={14} y={48} width={92} height={26} rx={6} fill="#fff" />
    <SvgText x={20} y={65} text={network} size={8} color="#1d1640" weight={600} anchor="start" />
    {[0, 1, 2].map((k) => (
      <path
        key={k}
        d={`M${92 - k * 3.2},${64 - k * 3} q${4 + k * 3.2},${-4 - k * 3} ${8 + k * 6.4},0`}
        stroke="#2b6fd6"
        strokeWidth={1.6}
        fill="none"
        transform={`translate(${-2 - k * 0.2} 0)`}
      />
    ))}
    <rect x={14} y={84} width={92} height={70} rx={6} fill="#fff" />
    <SvgText x={20} y={100} text="Connected" size={7} color="#3fd28f" weight={600} anchor="start" />
    <SvgText x={20} y={118} text="Device address" size={7} color="#6f6a8f" weight={500} anchor="start" />
    {hot > 0.01 && <rect x={16} y={124} width={88} height={16} rx={5} fill="#ffc93b" opacity={0.35 * hot} />}
    <text x={20} y={136} fontFamily="Courier New, monospace" fontWeight={700} fontSize={8.2} fill="#1d1640">
      {mac}
    </text>
  </g>
);

/**
 * The chip's switch landscape seen at a low angle: rows of tiles from big in front (bottom, `near` px) to tiny at a
 * glowing horizon (`horizon` y), gold wiring streets every few tiles, flicker waves, an optional `ripple` (screen
 * point + k 0..1) and `pattern(col, row)` override (row 0 = nearest). Columns converge on `cx`. Cheap: far rows are
 * drawn as single rects. Region: full width `w` from x, between horizon and `bottom`.
 */
export const SwitchField: React.FC<{
  x?: number;
  w?: number;
  cx?: number;
  horizon: number;
  bottom: number;
  t: number;
  near?: number;
  shrink?: number;
  seed?: number;
  activity?: number;
  ripple?: { x: number; y: number; k: number; width?: number };
  pattern?: (col: number, row: number) => number | undefined;
}> = ({ x = -200, w = 2320, cx = 960, horizon, bottom, t, near = 96, shrink = 0.86, seed = 1, activity = 1, ripple, pattern }) => {
  const rows: React.ReactNode[] = [];
  let yb = bottom;
  let size = near;
  let k = 0;
  while (yb > horizon + 4 && size > 3 && k < 40) {
    const step = size * 1.28;
    const rowH = size * 1.22;
    const y0 = yb - rowH;
    const fade = Math.min(1, (y0 - horizon) / 90);
    const n = Math.ceil((cx - x) / step) + 1;
    const nr = Math.ceil((x + w - cx) / step) + 1;
    const streetRow = k % 4 === 3;
    rows.push(
      <g key={`r${k}`} opacity={0.25 + 0.75 * fade}>
        {streetRow && <rect x={x} y={y0 + size * 1.02} width={w} height={Math.max(1, size * 0.12)} fill="#c9a24a" opacity={0.35} />}
        {Array.from({ length: n + nr }, (_, q) => {
          const col = q - n;
          if (col % 7 === 6) {
            return <rect key={q} x={cx + col * step + size * 0.45} y={y0} width={Math.max(1, size * 0.12)} height={rowH} fill="#c9a24a" opacity={0.3} />;
          }
          const tx = cx + col * step - size / 2;
          let on = organic3(`field${seed}`, col * 0.42, k * 0.42, t * 0.45) * activity > 0.1 ? 1 : 0;
          if (ripple) {
            const d = Math.hypot(tx + size / 2 - ripple.x, y0 + size / 2 - ripple.y);
            const front = ripple.k * 2400;
            if (d < front && d > front - (ripple.width ?? 200)) on = 1;
          }
          const forced = pattern?.(col, k);
          if (forced !== undefined) on = forced;
          if (size >= 26) return <MiniTile key={q} x={tx} y={y0} size={size} on={on} />;
          return (
            <rect
              key={q}
              x={tx}
              y={y0}
              width={size}
              height={size}
              rx={size * 0.22}
              fill={on ? (size > 10 ? TILE_ON : FLAT2.cyan) : TILE_OFF}
              opacity={on ? 0.95 : 0.8}
            />
          );
        })}
      </g>,
    );
    yb = y0;
    size *= shrink;
    k++;
  }
  return (
    <g>
      <rect x={x} y={horizon - 4} width={w} height={bottom - horizon + 4} fill="#160f3d" />
      {rows}
      <LightPool x={cx} y={horizon} r={900} color={FLAT2.cyan} strength={0.16} t={t} flicker={0.3} seed={seed + 2} />
      <rect x={x} y={horizon - 3} width={w} height={6} fill={FLAT2.cyan} opacity={0.18} />
    </g>
  );
};

/** The first transistor (1947, point-contact type): a slab of germanium on a metal base, a clear plastic wedge with
 * gold-foil contacts pressed onto it, and a spring holding it down. ~300 × 260 at s = 1, base centred at (x, y). */
export const PointContactTransistor: React.FC<{ x: number; y: number; s?: number; t?: number; glow?: number }> = ({ x, y, s = 1, t = 0, glow = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {glow > 0.01 && <LightPool x={0} y={-90} r={260} color="#ffd56b" strength={0.25 * glow} t={t} flicker={0.3} seed={47} />}
    <ellipse cx={0} cy={4} rx={150} ry={14} fill="#000" opacity={0.25} />
    <rect x={-140} y={-30} width={280} height={30} rx={8} fill="#7d86ad" />
    <rect x={40} y={-30} width={100} height={30} rx={8} fill="#000" opacity={0.15} />
    <rect x={-60} y={-62} width={120} height={32} rx={4} fill="#4a4f6e" />
    <SvgText x={0} y={-40} text="Ge" size={18} color="#c9cde4" weight={700} />
    {/* plastic wedge with the gold foil */}
    <path d="M-34,-140 L34,-140 L6,-62 L-6,-62 Z" fill="#cfe9ff" opacity={0.55} />
    <path d="M-30,-136 L-4,-64 L4,-64 L30,-136" stroke="#e8c15a" strokeWidth={5} fill="none" />
    {/* spring and holder */}
    <path d="M0,-140 L0,-176" stroke="#9aa3c7" strokeWidth={6} />
    {Array.from({ length: 5 }, (_, i) => (
      <path key={i} d={`M-14,${-176 - i * 10} q14,-10 28,0`} stroke="#9aa3c7" strokeWidth={4} fill="none" />
    ))}
    <path d="M-110,-30 L-110,-230 L60,-230 L60,-216 L-96,-216 L-96,-30 Z" fill="#6c7398" />
    {/* the three leads */}
    {[-90, 0, 90].map((lx) => (
      <rect key={lx} x={lx - 3} y={0} width={6} height={40} rx={3} fill="#d9b25c" />
    ))}
  </g>
);
