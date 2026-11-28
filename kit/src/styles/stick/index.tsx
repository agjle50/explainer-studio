import React, { useLayoutEffect, useRef } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import * as D from "./draw";
import { styleFonts } from "../../fonts";

/**
 * Style "stick-figure" — bright cartoon world drawn on a 2D canvas: thick ink outlines, stick people
 * with big white heads and faces, constant camera drift, whip transitions, 1–2 word captions.
 * Port of claude-animation-skills /stick-figure (MIT). The drawing library (draw.ts) is vendored as-is;
 * this file gives it typed entry points and a Remotion canvas.
 *
 *   <StickCanvas draw={(ctx, t) => { S.applyCam(ctx, cam, 0.1); S.drawSky(ctx); … S.drawStick(ctx, {...}) }} />
 * Design space 1080×1920 (9:16); for 16:9 pass design={[1920, 1080]} and place things in that space.
 * Pair with <ShotList> (whip), <ChunkCaption>, <Grade2D> from the kit's shorts toolkit.
 */

export type Eyes = "normal" | "half" | "happy" | "smug" | "spiral" | "squint" | "wide" | "x";
export type Mouth = "smile" | "flat" | "frown" | "grin" | "o" | "smirk" | "teeth";
export type Face = {
  eyes?: Eyes;
  eyesL?: Eyes;
  eyesR?: Eyes;
  mouth?: Mouth;
  look?: [number, number];
  turn?: number;
  blink?: number;
  brow?: number;
  browAng?: number;
  browOne?: number;
  browUp?: number;
  eyeR?: number;
  pupil?: number;
};
/** limb = [upper angle, lower bend] in radians, or { ik: [x, y] } in body units for arms */
export type Limb = [number, number] | { ik: [number, number]; bend?: number };
export type StickOpts = {
  x: number;
  y: number;
  /** size in px (≈ height); default 400 */
  s?: number;
  flip?: 1 | -1;
  /** [shirt, stripe] colours — see PAL */
  cols?: [string, string];
  face?: Face;
  arms?: { L: Limb; R: Limb };
  legs?: { L: [number, number]; R: [number, number] };
  /** default "bandana" (upstream look); "none" for a bare head */
  hat?: "bandana" | "sailor" | "captain" | "none";
  hatCol?: string;
  dotCol?: string;
  belt?: boolean;
  vest?: string;
  lean?: number;
  headTilt?: number;
  bob?: number;
  squash?: number;
  alpha?: number;
  /** silhouette colour (draws a flat shape) */
  sil?: string;
  shadow?: boolean;
  shadowScale?: number;
  blush?: boolean;
  armLen?: number;
  /** draw something in the hand: (ctx, side 'L'|'R', handPos, angle, sign) */
  prop?: (ctx: CanvasRenderingContext2D, k: "L" | "R", hand: [number, number], ang: number, side: number) => void;
  propBehind?: (ctx: CanvasRenderingContext2D, k: "L" | "R", hand: [number, number], ang: number, side: number) => void;
  patch?: { pos: number; lift?: number };
};
export type Cam = { x: number; y: number; z: number; r?: number };

/** Everything in the vendored library (sky, sea, clouds, ship, barrel, crate, lantern, burst, puff, star5, sweat, text, kf, shake…). */
export const S = D as unknown as typeof D & {
  drawStick: (ctx: CanvasRenderingContext2D, o: StickOpts) => void;
  applyCam: (ctx: CanvasRenderingContext2D, cam: Cam, depth?: number) => void;
  PAL: Record<"red" | "blue" | "yellow" | "green" | "navy" | "purple", [string, string]>;
  POSE: Record<"idle" | "handsUp" | "hips", { arms: StickOpts["arms"]; legs: StickOpts["legs"] }>;
};
export const INK = "#221c22";

/** Walk cycle helpers from the example reel. */
export const walkLegs = (t: number, sp = 9, amp = 0.55): StickOpts["legs"] => ({
  L: [Math.sin(t * sp) * amp + 0.05, -Math.max(0, Math.sin(t * sp + 1)) * 0.7],
  R: [-Math.sin(t * sp) * amp + 0.05, -Math.max(0, -Math.sin(t * sp + 1)) * 0.7],
});
export const walkArms = (t: number, sp = 9, amp = 0.6): StickOpts["arms"] => ({
  L: [0.3 - Math.sin(t * sp) * amp, -0.3],
  R: [0.3 + Math.sin(t * sp) * amp, -0.3],
});

/**
 * A 2D canvas redrawn every frame. `draw(ctx, t, frame)` gets seconds since the start of its Sequence.
 * The canvas is the composition size; `design` is the coordinate space your drawing uses (scaled to fit).
 */
export const StickCanvas: React.FC<{
  draw: (ctx: CanvasRenderingContext2D, t: number, frame: number) => void;
  design?: [number, number];
  background?: string;
}> = ({ draw, design, background = "#000" }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const [dw, dh] = design ?? (width > height ? [1920, 1080] : [1080, 1920]);
  styleFonts.poppins(); // canvas text uses 'Poppins' / 'Lora' — make sure they are loaded
  styleFonts.lora();
  useLayoutEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    D.setStickSize(dw, dh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = "none";
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.scale(width / dw, height / dh);
    // applyCam() resets the transform; re-apply the design scale through a wrapped setTransform
    const base = ctx.setTransform.bind(ctx) as (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    const k = width / dw;
    (ctx as unknown as { setTransform: (...a: number[]) => void }).setTransform = (a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) =>
      base(a * k, b * k, c * k, d * k, e * k, f * k);
    try {
      draw(ctx, frame / fps, frame);
    } finally {
      (ctx as unknown as { setTransform: typeof base }).setTransform = base;
      ctx.restore();
    }
  });
  return <canvas ref={ref} width={width} height={height} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
};
