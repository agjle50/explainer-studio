import { Easing, interpolate } from "remotion";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Approved house easings. `smooth` is the default for camera + objects. */
export const ease = {
  smooth: Easing.bezier(0.45, 0, 0.2, 1),
  travel: Easing.bezier(0.55, 0, 0.35, 1), // things moving along a path
  out: Easing.bezier(0.16, 1, 0.3, 1), // labels / UI arriving
  in: Easing.bezier(0.7, 0, 0.84, 0),
  linear: (t: number) => t,
  /** overshoot then settle (GSAP back.out); s ≈ 1.7 default, 2.5 = poppy */
  backOut:
    (s = 1.70158) =>
    (t: number) =>
      1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  /** cubic out / in-out (GSAP power2/power3 equivalents) */
  out3: (t: number) => 1 - Math.pow(1 - t, 3),
  inOut3: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};

/** 0→1 between two frames, clamped, eased. */
export const progress = (frame: number, from: number, to: number, easing = ease.smooth) => interpolate(frame, [from, to], [0, 1], { ...clamp, easing });

/** Fade in over [inStart,inEnd], optionally fade out over [outStart,outEnd]. */
export const fade = (frame: number, inStart: number, inEnd: number, outStart?: number, outEnd?: number) => {
  const a = interpolate(frame, [inStart, inEnd], [0, 1], clamp);
  if (outStart === undefined || outEnd === undefined) return a;
  return Math.min(a, interpolate(frame, [outStart, outEnd], [1, 0], clamp));
};

/** Seconds → frames at a given fps (rounded). */
export const sec = (s: number, fps = 24) => Math.round(s * fps);

/** Blink pattern for LEDs: on/off every `period` frames for `length` frames after `start`, decaying. */
export const blink = (frame: number, start: number, length = 26, period = 2) => {
  const since = frame - start;
  if (since < 0 || since >= length) return 0;
  return (Math.floor(since / period) % 2 === 0 ? 1 : 0.15) * (1 - since / (length + 4));
};

/** Keyframes: kf(t, [[t0, v0], [t1, v1], …], ease) → number or number[] (ported from claude-animation-skills anim.js, MIT). */
export const kf = <V extends number | number[]>(t: number, keys: [number, V][], easing: (x: number) => number = ease.smooth): V => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t <= t1) {
      const k = easing((t - t0) / (t1 - t0));
      return (
        Array.isArray(v0) ? (v0 as number[]).map((x, j) => x + ((v1 as number[])[j] - x) * k) : (v0 as number) + ((v1 as number) - (v0 as number)) * k
      ) as V;
    }
  }
  return keys[keys.length - 1][1];
};

/** Handheld camera drift / impact shake: [dx, dy, dz] in units; amp 1 ≈ 0.6 units. Deterministic in t (seconds). */
export const shake = (t: number, amp = 1, seed = 0): [number, number, number] => {
  const f = (a: number, b: number, c: number) => Math.sin(t * a + seed) * 0.5 + Math.sin(t * b + seed * 2.3) * 0.3 + Math.sin(t * c + seed * 4.1) * 0.2;
  return [f(1.3, 2.9, 5.1) * 0.6 * amp, f(1.7, 3.3, 4.7) * 0.6 * amp, f(0.9, 2.1, 6.3) * 0.4 * amp];
};
