import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { ease } from "./anim";
import { styleFonts } from "./fonts";

/**
 * Shorts toolkit (ports of claude-animation-skills /stick-figure main.js + /zach-d-films, MIT):
 * 1–3 word pop captions from word timings, a shot list with whip-pan transitions (motion blur),
 * dips to black, and a 2D grade (vignette + film grain) that works over 2D or 3D shots.
 */

export type Word = { w: string; s: number; e: number; line?: number };
export type Chunk = { text: string; s: number; e: number };

/** Group word timings into caption chunks: ≤maxWords words, ≤maxChars chars, break after punctuation / sentence. */
export const chunkWords = (words: Word[], { maxWords = 2, maxChars = 13, gapHold = 0.5, tail = 0.25 } = {}): Chunk[] => {
  const out: (Chunk & { n: number })[] = [];
  let cur: (Chunk & { n: number }) | null = null;
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const brk = !cur || cur.n >= maxWords || (cur.text + " " + w.w).length > maxChars || /[.,?!;:]$/.test(prev?.w ?? "") || (prev && prev.line !== w.line);
    if (brk) {
      cur = { text: w.w, s: w.s, e: w.e, n: 1 };
      out.push(cur);
    } else if (cur) {
      cur.text += " " + w.w;
      cur.e = w.e;
      cur.n++;
    }
  });
  out.forEach((c, i) => {
    const n = out[i + 1];
    c.e = n && n.s - c.e < gapHold ? n.s : c.e + tail;
  });
  return out.map(({ text, s, e }) => ({ text, s, e }));
};

/** Caption style: lowercase, no punctuation (hyphens → spaces; letters, digits and % stay). */
export const capText = (s: string) =>
  s
    .toLowerCase()
    .replace(/[-–—]/g, " ")
    .replace(/[^\p{L}\p{N}% ]/gu, "")
    .replace(/\s+/g, " ")
    .trim();

/** The pop caption: white bold with a dark outline, ~70% down, pops in with a back-out. */
export const ChunkCaption: React.FC<{ chunks: Chunk[]; y?: number; size?: number; lower?: boolean; font?: string }> = ({
  chunks,
  y,
  size,
  lower = true,
  font,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const c = chunks.find((c) => t >= c.s && t < c.e);
  if (!c) return null;
  const k = Math.min(1, (t - c.s) / 0.1);
  const sc = 0.82 + 0.18 * ease.backOut(1.9)(k);
  const fs = size ?? (width > height ? 64 : 70);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        width,
        top: y ?? height * (width > height ? 0.8 : 0.7),
        textAlign: "center",
        transform: `translateY(-50%) scale(${sc})`,
      }}
    >
      <span
        style={{
          fontFamily: font ?? styleFonts.poppins(),
          fontWeight: 700,
          fontSize: fs,
          color: "#fff",
          WebkitTextStroke: `${fs * 0.19}px #111`,
          paintOrder: "stroke fill",
          filter: "drop-shadow(0 5px 9px rgba(0,0,0,.55))",
        }}
      >
        {lower ? capText(c.text) : c.text}
      </span>
    </div>
  );
};

export type ShotDef = { from: number; to: number; tr?: "whip" | "cut"; render: React.ReactNode };

const WhipBlur: React.FC<{ id: string; amount: number }> = ({ id, amount }) => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <filter id={id} x="-10%" y="0" width="120%" height="100%">
      <feGaussianBlur stdDeviation={`${amount} 0`} />
    </filter>
  </svg>
);

/**
 * A shot list in frames. Each shot renders inside a <Sequence> (its children see local frames).
 * `tr: "whip"` = the cut to the NEXT shot is a whip pan: ~0.2 s ease-in slide + horizontal blur out,
 * mirrored on the way in. Only the active shot is mounted, so heavy 3D shots don't overlap.
 */
export const ShotList: React.FC<{ shots: ShotDef[]; whip?: number; distance?: number }> = ({ shots, whip, distance }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const WT = whip ?? Math.round(0.2 * fps);
  const D = distance ?? width * 0.39;
  let i = shots.findIndex((s) => frame >= s.from && frame < s.to);
  if (i < 0) i = frame < shots[0].from ? 0 : shots.length - 1;
  const s = shots[i];
  let dx = 0,
    blur = 0;
  if (s.tr === "whip" && i < shots.length - 1 && frame > s.to - WT) {
    const p = ease.in((frame - (s.to - WT)) / WT);
    dx = -p * D;
    blur = p * width * 0.12;
  }
  const prev = shots[i - 1];
  if (prev?.tr === "whip" && frame < s.from + WT) {
    const p = 1 - ease.out((frame - s.from) / WT);
    dx = p * D;
    blur = p * width * 0.12;
  }
  const id = `whip-${i}`;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <WhipBlur id={id} amount={blur} />
      <AbsoluteFill style={{ transform: `translateX(${dx}px)`, filter: blur > 1 ? `url(#${id})` : undefined }}>
        <Sequence from={s.from} durationInFrames={s.to - s.from} layout="none">
          {s.render}
        </Sequence>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Dips to black: [fadeOutStart, black, blackEnd, fadeInEnd] in frames. */
export const DipToBlack: React.FC<{ fades: [number, number, number, number][] }> = ({ fades }) => {
  const f = useCurrentFrame();
  let o = 0;
  for (const [a, b, c, d] of fades) if (f >= a && f < d) o = Math.max(o, f < b ? (f - a) / (b - a) : f < c ? 1 : (d - f) / (d - c));
  return o > 0 ? <AbsoluteFill style={{ background: "#000", opacity: o }} /> : null;
};

/** 2D grade: soft violet vignette + animated film grain (deterministic per frame). */
export const Grade2D: React.FC<{ vignette?: number; grain?: number }> = ({ vignette = 0.32, grain = 0.07 }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const id = `grain-${f % 4}`;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {vignette > 0 && <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 47%, rgba(0,0,0,0) 45%, rgba(10,5,20,${vignette}) 100%)` }} />}
      {grain > 0 && (
        <svg width={width} height={height} style={{ position: "absolute", mixBlendMode: "overlay", opacity: grain * 6 }}>
          <filter id={id}>
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={1} seed={(f * 37) % 997} />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#${id})`} />
        </svg>
      )}
    </AbsoluteFill>
  );
};
