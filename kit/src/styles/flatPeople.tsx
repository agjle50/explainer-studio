import React from "react";
import { rng } from "../three/textures";
import { shadeHex, useSvgId } from "./flatProcedural";
import { FLAT2 } from "./flatKit";

/**
 * Flat people and hands, built so the anatomy reads at a glance: every part connects (fingers come out of a palm, the
 * thumb grows from the hand, the head sits on shoulders), the light comes from the upper left, and faces look where
 * the character is looking.
 *
 *   <PhoneHand/>   a hand holding / using a phone. Draw it in two passes around the phone:
 *                  <PhoneHand part="back" …/> <Phone/> <PhoneHand part="front" …/>
 *                  variant "grip": one hand holds, its thumb types (fingers wrap the left edge)
 *                  variant "two":  the other hand holds from the left, a right index finger taps
 *                  variant "mitten": stylized chunky cartoon hand, fingers as one rounded edge, the thumb types
 *                  (a lone pointing hand was tried and rejected: in flat shapes it reads as rude/phallic)
 *   <FlatPerson/>  a seated person on a sofa looking at their phone (face lit by the screen)
 *                  variant "bean":   rounded, big head, no neck (cute, very readable small)
 *                  variant "figure": taller proportions, neck, shoulders, sleeves, brows
 *                  `seed` varies hair style, hair colour and skin/shirt shades so crowds never repeat
 *   <FlatCharacter/> the same look, but it stands, walks or sits; actions idle / phone / wave / shrug / think / cheer;
 *                  expressions; talks (mouthFromWords). Gestures use mitten hands (no lone pointing finger).
 */

const SKIN = "#f2b48c";

/** Tapered limb (thumb, finger, arm) from a base point to a tip, round at both ends. */
const limb = (bx: number, by: number, tx: number, ty: number, wb: number, wt: number) => {
  const dx = tx - bx;
  const dy = ty - by;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L;
  const ny = dx / L;
  const f = (n: number) => n.toFixed(1);
  return `M${f(bx + nx * wb)},${f(by + ny * wb)} L${f(tx + nx * wt)},${f(ty + ny * wt)} A${wt},${wt} 0 0 0 ${f(tx - nx * wt)},${f(ty - ny * wt)} L${f(bx - nx * wb)},${f(by - ny * wb)} A${wb},${wb} 0 0 0 ${f(bx + nx * wb)},${f(by + ny * wb)} Z`;
};

/** Nail near a fingertip, oriented along the finger. */
const nail = (bx: number, by: number, tx: number, ty: number, w: number, color: string) => {
  const a = (Math.atan2(ty - by, tx - bx) * 180) / Math.PI;
  const L = Math.hypot(tx - bx, ty - by) || 1;
  const cx = tx - ((tx - bx) / L) * w * 0.55;
  const cy = ty - ((ty - by) / L) * w * 0.55;
  return <ellipse cx={cx} cy={cy} rx={w * 0.62} ry={w * 0.5} fill={color} transform={`rotate(${a} ${cx} ${cy})`} />;
};

/**
 * A hand holding a phone. Give the phone's rectangle on screen (x, y, w, h) and where the thumb / finger tip should
 * be (`tip`, screen coordinates; animate it to type and tap). Designed for a phone ~408 × 775 and scaled to `w`.
 */
