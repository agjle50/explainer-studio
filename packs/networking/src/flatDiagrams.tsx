import React from "react";
import { FLAT2, SvgTag, SvgText, ease, pop, progress, shadeHex, styleFonts } from "@kit";
import { LAYER } from "./theme";

/**
 * Flat diagram kit for networking explainers (flat-space style). Every piece is frame-driven: pass the scene frame
 * `f` and cue frames (`at`, from useScene().at / .word); things pop in staggered, never all at once.
 *
 *   <BitRow/>       a row of bits (lit 1s, dark 0s), byte gaps, optional place values; bits reveal one by one
 *   <BinaryValue/>  binary ↔ decimal: place values, the lit ones summed ("64 + 8 = 72"), optional character
 *   <PacketStrip/>  a packet as header segments + payload; headers wrap on one by one (encapsulation) or peel off
 *   <LayerStack/>   the protocol stack, a highlighted layer, and a message travelling down/up the stack
 *   <SeqDiagram/>   who sends what to whom, in order: lanes per device, arrows that draw with their travel time
 *   <IpAddress/>    an IPv4 address: octets, their binary, the network / host split for a prefix
 * Layer colours come from LAYER (theme.ts) so a layer looks the same everywhere.
 */

const MONO = `${styleFonts.jetbrainsMono()}, Consolas, monospace`;

/** A row of bits. `bits` like "01001000"; groups of `group` bits get a gap (bytes). Reveal: one bit per `stagger` frames from `at`. */
export const BitRow: React.FC<{
  x: number;
  y: number;
  bits: string;
  f: number;
  at?: number;
  stagger?: number;
  cell?: number;
  group?: number;
  places?: boolean;
  highlight?: number[];
  color?: string;
  label?: string;
}> = ({ x, y, bits, f, at = 0, stagger = 3, cell = 56, group = 8, places = false, highlight = [], color = FLAT2.cyan, label }) => {
  const gapW = cell * 0.35;
  const xs = [...bits].map((_, i) => x + i * cell + Math.floor(i / group) * gapW);
  const width = xs.length ? xs[xs.length - 1] + cell - x : 0;
  return (
    <g>
      {[...bits].map((b, i) => {
        const p = pop(f, at + i * stagger, 10);
        if (p <= 0.001) return null;
        const on = b === "1";
        const hl = highlight.includes(i);
        const cx = xs[i] + cell / 2;
        return (
          <g key={i} opacity={Math.min(1, p)} transform={`translate(${cx} ${y + cell / 2}) scale(${p}) translate(${-cx} ${-(y + cell / 2)})`}>
            <rect x={xs[i] + 3} y={y + 5} width={cell - 6} height={cell - 6} rx={cell * 0.2} fill={FLAT2.shadow} />
            <rect
              x={xs[i] + 3}
              y={y + 3}
              width={cell - 6}
              height={cell - 6}
              rx={cell * 0.2}
              fill={on ? shadeHex(color, -0.55) : FLAT2.panel}
              stroke={hl ? FLAT2.gold : "none"}
              strokeWidth={4}
            />
            {on && (
              <rect
                x={xs[i] + cell * 0.18}
                y={y + cell * 0.14}
                width={cell * 0.64}
                height={cell * 0.64}
                rx={cell * 0.14}
                fill={color}
                opacity={0.22}
                filter="url(#fk-glow)"
              />
            )}
            <text x={cx} y={y + cell * 0.7} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={cell * 0.55} fill={on ? color : "#8b84c9"}>
              {b}
            </text>
            {places && (
              <text x={cx} y={y - cell * 0.22} textAnchor="middle" fontFamily={MONO} fontWeight={600} fontSize={cell * 0.3} fill={on ? FLAT2.white : "#6f68a8"}>
                {2 ** (bits.length - 1 - i)}
              </text>
            )}
          </g>
        );
      })}
      {label && <SvgText x={x + width / 2} y={y + cell * 1.65} text={label} size={cell * 0.42} color={FLAT2.steel} />}
    </g>
  );
};

/**
 * Binary ↔ decimal: the bits of `value` with their place values, then the lit place values added up into the
 * decimal (from `sumAt`), and optionally the character it stands for (ASCII / UTF-8 for 0–127).
 */
