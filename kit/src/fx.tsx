import React from "react";
import { HtmlInCanvas, useVideoConfig } from "remotion";
import { glow } from "@remotion/effects/glow";
import { vignette } from "@remotion/effects/vignette";
import { noise } from "@remotion/effects/noise";
import { turbulentDisplace } from "@remotion/effects/turbulent-displace";
import { shine } from "@remotion/effects/shine";
import { lightLeak } from "@remotion/effects/light-leak";
import { rainFall } from "@remotion/effects/rain-fall";
import { snowFall } from "@remotion/effects/snow-fall";
import { chromaticAberration } from "@remotion/effects/chromatic-aberration";
import { lightTrail } from "@remotion/effects/light-trail";

/**
 * GPU effects for any shot (the "after effects" stack): 90 WebGPU effects from @remotion/effects, applied to whatever
 * is inside <FxLayer>. Full list with every parameter: docs/reference/EFFECTS-CATALOG.md (generated). When to use what, the
 * flat-style presets below, transitions and render cost: docs/guide/EFFECTS.md.
 * Runs in Remotion's bundled Chrome 158 (HTML-in-canvas + WebGPU are switched on by the renderer; verified here).
 * Deterministic: anything that moves takes `f` (frame) or `t` (seconds) from the scene, never wall time.
 */
type Effects = NonNullable<React.ComponentProps<typeof HtmlInCanvas>["effects"]>;

/** Apply GPU effects to everything inside (full frame by default). */
export const FxLayer: React.FC<{ effects: Effects; children: React.ReactNode; width?: number; height?: number }> = ({ effects, children, width, height }) => {
  const v = useVideoConfig();
  return (
    <HtmlInCanvas width={width ?? v.width} height={height ?? v.height} effects={effects}>
      {children}
    </HtmlInCanvas>
  );
};

/**
 * Tuned looks for the flat style (defaults straight from the package are much too strong for this look:
 * e.g. the light leak covers the whole frame at progress 0.5). Combine by spreading: [...looks.filmic(f), ...].
 */
export const looks = {
  /** gentle film: soft vignette + fine animated grain */
  filmic: (f: number) => [vignette({ amount: 0.32, radius: 0.72, feather: 0.55 }), noise({ amount: 0.045, seed: f % 24 })],
  /** bright things bloom a little (lamps, screens, signal light) */
  dreamy: () => [glow({ radius: 16, intensity: 0.35, threshold: 0.62 })],
  /** stronger bloom for night scenes full of glowing light */
  neon: () => [glow({ radius: 12, intensity: 0.6, threshold: 0.5 })],
  /** water wobble: slow turbulent displacement (keep amount small: text must stay readable) */
  underwater: (t: number) => [turbulentDisplace({ amount: 5, size: 220, complexity: 2, evolution: t * 30 })],
  /** a quick glitch accent (data errors, faults): use for a few frames only */
  glitch: (amount = 6) => [chromaticAberration({ amount })],
};

export const accents = {
  /** a light sweep across the frame, progress 0 → 1 (reveals, "aha" moments) */
  shineSweep: (progress: number, angle = 30) => [shine({ progress, angle, haloIntensity: 0.22, coreIntensity: 0.3 })],
  /** a light leak for transitions: progress 0 → 1 over ~1 s; hueShift tints it */
  leak: (progress: number, seed = 1, hueShift = 0) => [lightLeak({ progress: Math.min(1, Math.max(0, progress)), seed, hueShift })],
  /** streaks behind bright moving things (signals, packets) */
  trail: (direction = 180, distance = 60) => [lightTrail({ direction, distance, intensity: 0.6, threshold: 0.55 })],
};

export const weather = {
  /** rain driven by the scene clock (t in seconds) */
  rain: (t: number, wind = 0) => [rainFall({ time: t, wind })],
  /** snow driven by the scene clock (t in seconds) */
  snow: (t: number, wind = 25) => [snowFall({ time: t, wind })],
};