export const PhoneHand: React.FC<{
  part: "back" | "front";
  x: number;
  y: number;
  w: number;
  h: number;
  tip: { x: number; y: number };
  variant?: "grip" | "two" | "mitten";
  skin?: string;
  sleeve?: string;
  /** second sleeve colour (variant "two", right arm) */
  sleeve2?: string;
}> = ({ part, x, y, w, h, tip, variant = "grip", skin = SKIN, sleeve = "#3fd28f", sleeve2 }) => {
  const k = w / 408;
  const H = h / k; // phone height in design units
  const tx = (tip.x - x) / k;
  const ty = (tip.y - y) / k;
  const dark = shadeHex(skin, -0.12);
  const light = shadeHex(skin, 0.3);
  const B = H + 200; // well below the frame

  if (variant === "grip") {
    const thumbBase = { x: 432, y: H - 10 };
    if (part === "back")
      return (
        <g transform={`translate(${x} ${y}) scale(${k})`}>
          {/* palm and wrist behind the phone */}
          <path
            d={`M100,${B} C96,${H + 100} 0,${H + 70} -28,${H - 40} L-34,${H * 0.5} Q-34,${H * 0.46} 4,${H * 0.47} L392,${H * 0.66} C456,${H * 0.69} 478,${H * 0.8} 462,${H * 0.92} C448,${H + 40} 370,${H + 90} 350,${B} Z`}
            fill={skin}
          />
          {/* shadow the phone casts on the palm */}
          <path d={`M408,${H * 0.66} L452,${H * 0.7} C462,${H * 0.8} 456,${H * 0.9} 440,${H * 0.98} L408,${H} Z`} fill={dark} opacity={0.55} />
          <path d={`M60,${B} C78,${H + 150} 170,${H + 128} 232,${H + 130} C300,${H + 132} 372,${H + 152} 392,${B} Z`} fill={sleeve} />
          <path
            d={`M60,${B} C78,${H + 150} 170,${H + 128} 232,${H + 130} C300,${H + 132} 372,${H + 152} 392,${B}`}
            stroke={shadeHex(sleeve, -0.2)}
            strokeWidth={10}
            fill="none"
          />
        </g>
      );
    // front: fingertips curling round the left edge, then the thumb from the right of the palm
    const fingers = [
      { y: H * 0.505, h: 64, l: 84, r: -7 },
      { y: H * 0.59, h: 64, l: 88, r: -2 },
      { y: H * 0.675, h: 60, l: 84, r: 3 },
      { y: H * 0.755, h: 54, l: 72, r: 8 },
    ];
    return (
      <g transform={`translate(${x} ${y}) scale(${k})`}>
        {fingers.map((q, i) => (
          <g key={i} transform={`rotate(${q.r} -40 ${q.y + q.h / 2})`}>
            <rect x={-52} y={q.y + 6} width={q.l} height={q.h} rx={q.h / 2} fill={dark} />
            <rect x={-52} y={q.y} width={q.l} height={q.h} rx={q.h / 2} fill={skin} />
            <path
              d={`M${-52 + q.l - q.h * 0.55},${q.y + q.h * 0.25} q-6,${q.h * 0.25} 0,${q.h * 0.5}`}
              stroke={dark}
              strokeWidth={4}
              fill="none"
              strokeLinecap="round"
            />
          </g>
        ))}
        <path d={limb(thumbBase.x, thumbBase.y, tx, ty, 46, 30)} fill={skin} />
        <ellipse cx={thumbBase.x + 6} cy={thumbBase.y + 24} rx={50} ry={40} fill={skin} />
        {nail(thumbBase.x, thumbBase.y, tx, ty, 30, light)}
      </g>
    );
  }

  // stylized variant "mitten": a chunky cartoon hand holds the phone from below; the fingers wrap the left edge as one
  // rounded shape with soft scallops, the thumb comes out of the palm on the right and types. One tone + one shade.
  if (variant === "mitten") {
    const tb = { x: 440, y: H - 20 }; // thumb base on the palm
    if (part === "back")
      return (
        <g transform={`translate(${x} ${y}) scale(${k})`}>
          <path
            d={`M90,${B} C80,${H + 90} -20,${H + 40} -30,${H * 0.85} L-36,${H * 0.56} Q-36,${H * 0.5} 10,${H * 0.5} L400,${H * 0.62} C470,${H * 0.66} 490,${H * 0.8} 470,${H * 0.95} C450,${H + 60} 380,${H + 100} 360,${B} Z`}
            fill={skin}
          />
          <path d={`M408,${H * 0.63} L458,${H * 0.67} C470,${H * 0.78} 466,${H * 0.9} 446,${H * 0.98} L408,${H} Z`} fill={dark} opacity={0.5} />
          <rect x={40} y={H + 120} width={360} height={260} rx={60} fill={sleeve} />
          <rect x={40} y={H + 120} width={360} height={40} rx={20} fill={shadeHex(sleeve, -0.18)} />
        </g>
      );
    const top = H * 0.5;
    const bot = H * 0.84;
    const n = 4;
    const step = (bot - top) / n;
    return (
      <g transform={`translate(${x} ${y}) scale(${k})`}>
        {/* the fingers as one rounded mitten edge over the phone's left side */}
        <rect x={-56} y={top + 8} width={84} height={bot - top} rx={40} fill={dark} />
        <rect x={-56} y={top} width={84} height={bot - top} rx={40} fill={skin} />
        {Array.from({ length: n }, (_, i) => (
          <circle key={i} cx={-30} cy={top + step * (i + 0.5)} r={step * 0.55} fill={skin} />
        ))}
        {Array.from({ length: n - 1 }, (_, i) => (
          <path key={i} d={`M-58,${top + step * (i + 1)} q18,4 30,0`} stroke={dark} strokeWidth={6} fill="none" strokeLinecap="round" />
        ))}
        {/* thumb */}
        <ellipse cx={tb.x + 8} cy={tb.y + 30} rx={58} ry={48} fill={skin} />
        <path d={limb(tb.x, tb.y, tx, ty, 50, 38)} fill={skin} />
        {nail(tb.x, tb.y, tx, ty, 34, light)}
      </g>
    );
  }

  // variant "two": left hand holds (palm under the phone, thumb on the left edge), right index finger taps
  const fist = { x: tx + 150, y: ty + 230 };
  const knuckle = { x: fist.x - 50, y: fist.y - 60 };
  if (part === "back")
    return (
      <g transform={`translate(${x} ${y}) scale(${k})`}>
        <path d={`M-10,${B} C-40,${H + 60} -70,${H * 0.85} -38,${H * 0.66} Q-20,${H * 0.6} 30,${H * 0.66} L250,${H * 0.9} L300,${B} Z`} fill={skin} />
        <path d={`M-40,${B} C-30,${H + 140} 60,${H + 120} 140,${H + 124} C210,${H + 128} 280,${H + 150} 300,${B} Z`} fill={sleeve} />
      </g>
    );
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      {/* left thumb resting on the left edge */}
      <path d={limb(-40, H * 0.8, 22, H * 0.6, 40, 28)} fill={skin} />
      {nail(-40, H * 0.8, 22, H * 0.6, 28, light)}
      {/* right hand: sleeve, fist, curled fingers, pointing index finger */}
      <path
        d={`M${fist.x - 40},${B + 200} L${fist.x - 50},${fist.y + 60} Q${fist.x + 10},${fist.y + 30} ${fist.x + 80},${fist.y + 50} L${fist.x + 200},${B + 200} Z`}
        fill={sleeve2 ?? shadeHex(sleeve, -0.15)}
      />
      <path d={limb(knuckle.x, knuckle.y, tx, ty, 34, 28)} fill={skin} />
      {nail(knuckle.x, knuckle.y, tx, ty, 26, light)}
      <rect x={fist.x - 90} y={fist.y - 70} width={160} height={150} rx={62} fill={skin} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={fist.x - 104 + i * 8} y={fist.y - 22 + i * 38} width={78} height={42} rx={21} fill={dark} />
          <rect x={fist.x - 104 + i * 8} y={fist.y - 26 + i * 38} width={78} height={40} rx={20} fill={skin} />
        </g>
      ))}
    </g>
  );
};