export const BinaryValue: React.FC<{
  x: number;
  y: number;
  value: number;
  f: number;
  at?: number;
  sumAt?: number;
  width?: number;
  cell?: number;
  char?: boolean;
}> = ({ x, y, value, f, at = 0, sumAt, width = 8, cell = 64, char = false }) => {
  const bits = value.toString(2).padStart(width, "0");
  const lit = [...bits].map((b, i) => (b === "1" ? 2 ** (width - 1 - i) : 0)).filter(Boolean);
  const s = sumAt ?? at + width * 3 + 12;
  const sp = progress(f, s, s + 14, ease.out);
  const rowW = width * cell + Math.floor((width - 1) / 8) * cell * 0.35;
  const sum = `${lit.join(" + ")} = ${value}`;
  return (
    <g>
      <BitRow x={x} y={y} bits={bits} f={f} at={at} cell={cell} places />
      {sp > 0 && (
        <g opacity={sp} transform={`translate(0 ${(1 - sp) * 14})`}>
          <SvgText x={x + rowW / 2} y={y + cell * 1.75} text={sum} size={cell * 0.5} />
          {char && value < 128 && (
            <SvgTag x={x + rowW / 2} y={y + cell * 2.75} text={`"${String.fromCharCode(value)}"`} color={FLAT2.gold} dark size={cell * 0.55} />
          )}
        </g>
      )}
    </g>
  );
};

export type HeaderSpec = { name: string; color: string; fields?: [string, string][] };

/** Standard headers of a TCP/IP message, outermost first (Ethernet frame → IP packet → TCP segment). */
export const HEADERS = {
  ethernet: {
    name: "Ethernet",
    color: LAYER.ethernet,
    fields: [
      ["to", "MAC"],
      ["from", "MAC"],
      ["type", "IPv4"],
    ],
  },
  ip: {
    name: "IP",
    color: LAYER.ip,
    fields: [
      ["to", "IP addr"],
      ["from", "IP addr"],
      ["TTL", "64"],
    ],
  },
  tcp: {
    name: "TCP",
    color: LAYER.transport,
    fields: [
      ["to port", "443"],
      ["from port", "52113"],
      ["seq", "1"],
    ],
  },
  udp: {
    name: "UDP",
    color: LAYER.transport,
    fields: [
      ["to port", "53"],
      ["from port", "50412"],
    ],
  },
} satisfies Record<string, HeaderSpec>;

/**
 * A packet drawn as a strip: [outer header][…][inner header][payload]. `wrapped` = how many headers are on (animate
 * 0 → headers.length for encapsulation, back down to peel them off at the receiver); headers slide in from the left.
 */
export const PacketStrip: React.FC<{
  x: number;
  y: number;
  headers: HeaderSpec[];
  payload: string;
  wrapped: number;
  h?: number;
  segW?: number;
  payW?: number;
  fields?: boolean;
}> = ({ x, y, headers, payload, wrapped, h = 150, segW = 210, payW = 260, fields = true }) => {
  const n = headers.length;
  const total = n * segW + payW;
  return (
    <g>
      {/* payload sits at the right end; headers attach to its left, innermost first */}
      <rect x={x + total - payW + 4} y={y + 6} width={payW} height={h} rx={18} fill={FLAT2.shadow} />
      <rect x={x + total - payW} y={y} width={payW} height={h} rx={18} fill={LAYER.app} />
      <SvgText x={x + total - payW / 2} y={y + 36} text="data" size={22} color={FLAT2.ink} />
      <SvgText x={x + total - payW / 2} y={y + h / 2 + 18} text={payload} size={32} color={FLAT2.ink} weight={700} />
      {headers.map((hd, i) => {
        // header i (0 = outermost) goes on as the (n - i)-th wrap
        const k = Math.max(0, Math.min(1, wrapped - (n - 1 - i)));
        if (k <= 0.001) return null;
        const hx = x + i * segW;
        const slide = (1 - ease.out(k)) * -120;
        return (
          <g key={hd.name} opacity={Math.min(1, k * 1.5)} transform={`translate(${slide} 0)`}>
            <rect x={hx + 4} y={y + 6} width={segW - 6} height={h} rx={18} fill={FLAT2.shadow} />
            <rect x={hx} y={y} width={segW - 6} height={h} rx={18} fill={hd.color} />
            <rect x={hx} y={y} width={segW - 6} height={44} rx={18} fill={shadeHex(hd.color, -0.25)} />
            <SvgText x={hx + (segW - 6) / 2} y={y + 31} text={`${hd.name} header`} size={21} color={FLAT2.white} weight={700} />
            {fields &&
              (hd.fields ?? []).map(([kname, v], j) => (
                <text key={kname} x={hx + 14} y={y + 72 + j * 26} fontFamily={MONO} fontSize={17} fill={FLAT2.ink}>
                  <tspan fontWeight={700}>{kname}</tspan> {v}
                </text>
              ))}
          </g>
        );
      })}
    </g>
  );
};

export type LayerSpec = { name: string; sub?: string; color: string };

/** The TCP/IP model, top (what apps use) to bottom (the wire). */
export const TCPIP_LAYERS: LayerSpec[] = [
  { name: "Application", sub: "HTTP, DNS, your chat app", color: LAYER.app },
  { name: "Transport", sub: "TCP, UDP: ports, order, retries", color: LAYER.transport },
  { name: "Internet", sub: "IP: addresses, routing", color: LAYER.ip },
  { name: "Link", sub: "Ethernet, Wi-Fi: the next hop", color: LAYER.ethernet },
  { name: "Physical", sub: "light, electricity, radio", color: LAYER.physical },
];

