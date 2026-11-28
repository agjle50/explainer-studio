import React from "react";
import { FLAT2, ShadedRect, SvgText, squareWave } from "@kit/styles/flatKit";

/**
 * Networking devices and places in the flat-space style (2D SVG): phone, router, house, satellite, binary switch tile,
 * submarine-cable cross-section, ground and sea cut-away. Each draws at (x, y) in the parent <svg>, sized by `s`
 * (1 = the design size noted per component). Animate by passing props (on, glow, t) from the scene.
 */

/**
 * Phone, 120 × 230 at s = 1, top-left at (x, y). The display is the rect (9, 16, 102 × 196) in phone units:
 * pass `children` (e.g. <ChatScreen/>) to draw an app there (clipped), or `screen` for a single word.
 */
export const FlatPhone: React.FC<{ x: number; y: number; s?: number; screen?: string; lit?: number; children?: React.ReactNode }> = ({
  x,
  y,
  s = 1,
  screen,
  lit = 1,
  children,
}) => {
  const clip = `ph${Math.round(x)}_${Math.round(y)}`;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={4} y={8} width={120} height={230} rx={22} fill={FLAT2.shadow} />
      <rect x={0} y={0} width={120} height={230} rx={22} fill="#2d2470" />
      <rect x={78} y={0} width={42} height={230} rx={22} fill={FLAT2.ink} opacity={0.35} />
      <clipPath id={clip}>
        <rect x={9} y={16} width={102} height={196} rx={12} />
      </clipPath>
      <rect x={9} y={16} width={102} height={196} rx={12} fill="#7fe8ff" opacity={children ? 1 : 0.18 + 0.7 * lit} />
      {children && <g clipPath={`url(#${clip})`}>{children}</g>}
      <rect x={9} y={16} width={102} height={196} rx={12} fill="none" stroke="#fff" strokeOpacity={0.15} />
      <rect x={44} y={6} width={32} height={5} rx={2.5} fill={FLAT2.ink} />
      {screen && <SvgText x={60} y={124} text={screen} size={38} color={FLAT2.ink} weight={700} />}
    </g>
  );
};

const CHAT = { bg: "#f5f3ff", bar: "#ffffff", ink: "#1d1747", sub: "#8a86a8", inBubble: "#e7e4f7", outBubble: "#5b4cf0", key: "#ffffff", keyBg: "#d9d6ea" };

/**
 * A generic messaging-app screen (no real brand), drawn in FlatPhone's display units (x 9–111, y 16–212).
 * `typed` shows in the input field (with a caret while typing), `keyboard` 0..1 slides the keyboard up,
 * `press` 0..1 lights the send button, `sent` adds the outgoing bubble, `status` ("Sending…", "Delivered") goes under it.
 */