const HAIR = ["#3b2a52", "#2a1d22", "#6b3f2a", "#c98b4a", "#1d1a2e", "#8a4a7a"];
const SKINS = ["#f2b48c", "#e0a07a", "#c98a62", "#8f5a3c", "#f5c6a5", "#b5774f"];

/**
 * A seated person on a small sofa, looking down at the phone in their hands, face lit by the screen. ~260 tall at
 * s = 1 (feet at y). `t` animates breathing, blinking and thumb taps; `seed` picks hair style/colour.
 */
export const FlatPerson: React.FC<{
  x: number;
  y: number;
  s?: number;
  t?: number;
  variant?: "bean" | "figure";
  seed?: number;
  skin?: string;
  shirt?: string;
  pants?: string;
  hair?: string;
  sofa?: string | false;
  glow?: number;
}> = ({ x, y, s = 1, t = 0, variant = "bean", seed = 1, skin, shirt = "#3fd28f", pants = "#3b2f7e", hair, sofa = "#5a4796", glow = 1 }) => {
  const id = useSvgId("prs");
  const r = rng(seed * 977 + 3);
  const hairStyle = Math.floor(r() * 4);
  const sk = skin ?? SKINS[Math.floor(r() * SKINS.length)];
  const hc = hair ?? HAIR[Math.floor(r() * HAIR.length)];
  const breathe = Math.sin(t * 1.8) * 1.5;
  const blink = (t * 0.6 + r()) % 3.2 < 0.12 ? 0.15 : 1;
  const tap = Math.max(0, Math.sin(t * 7)) * 2;
  const bean = variant === "bean";
  // proportions
  const head = bean ? { x: 2, y: -178 + breathe * 0.6, r: 38 } : { x: 2, y: -214 + breathe * 0.6, r: 27 };
  const shoulderY = bean ? -140 : -168;
  const phone = { x: 14, y: bean ? -100 : -124 };
  const skDark = shadeHex(sk, -0.14);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs>
        <clipPath id={`${id}-h`}>
          <circle cx={head.x} cy={head.y} r={head.r} />
        </clipPath>
        <radialGradient id={`${id}-g`}>
          <stop offset="0" stopColor="#9fe7ff" stopOpacity={0.35 * glow} />
          <stop offset="1" stopColor="#9fe7ff" stopOpacity={0} />
        </radialGradient>
      </defs>
      {/* sofa */}
      {sofa && (
        <g>
          <rect x={-120} y={-150} width={240} height={110} rx={28} fill={sofa} />
          <rect x={-136} y={-46} width={272} height={46} rx={18} fill={shadeHex(sofa, 0.08)} />
          <rect x={-150} y={-96} width={40} height={96} rx={18} fill={shadeHex(sofa, -0.12)} />
          <rect x={110} y={-96} width={40} height={96} rx={18} fill={shadeHex(sofa, -0.12)} />
          <rect x={-120} y={0} width={14} height={12} rx={3} fill={shadeHex(sofa, -0.35)} />
          <rect x={106} y={0} width={14} height={12} rx={3} fill={shadeHex(sofa, -0.35)} />
        </g>
      )}
      {/* long hair falls behind the shoulders */}
      <HairBack style={hairStyle} head={head} color={hc} />
      {/* legs: thighs on the seat, shins down, shoes */}
      {[-1, 1].map((side) => (
        <g key={side}>
          <rect x={side < 0 ? -40 : 4} y={-52} width={36} height={30} rx={14} fill={pants} />
          <rect x={side < 0 ? -36 : 8} y={-36} width={28} height={40} rx={12} fill={shadeHex(pants, -0.1)} />
          <ellipse cx={side < 0 ? -22 : 26} cy={4} rx={22} ry={10} fill="#241c44" />
        </g>
      ))}
      {/* torso */}
      {bean ? (
        <path d={`M-46,-40 C-50,-110 -40,${shoulderY + 4} 0,${shoulderY - 2 + breathe} C40,${shoulderY + 4} 50,-110 46,-40 Z`} fill={shirt} />
      ) : (
        <>
          <rect x={-9} y={head.y + head.r - 6} width={18} height={24} fill={skDark} />
          <path
            d={`M-48,-40 L-46,${shoulderY + 12} Q-46,${shoulderY + breathe} -30,${shoulderY + breathe} L30,${shoulderY + breathe} Q46,${shoulderY + breathe} 46,${shoulderY + 12} L48,-40 Z`}
            fill={shirt}
          />
          <path d={`M-14,${shoulderY + breathe} L0,${shoulderY + 16} L14,${shoulderY + breathe} Z`} fill={skDark} />
        </>
      )}
      {/* arms to the phone (upper arm in the shirt colour for "figure": sleeves) */}
      {[-1, 1].map((side) => {
        const sx = side * (bean ? 38 : 42);
        const sy = shoulderY + (bean ? 18 : 10);
        const ex = side * (bean ? 50 : 52);
        const ey = bean ? -66 : -84;
        const hx = phone.x + side * 22;
        const hy = phone.y + 18;
        return (
          <g key={side}>
            <path d={limb(sx, sy, ex, ey, bean ? 13 : 12, bean ? 12 : 11)} fill={bean ? shadeHex(shirt, -0.08) : shirt} />
            <path d={limb(ex, ey, hx, hy, bean ? 12 : 10, bean ? 11 : 9)} fill={bean ? shadeHex(shirt, -0.08) : sk} />
          </g>
        );
      })}
      {/* phone and hands */}
      <circle cx={phone.x} cy={phone.y - 20} r={60} fill={`url(#${id}-g)`} />
      <g transform={`rotate(-14 ${phone.x} ${phone.y})`}>
        <rect x={phone.x - 13} y={phone.y - 22} width={26} height={44} rx={5} fill="#1d1747" />
        <rect x={phone.x - 10} y={phone.y - 18} width={20} height={34} rx={3} fill="#9fe7ff" />
      </g>
      <circle cx={phone.x - 18} cy={phone.y + 14} r={bean ? 11 : 9} fill={sk} />
      <circle cx={phone.x + 18} cy={phone.y + 12 - tap} r={bean ? 11 : 9} fill={sk} />
      {/* head: face, screen light on the face, hair */}
      <circle cx={head.x} cy={head.y} r={head.r} fill={sk} />
      <g clipPath={`url(#${id}-h)`}>
        <circle cx={head.x - head.r * 1.55} cy={head.y + head.r * 0.2} r={head.r * 0.85} fill={skDark} opacity={0.5} />
        <ellipse cx={phone.x + 6} cy={head.y + head.r * 1.15} rx={head.r * 1.1} ry={head.r * 0.6} fill="#9fe7ff" opacity={0.16 * glow} />
      </g>
      {/* eyes look down at the phone; blink */}
      {[-1, 1].map((side) => (
        <ellipse key={side} cx={head.x + 4 + side * head.r * 0.34} cy={head.y + head.r * 0.12} rx={head.r * 0.085} ry={head.r * 0.11 * blink} fill="#241c44" />
      ))}
      {!bean &&
        [-1, 1].map((side) => (
          <path
            key={side}
            d={`M${head.x + 4 + side * head.r * 0.34 - 5},${head.y - head.r * 0.12} q5,-3 10,0`}
            stroke={shadeHex(hc, 0.1)}
            strokeWidth={2.6}
            fill="none"
            strokeLinecap="round"
          />
        ))}
      <path
        d={`M${head.x - head.r * 0.12},${head.y + head.r * 0.45} q${head.r * 0.16},${head.r * 0.12} ${head.r * 0.32},0`}
        stroke="#7a3d3a"
        strokeWidth={bean ? 3 : 2.4}
        fill="none"
        strokeLinecap="round"
      />
      {bean &&
        [-1, 1].map((side) => (
          <circle key={side} cx={head.x + 4 + side * head.r * 0.55} cy={head.y + head.r * 0.36} r={head.r * 0.13} fill="#ff8f9e" opacity={0.35} />
        ))}
      <HairFront style={hairStyle} head={head} color={hc} />
    </g>
  );
};

