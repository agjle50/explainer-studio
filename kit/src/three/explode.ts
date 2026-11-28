import * as THREE from "three";
import { ease } from "../anim";

/**
 * Exploded-view timing (port of claude-animation-skills /breakdown, MIT).
 * Each part has an assembled height y0 and an exploded height y1; parts leave in `order`
 * (top layer first by default), each a little after the previous one.
 */
export type ExplodePart = { y0: number; y1: number };
export type ExplodeOpts = { start: number; dur: number; stagger?: number; order?: number[]; back?: number; backDur?: number };

/** Part i's height at `frame`. `back` = frame it starts re-assembling (optional). */
export const explodeY = (parts: ExplodePart[], frame: number, o: ExplodeOpts): number[] => {
  const order = o.order ?? parts.map((_, i) => parts.length - 1 - i);
  const st = o.stagger ?? 2;
  return parts.map((p, i) => {
    const k = order.indexOf(i);
    let e = ease.inOut3(Math.min(1, Math.max(0, (frame - o.start - k * st) / o.dur)));
    if (o.back !== undefined) e *= 1 - ease.inOut3(Math.min(1, Math.max(0, (frame - o.back - (parts.length - 1 - k) * st) / (o.backDur ?? o.dur))));
    return p.y0 + (p.y1 - p.y0) * e;
  });
};

/** World position of a point on an exploded part: local point → part lift → group transform (rotation Y/X, position). */
export const explodedPoint = (
  local: [number, number, number],
  lift: number,
  group: { rotY?: number; rotX?: number; pos?: [number, number, number]; scale?: number },
) => {
  const v = new THREE.Vector3(local[0], local[1] + lift, local[2]).multiplyScalar(group.scale ?? 1);
  v.applyEuler(new THREE.Euler(group.rotX ?? 0, group.rotY ?? 0, 0, "YXZ"));
  if (group.pos) v.add(new THREE.Vector3(...group.pos));
  return v;
};