export const ChatScreen: React.FC<{
  contact?: string;
  incoming?: string[];
  typed?: string;
  caret?: boolean;
  keyboard?: number;
  press?: number;
  sent?: string;
  status?: string;
  time?: string;
}> = ({
  contact = "Alex",
  incoming = ["just landed in Tokyo!", "call you tomorrow?"],
  typed = "",
  caret = false,
  keyboard = 0,
  press = 0,
  sent,
  status,
  time = "9:41",
}) => {
  const kbH = 62 * keyboard;
  const inputY = 194 - kbH;
  return (
    <g fontFamily="Poppins, sans-serif">
      <rect x={9} y={16} width={102} height={196} fill={CHAT.bg} />
      {/* status bar */}
      <text x={16} y={25} fontSize={6} fontWeight={600} fill={CHAT.ink}>
        {time}
      </text>
      <rect x={92} y={20.5} width={11} height={5} rx={1.4} fill="none" stroke={CHAT.ink} strokeWidth={0.8} />
      <rect x={93} y={21.5} width={7} height={3} rx={0.8} fill={CHAT.ink} />
      {[0, 1, 2].map((k) => (
        <rect key={k} x={79 + k * 3} y={24 - k * 1.4} width={2} height={1.6 + k * 1.4} rx={0.5} fill={CHAT.ink} />
      ))}
      {/* header */}
      <rect x={9} y={29} width={102} height={22} fill={CHAT.bar} />
      <path d="M18,36 L14,40 L18,44" stroke={CHAT.outBubble} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <circle cx={29} cy={40} r={7} fill="#ff8a5c" />
      <text x={29} y={42.6} fontSize={7} fontWeight={700} fill="#fff" textAnchor="middle">
        {contact[0]}
      </text>
      <text x={40} y={39} fontSize={6.6} fontWeight={600} fill={CHAT.ink}>
        {contact}
      </text>
      <text x={40} y={46} fontSize={4.6} fill="#2fb36b">
        online
      </text>
      {/* conversation */}
      {incoming.map((m, k) => {
        const w = Math.min(70, m.length * 2.9 + 10);
        const y = 58 + k * 17;
        return (
          <g key={k}>
            <rect x={14} y={y} width={w} height={12} rx={6} fill={CHAT.inBubble} />
            <text x={19} y={y + 7.8} fontSize={5.2} fill={CHAT.ink}>
              {m}
            </text>
          </g>
        );
      })}
      {sent && (
        <g>
          <rect x={106 - (sent.length * 3.4 + 14)} y={inputY - 36} width={sent.length * 3.4 + 14} height={13} rx={6.5} fill={CHAT.outBubble} />
          <text x={106 - 7} y={inputY - 27.4} fontSize={6} fontWeight={600} fill="#fff" textAnchor="end">
            {sent}
          </text>
          {status && (
            <text x={106} y={inputY - 17} fontSize={4.4} fill={CHAT.sub} textAnchor="end">
              {status}
            </text>
          )}
        </g>
      )}
      {/* input bar */}
      <rect x={9} y={inputY - 8} width={102} height={26} fill={CHAT.bar} />
      <rect x={14} y={inputY - 4} width={76} height={13} rx={6.5} fill="#f0eef9" stroke="#dcd8ee" strokeWidth={0.6} />
      <text x={19} y={inputY + 4.6} fontSize={5.6} fill={typed ? CHAT.ink : CHAT.sub}>
        {typed || "Message"}
      </text>
      {caret && <rect x={19 + typed.length * 3.3 + 0.5} y={inputY - 1} width={0.7} height={7} fill={CHAT.outBubble} />}
      <circle cx={100} cy={inputY + 2.5} r={6.5 + press * 1.2} fill={typed || press ? CHAT.outBubble : "#c9c4e6"} />
      <path
        d={`M97,${inputY + 2.5} L103,${inputY + 2.5} M100,${inputY - 0.5} L103,${inputY + 2.5} L100,${inputY + 5.5}`}
        stroke="#fff"
        strokeWidth={1.2}
        fill="none"
        strokeLinecap="round"
      />
      {/* keyboard */}
      {kbH > 0.5 && (
        <g>
          <rect x={9} y={212 - kbH} width={102} height={kbH} fill={CHAT.keyBg} />
          {[10, 9, 7].map((n, row) =>
            Array.from({ length: n }, (_, k) => (
              <rect
                key={`${row}-${k}`}
                x={12 + (row === 2 ? 15 : row * 4.5) + k * 9.6}
                y={212 - kbH + 5 + row * 13}
                width={8.2}
                height={10}
                rx={1.6}
                fill={CHAT.key}
              />
            )),
          )}
          <rect x={30} y={212 - kbH + 44} width={60} height={10} rx={1.6} fill={CHAT.key} />
        </g>
      )}
    </g>
  );
};

/** Home router, 200 × 70 at s = 1 (plus antennas above), top-left of the body at (x, y). `rings` 0..1 draws Wi-Fi arcs. */
export const FlatRouter: React.FC<{ x: number; y: number; s?: number; rings?: number; leds?: boolean }> = ({ x, y, s = 1, rings = 0, leds = true }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={30} y={-58} width={9} height={64} rx={4.5} fill="#3b3290" />
    <rect x={160} y={-58} width={9} height={64} rx={4.5} fill="#3b3290" />
    <ShadedRect x={0} y={0} w={200} h={70} r={18} fill="#4a3fb0" />
    {leds && [0, 1, 2, 3, 4].map((i) => <circle key={i} cx={40 + i * 26} cy={42} r={5} fill={i === 4 ? FLAT2.gold : FLAT2.mint} filter="url(#fk-glow)" />)}
    {rings > 0 &&
      [1, 2, 3].map((k) => (
        <path
          key={k}
          d={`M${100 - 40 * k},${-70 - 10 * k} Q100,${-110 - 34 * k} ${100 + 40 * k},${-70 - 10 * k}`}
          fill="none"
          stroke={FLAT2.cyan}
          strokeWidth={7}
          strokeLinecap="round"
          opacity={Math.max(0, Math.min(1, rings * 3 - (k - 1))) * (1 - k * 0.18)}
          filter="url(#fk-glow)"
        />
      ))}
  </g>
);

/** Small house in cut-away (roof + wall + lit window), 320 × 260 at s = 1, ground line at y + 260. Children draw inside. */
export const FlatHouse: React.FC<{ x: number; y: number; s?: number; children?: React.ReactNode }> = ({ x, y, s = 1, children }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-20,110 L160,0 L340,110 Z" fill="#ff5f7e" />
    <path d="M160,0 L340,110 L250,110 Z" fill={FLAT2.ink} opacity={0.28} />
    <rect x={0} y={110} width={320} height={150} fill="#3b2a78" />
    <rect x={200} y={110} width={120} height={150} fill={FLAT2.ink} opacity={0.3} />
    <rect x={18} y={128} width={284} height={118} rx={8} fill="#ffd56b" opacity={0.18} />
    {children}
  </g>
);