type Head = { x: number; y: number; r: number };

/** Hair behind the body (only style 3, long hair, has a back part). */
const HairBack: React.FC<{ style: number; head: Head; color: string }> = ({ style, head, color }) =>
  style === 3 ? (
    <path
      d={`M${head.x - head.r - 4},${head.y} Q${head.x - head.r - 10},${head.y + head.r * 2.1} ${head.x},${head.y + head.r * 1.9} Q${head.x + head.r + 10},${head.y + head.r * 2.1} ${head.x + head.r + 4},${head.y} Z`}
      fill={color}
    />
  ) : null;

/** Hair on top of the head. Styles: 0 side sweep · 1 bun · 2 curls · 3 long (front part) · 4 bald with a side fringe · 5 short, neat side part. */
const HairFront: React.FC<{ style: number; head: Head; color: string }> = ({ style, head, color }) => (
  <>
    {style === 0 && (
      <path
        d={`M${head.x - head.r},${head.y - 2} Q${head.x - head.r},${head.y - head.r * 1.25} ${head.x + head.r * 0.2},${head.y - head.r * 1.05} Q${head.x + head.r * 1.05},${head.y - head.r * 0.9} ${head.x + head.r},${head.y - head.r * 0.15} Q${head.x + head.r * 0.2},${head.y - head.r * 0.75} ${head.x - head.r},${head.y - 2} Z`}
        fill={color}
      />
    )}
    {style === 1 && (
      <>
        <circle cx={head.x + head.r * 0.15} cy={head.y - head.r * 1.1} r={head.r * 0.42} fill={color} />
        <path
          d={`M${head.x - head.r},${head.y} A${head.r},${head.r} 0 0 1 ${head.x + head.r},${head.y} Q${head.x},${head.y - head.r * 0.6} ${head.x - head.r},${head.y} Z`}
          fill={color}
        />
      </>
    )}
    {style === 2 &&
      Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI * (1.05 + (i / 8) * 0.9);
        return <circle key={i} cx={head.x + Math.cos(a) * head.r * 0.92} cy={head.y + Math.sin(a) * head.r * 0.92} r={head.r * 0.3} fill={color} />;
      })}
    {style === 3 && (
      <path
        d={`M${head.x - head.r - 2},${head.y - head.r * 0.05} A${head.r + 2},${head.r + 2} 0 0 1 ${head.x + head.r + 2},${head.y - head.r * 0.05} Q${head.x + head.r * 0.3},${head.y - head.r * 0.95} ${head.x - head.r - 2},${head.y - head.r * 0.05} Z`}
        fill={color}
      />
    )}
    {style === 4 &&
      [-1, 1].map((side) => (
        <path
          key={side}
          d={`M${head.x + side * head.r * 1.02},${head.y + head.r * 0.25} Q${head.x + side * head.r * 1.12},${head.y - head.r * 0.45} ${head.x + side * head.r * 0.62},${head.y - head.r * 0.72} Q${head.x + side * head.r * 0.82},${head.y - head.r * 0.2} ${head.x + side * head.r * 0.8},${head.y + head.r * 0.25} Z`}
          fill={color}
        />
      ))}
    {style === 5 && (
      <path
        d={`M${head.x - head.r * 1.02},${head.y - head.r * 0.05} Q${head.x - head.r * 1.05},${head.y - head.r * 1.12} ${head.x - head.r * 0.1},${head.y - head.r * 1.08} Q${head.x + head.r * 0.95},${head.y - head.r * 1.05} ${head.x + head.r * 1.02},${head.y - head.r * 0.2} Q${head.x + head.r * 0.3},${head.y - head.r * 0.62} ${head.x - head.r * 0.3},${head.y - head.r * 0.68} Q${head.x - head.r * 0.8},${head.y - head.r * 0.6} ${head.x - head.r * 1.02},${head.y - head.r * 0.05} Z`}
        fill={color}
      />
    )}
  </>
);

