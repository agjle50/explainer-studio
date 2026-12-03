// Procedural Gaussian splats: soft 3D volumes built in code (no scan to download). Pure and seeded: the same options
// give the same splats in every render. <Splats construct={galaxySplats({...})} /> draws them (three/Splats.tsx).
import { rng } from "./textures";

/** One splat: centre, per-axis size (world units), rotation (Euler radians), opacity 0..1, colour as linear RGB 0..1. */
export type Splat = { c: [number, number, number]; s: [number, number, number]; r: [number, number, number]; a: number; rgb: [number, number, number] };

const hsl = (h: number, s: number, l: number): [number, number, number] => {
  // HSL (0..1) → RGB (0..1)
  const k = (n: number) => (n + h * 12) % 12;
  const f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
};

export type GalaxyOptions = {
  count?: number;
  arms?: number;
  /** outer radius (world units) */
  radius?: number;
  /** how tightly the arms wind */
  twist?: number;
  /** disc thickness at the centre */
  thickness?: number;
  /** hue of the core and of the rim (0..1) */
  hue?: [number, number];
  /** splat size range */
  size?: [number, number];
  seed?: number;
};

/** A spiral galaxy: bright core, arms that drift in hue towards the rim. */
export function galaxySplats({
  count = 40000,
  arms = 3,
  radius = 3.5,
  twist = 1.6,
  thickness = 0.25,
  hue = [0.58, 0.85],
  size = [0.006, 0.03],
  seed = 7,
}: GalaxyOptions = {}): Splat[] {
  const rnd = rng(seed);
  const out: Splat[] = [];
  for (let i = 0; i < count; i++) {
    const arm = i % arms;
    const t = Math.pow(rnd(), 0.6); // denser towards the core
    const r = t * radius;
    const th = r * twist + (arm * Math.PI * 2) / arms + (rnd() - 0.5) * 0.5;
    const y = (rnd() - 0.5) * thickness * (1 - t * 0.85);
    const sz = size[0] + rnd() * (size[1] - size[0]);
    out.push({
      c: [Math.cos(th) * r, y, Math.sin(th) * r],
      s: [sz, sz * 0.6, sz],
      r: [rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI],
      a: 0.55 + rnd() * 0.45,
      rgb: hsl(hue[0] + (hue[1] - hue[0]) * t + (rnd() - 0.5) * 0.04, 0.8, 0.82 - t * 0.4),
    });
  }
  return out;
}

export type CloudOptions = {
  count?: number;
  /** half-size of the box it fills: [x, y, z] */
  extent?: [number, number, number];
  /** base colour (0..1 RGB) and how much each splat's brightness varies */
  rgb?: [number, number, number];
  variation?: number;
  /** splat size range: big soft splats read as fog, smoke or a nebula */
  size?: [number, number];
  /** overall opacity of each splat */
  opacity?: number;
  seed?: number;
};

/** A soft volume (fog bank, smoke, nebula, dust): many large faint splats, thicker in the middle. */
export function cloudSplats({
  count = 6000,
  extent = [3, 1, 3],
  rgb = [0.6, 0.7, 0.9],
  variation = 0.25,
  size = [0.08, 0.3],
  opacity = 0.12,
  seed = 11,
}: CloudOptions = {}): Splat[] {
  const rnd = rng(seed);
  const g = () => (rnd() + rnd() + rnd()) / 1.5 - 1; // −1..1, peaked at 0
  const out: Splat[] = [];
  for (let i = 0; i < count; i++) {
    const v = 1 + (rnd() - 0.5) * 2 * variation;
    const sz = size[0] + rnd() * (size[1] - size[0]);
    out.push({
      c: [g() * extent[0], g() * extent[1], g() * extent[2]],
      s: [sz, sz * (0.5 + rnd() * 0.5), sz],
      r: [rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI],
      a: opacity * (0.5 + rnd()),
      rgb: [Math.min(1, rgb[0] * v), Math.min(1, rgb[1] * v), Math.min(1, rgb[2] * v)],
    });
  }
  return out;
}