/** Satellite, 220 wide at s = 1, centred on (x, y). */
export const FlatSatellite: React.FC<{ x: number; y: number; s?: number; opacity?: number }> = ({ x, y, s = 1, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(-18)`} opacity={opacity}>
    <rect x={-110} y={-22} width={70} height={44} rx={6} fill="#3a6fe0" />
    <rect x={40} y={-22} width={70} height={44} rx={6} fill="#3a6fe0" />
    {[-96, -80, -64, 54, 70, 86].map((xx) => (
      <rect key={xx} x={xx} y={-22} width={2} height={44} fill="#9cc2ff" opacity={0.6} />
    ))}
    <rect x={-40} y={-4} width={80} height={8} fill={FLAT2.steel} />
    <ShadedRect x={-26} y={-30} w={52} h={60} r={10} fill="#d9dcf2" />
    <circle cx={0} cy={-42} r={10} fill={FLAT2.gold} />
  </g>
);

/** One binary switch tile, 150 × 200 at s = 1, top-left at (x, y): place value on top, the toggle, the digit below. */
export const SwitchTile: React.FC<{ x: number; y: number; on: boolean; place?: string | number; s?: number }> = ({ x, y, on, place, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {place !== undefined && <SvgText x={75} y={-18} text={String(place)} size={30} color={FLAT2.sparkle} weight={500} />}
    <rect x={4} y={8} width={150} height={200} rx={26} fill={FLAT2.shadow} />
    <rect x={0} y={0} width={150} height={200} rx={26} fill={on ? "#2b6fd6" : FLAT2.panel} />
    <rect x={95} y={0} width={55} height={200} rx={26} fill={FLAT2.ink} opacity={0.3} />
    <rect x={45} y={30} width={60} height={110} rx={30} fill={on ? "#0e2c63" : "#130d3c"} />
    <circle cx={75} cy={on ? 62 : 108} r={24} fill={on ? FLAT2.cyan : "#5a5196"} filter={on ? "url(#fk-glow2)" : undefined} />
    <SvgText x={75} y={185} text={on ? "1" : "0"} size={40} color={on ? FLAT2.cyan : "#8b84c9"} weight={700} />
  </g>
);

/**
 * Submarine-cable cross-section (deep-water cable), centred on (cx, cy) with outer radius r. Layers, outside in:
 * plastic jacket → steel wires → copper tube (carries power to the amplifiers) → gel → the fibres (glowing dots).
 * Real cables differ by make; this is the common layout (TeleGeography FAQ).
 */
export const CableSection: React.FC<{ cx: number; cy: number; r: number; fibres?: number }> = ({ cx, cy, r, fibres = 4 }) => (
  <g>
    <circle cx={cx + 4} cy={cy + 6} r={r} fill={FLAT2.shadow} />
    <circle cx={cx} cy={cy} r={r} fill="#1b1838" />
    <circle cx={cx} cy={cy} r={r * 0.86} fill="#2e2a5c" />
    {Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2;
      return <circle key={i} cx={cx + Math.cos(a) * r * 0.7} cy={cy + Math.sin(a) * r * 0.7} r={r * 0.095} fill={FLAT2.steel} />;
    })}
    <circle cx={cx} cy={cy} r={r * 0.52} fill={FLAT2.copper} />
    <circle cx={cx} cy={cy} r={r * 0.42} fill="#f3e9c8" />
    {Array.from({ length: fibres }, (_, i) => {
      const a = (i / fibres) * Math.PI * 2 + 0.6;
      return <circle key={`f${i}`} cx={cx + Math.cos(a) * r * 0.17} cy={cy + Math.sin(a) * r * 0.17} r={r * 0.06} fill={FLAT2.cyan} filter="url(#fk-glow)" />;
    })}
    <path
      d={`M${cx - r * 0.75},${cy - r * 0.45} A${r * 0.9},${r * 0.9} 0 0 1 ${cx - r * 0.2},${cy - r * 0.86}`}
      stroke="#fff"
      strokeOpacity={0.16}
      strokeWidth={r * 0.06}
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

/** A bit pattern as a glowing voltage trace (square wave) with an optional baseline. */
export const BitTrace: React.FC<{ bits: string; x: number; y: number; slot: number; amp: number; color?: string; width?: number }> = ({
  bits,
  x,
  y,
  slot,
  amp,
  color = FLAT2.cyan,
  width = 6,
}) => (
  <g>
    <line x1={x} y1={y} x2={x + bits.length * slot} y2={y} stroke="#fff" strokeOpacity={0.12} strokeWidth={2} strokeDasharray="6 8" />
    <path d={squareWave(bits, x, y, slot, amp)} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" filter="url(#fk-glow)" />
  </g>
);

/** Cable landing station: the small building on the coast where undersea cables come ashore. 180 × 110 at s = 1, base at (x, y). */
export const LandingStation: React.FC<{ x: number; y: number; s?: number; glow?: number }> = ({ x, y, s = 1, glow = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ShadedRect x={-90} y={-90} w={180} h={90} r={8} fill="#5a4c9e" />
    <rect x={-96} y={-100} width={192} height={14} rx={5} fill="#3e3380" />
    {[-60, -20, 20].map((wx) => (
      <rect key={wx} x={wx} y={-70} width={26} height={18} rx={3} fill="#ffd56b" opacity={0.85} />
    ))}
    <rect x={52} y={-58} width={24} height={58} rx={3} fill="#2c2466" />
    <circle cx={64} cy={-104} r={6} fill={FLAT2.cyan} opacity={0.4 + 0.6 * glow} filter="url(#fk-glow)" />
  </g>
);