export type Pose = "sit" | "stand" | "walk";
export type Action = "idle" | "phone" | "wave" | "shrug" | "think" | "cheer" | "type" | "reach" | "hold";
export type Expression = "neutral" | "happy" | "surprised" | "confused" | "worried";

/**
 * How open the mouth is (0..1) at time `t` (seconds) from word timings ({ from, to } in seconds, e.g. the manifest's
 * words): open-close flaps at syllable rate inside words, closed between them. Deterministic.
 */
export const mouthFromWords = (words: { from: number; to: number }[], t: number) => {
  const w = words.find((x) => t >= x.from && t <= x.to);
  if (!w) return 0;
  const k = (t - w.from) / Math.max(0.05, w.to - w.from);
  const syll = Math.max(1, Math.round((w.to - w.from) / 0.18));
  return 0.35 + 0.65 * Math.abs(Math.sin(k * syll * Math.PI));
};

/** A rounded mitten hand (thumb nub up), centred on (x, y), rotated by `rot` degrees. Never a lone finger. */
const Mitten: React.FC<{ x: number; y: number; r: number; rot: number; skin: string }> = ({ x, y, r, rot, skin }) => (
  <g transform={`rotate(${rot} ${x} ${y})`}>
    <ellipse
      cx={x + r * 0.95}
      cy={y + r * 0.1}
      rx={r * 0.42}
      ry={r * 0.62}
      fill={shadeHex(skin, -0.12)}
      transform={`rotate(25 ${x + r * 0.95} ${y + r * 0.1})`}
    />
    <rect x={x - r * 0.8} y={y - r * 1.05} width={r * 1.6} height={r * 1.9} rx={r * 0.8} fill={skin} />
  </g>
);

/** An open hand, palm towards us, four short fingers spread evenly + thumb out: a clear "hello", centred on (x, y). */
const OpenHand: React.FC<{ x: number; y: number; r: number; rot: number; skin: string }> = ({ x, y, r, rot, skin }) => (
  <g transform={`rotate(${rot} ${x} ${y + r})`}>
    {[-1.5, -0.5, 0.5, 1.5].map((k) => (
      <rect
        key={k}
        x={x + k * r * 0.5 - r * 0.22 + k * r * 0.06}
        y={y - r * 1.55 + Math.abs(k) * r * 0.18}
        width={r * 0.44}
        height={r * 1.3}
        rx={r * 0.22}
        fill={skin}
        transform={`rotate(${k * 7} ${x + k * r * 0.5} ${y})`}
      />
    ))}
    <rect x={x - r * 0.95} y={y - r * 0.6} width={r * 1.9} height={r * 1.55} rx={r * 0.7} fill={skin} />
    <rect x={x - r * 1.45} y={y - r * 0.35} width={r * 0.95} height={r * 0.45} rx={r * 0.22} fill={skin} transform={`rotate(-35 ${x - r * 0.9} ${y})`} />
  </g>
);