/**
 * Protocol stack: layers pop in from `at`; `active` highlights one (index or -1); `travel` (0..1) moves a message
 * dot down the stack (or up with `up`), lighting each layer as it passes.
 */
export const LayerStack: React.FC<{
  x: number;
  y: number;
  f: number;
  layers?: LayerSpec[];
  at?: number;
  w?: number;
  h?: number;
  gap?: number;
  active?: number;
  travel?: number;
  up?: boolean;
}> = ({ x, y, f, layers = TCPIP_LAYERS, at = 0, w = 560, h = 96, gap = 16, active = -1, travel, up = false }) => {
  const n = layers.length;
  const pos = travel === undefined ? -1 : (up ? 1 - travel : travel) * (n - 1);
  return (
    <g>
      {layers.map((l, i) => {
        const p = pop(f, at + i * 5);
        if (p <= 0.001) return null;
        const ly = y + i * (h + gap);
        const lit = i === active || (pos >= 0 && Math.abs(pos - i) < 0.6);
        return (
          <g key={l.name} opacity={Math.min(1, p)} transform={`translate(${x + w / 2} ${ly + h / 2}) scale(${p}) translate(${-(x + w / 2)} ${-(ly + h / 2)})`}>
            <rect x={x + 5} y={ly + 7} width={w} height={h} rx={22} fill={FLAT2.shadow} />
            <rect
              x={x}
              y={ly}
              width={w}
              height={h}
              rx={22}
              fill={lit ? l.color : shadeHex(l.color, -0.55)}
              stroke={lit ? FLAT2.white : "none"}
              strokeWidth={4}
            />
            <rect x={x} y={ly} width={20} height={h} rx={10} fill={l.color} />
            <SvgText x={x + 48} y={ly + (l.sub ? 44 : 60)} text={l.name} size={34} anchor="start" color={lit ? FLAT2.ink : FLAT2.white} weight={700} />
            {l.sub && <SvgText x={x + 48} y={ly + 78} text={l.sub} size={21} anchor="start" color={lit ? FLAT2.ink : FLAT2.steel} weight={500} />}
          </g>
        );
      })}
      {pos >= 0 && (
        <g transform={`translate(${x + w + 50} ${y + pos * (h + gap) + h / 2})`}>
          <circle r={18} fill={FLAT2.gold} filter="url(#fk-glow)" />
          <path d={up ? "M-10,6 L0,-8 L10,6" : "M-10,-6 L0,8 L10,-6"} stroke={FLAT2.ink} strokeWidth={4} fill="none" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
};

export type SeqMessage = { from: number; to: number; at: number; len?: number; label: string; color?: string };

/**
 * Sequence diagram: one lane per actor, messages in order down the page. Each arrow draws over its `len` frames and
 * slopes down with it, so a slow hop looks slow (time runs downward).
 */
export const SeqDiagram: React.FC<{
  x: number;
  y: number;
  w: number;
  f: number;
  actors: string[];
  messages: SeqMessage[];
  row?: number;
  at?: number;
  slope?: number;
}> = ({ x, y, w, f, actors, messages, row = 92, at = 0, slope = 0.9 }) => {
  const lane = (i: number) => x + (actors.length === 1 ? w / 2 : (i * w) / (actors.length - 1));
  const height = 110 + messages.length * row;
  return (
    <g>
      {actors.map((a, i) => {
        const p = pop(f, at + i * 4);
        if (p <= 0.001) return null;
        const lx = lane(i);
        return (
          <g key={a} opacity={Math.min(1, p)}>
            <line x1={lx} y1={y + 40} x2={lx} y2={y + height} stroke={FLAT2.steel} strokeWidth={3} strokeDasharray="8 10" opacity={0.6 * Math.min(1, p)} />
            <SvgTag x={lx} y={y} text={a} color={FLAT2.panelHi} size={26} />
          </g>
        );
      })}
      {messages.map((m, j) => {
        const len = m.len ?? 18;
        const k = progress(f, m.at, m.at + len, ease.travel);
        if (k <= 0) return null;
        const x1 = lane(m.from);
        const x2 = lane(m.to);
        const y1 = y + 90 + j * row;
        const y2 = y1 + Math.min(row * 0.7, len * slope);
        const ex = x1 + (x2 - x1) * k;
        const ey = y1 + (y2 - y1) * k;
        const dir = Math.sign(x2 - x1) || 1;
        const col = m.color ?? FLAT2.cyan;
        return (
          <g key={j}>
            <line x1={x1} y1={y1} x2={ex} y2={ey} stroke={col} strokeWidth={5} strokeLinecap="round" />
            {k > 0.98 && (
              <path
                d={`M${x2 - dir * 18},${y2 - 11} L${x2},${y2} L${x2 - dir * 18},${y2 + 11}`}
                stroke={col}
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {k < 0.98 && <circle cx={ex} cy={ey} r={9} fill={col} filter="url(#fk-glow)" />}
            <SvgText x={(x1 + x2) / 2} y={Math.min(y1, y2) - 14 + (y2 - y1) / 2} text={m.label} size={23} opacity={Math.min(1, k * 2)} />
          </g>
        );
      })}
    </g>
  );
};

/**
 * IPv4 address: the four octets, their binary underneath (from `binaryAt`), and for a `prefix` (e.g. 24) the split
 * into network bits (cyan) and host bits (gold) with labels (from `splitAt`).
 */
export const IpAddress: React.FC<{
  x: number;
  y: number;
  ip: string;
  f: number;
  at?: number;
  binaryAt?: number;
  prefix?: number;
  splitAt?: number;
  size?: number;
}> = ({ x, y, ip, f, at = 0, binaryAt, prefix, splitAt, size = 70 }) => {
  const oct = ip.split(".").map(Number);
  const cw = size * 3.6;
  const bits = oct.map((o) => o.toString(2).padStart(8, "0"));
  const split = splitAt !== undefined && prefix !== undefined ? progress(f, splitAt, splitAt + 16, ease.out) : 0;
  const cell = cw / 8.4;
  return (
    <g>
      {oct.map((o, i) => {
        const p = pop(f, at + i * 4);
        if (p <= 0.001) return null;
        const cx = x + i * (cw + size * 0.5) + cw / 2;
        const net = prefix !== undefined && (i + 1) * 8 <= prefix;
        const col = split > 0 && prefix !== undefined ? (net ? FLAT2.cyan : i * 8 >= prefix ? FLAT2.gold : FLAT2.white) : FLAT2.white;
        return (
          <g key={i} opacity={Math.min(1, p)}>
            <text x={cx} y={y} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={size} fill={col}>
              {o}
            </text>
            {i < 3 && (
              <text x={cx + cw / 2 + size * 0.25} y={y} textAnchor="middle" fontFamily={MONO} fontWeight={700} fontSize={size} fill={FLAT2.steel}>
                .
              </text>
            )}
          </g>
        );
      })}
      {binaryAt !== undefined &&
        bits.map((b, i) => {
          const bx = x + i * (cw + size * 0.5) + (cw - cell * 8) / 2;
          return (
            <g key={i}>
              {[...b].map((bit, j) => {
                const k = pop(f, binaryAt + i * 6 + j, 8);
                if (k <= 0.001) return null;
                const gi = i * 8 + j;
                const c = split > 0 && prefix !== undefined ? (gi < prefix ? FLAT2.cyan : FLAT2.gold) : bit === "1" ? FLAT2.white : "#8b84c9";
                return (
                  <text
                    key={j}
                    x={bx + j * cell + cell / 2}
                    y={y + size * 0.95}
                    textAnchor="middle"
                    fontFamily={MONO}
                    fontWeight={700}
                    fontSize={cell * 0.9}
                    fill={c}
                    opacity={Math.min(1, k)}
                  >
                    {bit}
                  </text>
                );
              })}
            </g>
          );
        })}
      {split > 0 && prefix !== undefined && (
        <g opacity={split}>
          {(() => {
            const total = 4 * cw + 3 * size * 0.5;
            const at = (n: number) => x + Math.floor(n / 8) * (cw + size * 0.5) + (cw - cell * 8) / 2 + (n % 8) * cell;
            const nx2 = prefix % 8 === 0 ? x + (prefix / 8) * (cw + size * 0.5) - size * 0.5 : at(prefix);
            const by = y + size * 1.35;
            return (
              <>
                <path d={`M${x},${by} L${x},${by + 18} L${nx2 - 8},${by + 18} L${nx2 - 8},${by}`} stroke={FLAT2.cyan} strokeWidth={4} fill="none" />
                <path
                  d={`M${nx2 + 8},${by} L${nx2 + 8},${by + 18} L${x + total},${by + 18} L${x + total},${by}`}
                  stroke={FLAT2.gold}
                  strokeWidth={4}
                  fill="none"
                />
                <SvgText x={(x + nx2) / 2} y={by + 62} text={`network (${prefix} bits)`} size={size * 0.38} color={FLAT2.cyan} />
                <SvgText x={(nx2 + x + total) / 2} y={by + 62} text={`host (${32 - prefix} bits)`} size={size * 0.38} color={FLAT2.gold} />
              </>
            );
          })()}
        </g>
      )}
    </g>
  );
};