/**
 * A stylized person (the "bean" look) that can stand, walk and sit, do a few readable actions, show an expression and
 * talk. Origin = between the feet. ~300 tall standing at s = 1. `facing` -1 mirrors. Gestures use mitten hands
 * (rule: no lone pointing finger). Wave/cheer/think/shrug read at thumbnail size.
 */
export const FlatCharacter: React.FC<{
  x: number;
  y: number;
  s?: number;
  t?: number;
  pose?: Pose;
  action?: Action;
  expression?: Expression;
  talk?: number;
  look?: number;
  facing?: 1 | -1;
  seed?: number;
  skin?: string;
  shirt?: string;
  pants?: string;
  hair?: string;
  glow?: number;
  /** override the seeded hair style (0–5; 4 = bald with a side fringe, 5 = short neat) */
  hairStyle?: number;
  /** period / character details for stand-ins: round glasses, a beard or moustache, a tie, an open coat (lab coat, jacket) */
  glasses?: boolean;
  beard?: "full" | "moustache";
  tie?: string;
  coat?: string;
  /** what the hands hold for "hold" / "reach" (drawn at the right hand, body coordinates) */
  holding?: React.ReactNode;
}> = ({
  x,
  y,
  s = 1,
  t = 0,
  pose = "stand",
  action = "idle",
  expression = "neutral",
  talk = 0,
  look = 0,
  facing = 1,
  seed = 1,
  skin,
  shirt = "#3fd28f",
  pants = "#3b2f7e",
  hair,
  glow = 1,
  hairStyle: hairOverride,
  glasses,
  beard,
  tie,
  coat,
  holding,
}) => {
  const id = useSvgId("chr");
  const r = rng(seed * 977 + 3);
  const seededStyle = Math.floor(r() * 4);
  const hairStyle = hairOverride ?? seededStyle;
  const sk = skin ?? SKINS[Math.floor(r() * SKINS.length)];
  const hc = hair ?? HAIR[Math.floor(r() * HAIR.length)];
  const skDark = shadeHex(sk, -0.14);
  const sleeve = shadeHex(shirt, -0.08);
  const sit = pose === "sit";
  const walk = pose === "walk";
  const ph = t * 2 * Math.PI * 1.5; // walk phase (1.5 steps of each leg per second)
  const bob = walk ? -Math.abs(Math.sin(ph)) * 5 : Math.sin(t * 1.8) * 1.5;
  const hipY = sit ? -46 : -86;
  const shoulderY = (sit ? -140 : -180) + bob;
  const shrugUp = action === "shrug" ? -8 : 0;
  const head: Head = { x: 2, y: (sit ? -178 : -218) + bob * 0.8 + shrugUp * 0.5, r: 38 };
  const blink = (t * 0.6 + r()) % 3.2 < 0.12 ? 0.15 : 1;
  const tilt = action === "shrug" ? 6 : action === "think" ? -5 : expression === "confused" ? 7 : 0;
  // hands: where each hand is (body coordinates), plus mitten rotation when shown as a mitten
  const sy = shoulderY + 18 + shrugUp;
  const hand = (side: -1 | 1): { e: [number, number]; h: [number, number]; mitten?: number; open?: number } => {
    switch (action) {
      case "phone":
        return { e: [side * 50, sit ? -66 : -104], h: [14 + side * 22, (sit ? -100 : -138) + 18] };
      case "wave":
        return side === 1 ? { e: [64, sy - 6], h: [76, sy - 66], open: Math.sin(t * 9) * 18 } : { e: [-50, sy + 46], h: [-46, sy + 92] };
      case "cheer":
        return { e: [side * 64, sy - 14], h: [side * 74, sy - 76], mitten: side * (8 + Math.sin(t * 6 + side) * 6) };
      case "shrug":
        return { e: [side * 58, sy + 44], h: [side * 94, sy + 24] };
      case "type": // both hands forward on a desk / keyboard, fingers tapping
        return { e: [side * 30 + 26, sy + 52], h: [side * 14 + 70, sy + 78 - Math.max(0, Math.sin(t * 11 + side * 1.7)) * 5], mitten: 80 };
      case "reach": // right hand forward and up (writing on a board, reaching a shelf); left hand rests
        return side === 1
          ? { e: [58, sy + 20], h: [96 + Math.sin(t * 3) * 6, sy - 34 + Math.cos(t * 3) * 5], mitten: 20 }
          : { e: [-50, sy + 46], h: [-46, sy + 92] };
      case "hold": // both hands in front of the chest holding something up to look at
        return { e: [side * 46, sy + 50], h: [side * 18 + 40, sy + 30], mitten: 60 };
      case "think":
        return side === 1 ? { e: [44, sy + 54], h: [head.x + 16, head.y + head.r * 0.95] } : { e: [-44, sy + 52], h: [30, sy + 58] };
      default:
        return { e: [side * 50, sy + 46], h: [side * 46, sy + 92] };
    }
  };
  const walkSwing = (side: -1 | 1) => (walk && action === "idle" ? -side * Math.sin(ph) * 26 : 0);
  // eyes and mouth by expression
  const ex = (side: number) => head.x + 4 + side * head.r * 0.34 + look * head.r * 0.12;
  const eyeY = head.y + head.r * (action === "phone" ? 0.12 : 0.02);
  const brow = (side: number) => {
    const bx = ex(side);
    const by = eyeY - head.r * 0.3;
    if (expression === "surprised") return `M${bx - 7},${by - 7} q7,-6 14,0`;
    if (expression === "worried") return `M${bx - 7},${by + side * 3} L${bx + 7},${by - side * 3}`;
    if (expression === "confused") return side === 1 ? `M${bx - 7},${by - 8} q7,-6 14,2` : `M${bx - 7},${by + 1} L${bx + 7},${by + 1}`;
    return "";
  };
  const mx = head.x + 4 + look * head.r * 0.1;
  const my = head.y + head.r * 0.46;
  const mouth = () => {
    const open = Math.max(talk, expression === "surprised" ? 0.8 : 0);
    if (open > 0.05) {
      const w = head.r * (expression === "surprised" ? 0.18 : 0.26);
      return <ellipse cx={mx} cy={my + 2} rx={w} ry={head.r * 0.2 * open + 2} fill="#5a2430" />;
    }
    if (expression === "happy")
      return <path d={`M${mx - head.r * 0.24},${my - 3} Q${mx},${my + head.r * 0.32} ${mx + head.r * 0.24},${my - 3} Z`} fill="#5a2430" />;
    if (expression === "worried")
      return (
        <path
          d={`M${mx - head.r * 0.16},${my + 5} q${head.r * 0.16},${-head.r * 0.12} ${head.r * 0.32},0`}
          stroke="#7a3d3a"
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
        />
      );
    if (expression === "confused")
      return (
        <path
          d={`M${mx - head.r * 0.16},${my + 2} q${head.r * 0.08},-4 ${head.r * 0.16},0 t${head.r * 0.16},0`}
          stroke="#7a3d3a"
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
        />
      );
    return (
      <path
        d={`M${mx - head.r * 0.12},${my} q${head.r * 0.16},${head.r * 0.12} ${head.r * 0.32},0`}
        stroke="#7a3d3a"
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />
    );
  };
  const legs = () => {
    if (sit)
      return [-1, 1].map((side) => (
        <g key={side}>
          <rect x={side < 0 ? -40 : 4} y={-52} width={36} height={30} rx={14} fill={pants} />
          <rect x={side < 0 ? -36 : 8} y={-36} width={28} height={40} rx={12} fill={shadeHex(pants, -0.1)} />
          <ellipse cx={side < 0 ? -22 : 26} cy={4} rx={22} ry={10} fill="#241c44" />
        </g>
      ));
    return [-1, 1].map((side) => {
      const st = walk ? Math.sin(ph + (side > 0 ? Math.PI : 0)) : 0;
      const fx = side * 18 + st * 34;
      const lift = walk ? Math.max(0, Math.cos(ph + (side > 0 ? Math.PI : 0))) * 16 : 0;
      return (
        <g key={side}>
          <path d={limb(side * 17, hipY + bob, fx, -10 - lift, 15, 13)} fill={side < 0 ? pants : shadeHex(pants, -0.1)} />
          <ellipse cx={fx + facing * 6} cy={-6 - lift} rx={22} ry={10} fill="#241c44" />
        </g>
      );
    });
  };
  const arm = (side: -1 | 1) => {
    const a = hand(side);
    const sw = walkSwing(side);
    const hx = a.h[0] + sw;
    const hy = a.h[1];
    const sx = side * 38;
    return (
      <g key={side}>
        <path d={limb(sx, sy, a.e[0] + sw * 0.5, a.e[1], 13, 12)} fill={sleeve} />
        <path d={limb(a.e[0] + sw * 0.5, a.e[1], hx, hy, 12, 11)} fill={sleeve} />
        {a.open !== undefined ? (
          <>
            <OpenHand x={hx} y={hy - 8} r={16} rot={a.open} skin={sk} />
            {[0, 1].map((k) => (
              <path
                key={k}
                d={`M${hx + 30 + k * 12},${hy - 40 - k * 6} q10,14 0,28`}
                stroke={FLAT2.white}
                strokeWidth={3}
                fill="none"
                strokeLinecap="round"
                opacity={0.5 + 0.3 * Math.sin(t * 9 + k)}
              />
            ))}
          </>
        ) : a.mitten !== undefined ? (
          <Mitten x={hx} y={hy - 6} r={14} rot={a.mitten * (side === 1 ? 1 : -1)} skin={sk} />
        ) : (
          <circle cx={hx} cy={hy} r={11} fill={sk} />
        )}
      </g>
    );
  };
  const phoneAt = { x: 14, y: sit ? -100 : -138 };
  return (
    <g transform={`translate(${x} ${y}) scale(${s * facing} ${s})`}>
      <defs>
        <clipPath id={`${id}-h`}>
          <circle cx={head.x} cy={head.y} r={head.r} />
        </clipPath>
      </defs>
      <ellipse cx={0} cy={2} rx={sit ? 0 : 52} ry={9} fill="#000" opacity={0.18} />
      {sit && (
        <g>
          <rect x={-70} y={-58} width={140} height={22} rx={10} fill="#5a4796" />
          <rect x={-58} y={-36} width={12} height={38} rx={4} fill="#4a3a86" />
          <rect x={46} y={-36} width={12} height={38} rx={4} fill="#4a3a86" />
        </g>
      )}
      <HairBack style={hairStyle} head={head} color={hc} />
      {legs()}
      <path
        d={`M-46,${hipY + 6} C-50,${hipY - 64} -40,${shoulderY + 4 + shrugUp} 0,${shoulderY - 2 + shrugUp} C40,${shoulderY + 4 + shrugUp} 50,${hipY - 64} 46,${hipY + 6} Z`}
        fill={shirt}
      />
      {tie && (
        <path
          d={`M-6,${shoulderY + 4 + shrugUp} L6,${shoulderY + 4 + shrugUp} L9,${shoulderY + 70 + shrugUp} L0,${shoulderY + 82 + shrugUp} L-9,${shoulderY + 70 + shrugUp} Z`}
          fill={tie}
        />
      )}
      {coat &&
        [-1, 1].map((side) => (
          <path
            key={side}
            d={`M${side * 46},${hipY + 14} C${side * 50},${hipY - 64} ${side * 40},${shoulderY + 4 + shrugUp} ${side * 4},${shoulderY - 2 + shrugUp} L${side * 18},${shoulderY + 40 + shrugUp} L${side * 16},${hipY + 14} Z`}
            fill={side < 0 ? coat : shadeHex(coat, -0.08)}
          />
        ))}
      {arm(-1)}
      {action === "phone" && (
        <g>
          <circle cx={phoneAt.x} cy={phoneAt.y - 20} r={60} fill="#9fe7ff" opacity={0.08 * glow} />
          <g transform={`rotate(-14 ${phoneAt.x} ${phoneAt.y})`}>
            <rect x={phoneAt.x - 13} y={phoneAt.y - 22} width={26} height={44} rx={5} fill="#1d1747" />
            <rect x={phoneAt.x - 10} y={phoneAt.y - 18} width={20} height={34} rx={3} fill="#9fe7ff" />
          </g>
        </g>
      )}
      <g transform={`rotate(${tilt} ${head.x} ${head.y + head.r})`}>
        <circle cx={head.x} cy={head.y} r={head.r} fill={sk} />
        <g clipPath={`url(#${id}-h)`}>
          <circle cx={head.x - head.r * 1.55} cy={head.y + head.r * 0.2} r={head.r * 0.85} fill={skDark} opacity={0.5} />
        </g>
        {[-1, 1].map((side) =>
          expression === "happy" && talk < 0.05 ? (
            <path key={side} d={`M${ex(side) - 6},${eyeY + 3} q6,-8 12,0`} stroke="#241c44" strokeWidth={3.4} fill="none" strokeLinecap="round" />
          ) : (
            <ellipse
              key={side}
              cx={ex(side)}
              cy={eyeY}
              rx={head.r * (expression === "surprised" ? 0.12 : 0.085)}
              ry={head.r * (expression === "surprised" ? 0.15 : 0.11) * blink}
              fill="#241c44"
            />
          ),
        )}
        {[-1, 1].map((side) => {
          const d = brow(side);
          return d ? <path key={side} d={d} stroke={shadeHex(hc, 0.1)} strokeWidth={3.4} fill="none" strokeLinecap="round" /> : null;
        })}
        {mouth()}
        {(expression === "happy" || expression === "neutral") &&
          [-1, 1].map((side) => (
            <circle key={side} cx={head.x + 4 + side * head.r * 0.55} cy={head.y + head.r * 0.36} r={head.r * 0.13} fill="#ff8f9e" opacity={0.35} />
          ))}
        <HairFront style={hairStyle} head={head} color={hc} />
        {beard === "full" && (
          <path
            d={`M${head.x - head.r * 0.92},${head.y + head.r * 0.05} Q${head.x - head.r * 0.85},${head.y + head.r * 1.35} ${head.x + 4},${head.y + head.r * 1.42} Q${head.x + head.r * 0.9},${head.y + head.r * 1.35} ${head.x + head.r * 0.96},${head.y + head.r * 0.05} Q${head.x + head.r * 0.5},${head.y + head.r * 0.62} ${mx},${my - 2} Q${head.x - head.r * 0.5},${head.y + head.r * 0.62} ${head.x - head.r * 0.92},${head.y + head.r * 0.05} Z`}
            fill={hc}
          />
        )}
        {beard && (
          <path
            d={`M${mx - head.r * 0.34},${my - 3} Q${mx},${my - head.r * 0.26} ${mx + head.r * 0.34},${my - 3} Q${mx},${my - head.r * 0.08} ${mx - head.r * 0.34},${my - 3} Z`}
            fill={shadeHex(hc, 0.06)}
          />
        )}
        {glasses &&
          [-1, 1].map((side) => (
            <circle key={side} cx={ex(side)} cy={eyeY} r={head.r * 0.21} fill="#cfe9ff" fillOpacity={0.18} stroke="#241c44" strokeWidth={2.6} />
          ))}
        {glasses && <line x1={ex(-1) + head.r * 0.21} y1={eyeY} x2={ex(1) - head.r * 0.21} y2={eyeY} stroke="#241c44" strokeWidth={2.4} />}
      </g>
      {arm(1)}
      {holding && <g transform={`translate(${hand(1).h[0]} ${hand(1).h[1]})`}>{holding}</g>}
    </g>
  );
};
