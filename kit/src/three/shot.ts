import * as THREE from "three";
import { ease as houseEase } from "../anim";

export type V3 = [number, number, number];

export type CamKey = {
  frame: number;
  position: V3;
  target: V3;
  fov?: number;
  /** lens shift as a fraction of the frame [x, y]: +x moves the picture RIGHT (frees the left side for a terminal/panel) */
  shift?: [number, number];
  /** easing used for the move that ARRIVES at this key */
  ease?: (t: number) => number;
};

export type Shot = {
  keys: CamKey[];
  aspect: number;
  near: number;
  far: number;
  at: (frame: number) => { position: THREE.Vector3; target: THREE.Vector3; fov: number; shift: [number, number] };
  camera: (frame: number) => THREE.PerspectiveCamera;
  /** world point → screen pixels (for 2D overlays that follow 3D objects) */
  project: (p: THREE.Vector3, frame: number, width: number, height: number) => { x: number; y: number; behind: boolean };
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Lens shift via view offset (aspect-independent units). Shared by ShotCamera and Shot.project. */
export const applyShift = (cam: THREE.PerspectiveCamera, shift: [number, number], aspect: number) => {
  const W = 1000 * aspect;
  const H = 1000;
  if (shift[0] === 0 && shift[1] === 0) cam.clearViewOffset();
  else cam.setViewOffset(W, H, -shift[0] * W, shift[1] * H, W, H);
};

/**
 * A camera move as keyframes. The same Shot drives the 3D camera (<ShotCamera>)
 * and the 2D overlays (Label3D), so labels always sit exactly on their objects.
 */
export const createShot = (keys: CamKey[], opts: { fov?: number; aspect?: number; near?: number; far?: number } = {}): Shot => {
  const sorted = [...keys].sort((a, b) => a.frame - b.frame);
  const baseFov = opts.fov ?? 32;
  const aspect = opts.aspect ?? 16 / 9;
  const near = opts.near ?? 1;
  const far = opts.far ?? 1000;

  const at = (frame: number) => {
    let i = sorted.findIndex((k) => k.frame >= frame);
    if (i === -1) i = sorted.length - 1;
    const b = sorted[i];
    const a = sorted[Math.max(0, i - 1)];
    const span = b.frame - a.frame;
    const raw = span <= 0 ? 1 : Math.min(1, Math.max(0, (frame - a.frame) / span));
    const t = (b.ease ?? houseEase.smooth)(raw);
    return {
      position: new THREE.Vector3(lerp(a.position[0], b.position[0], t), lerp(a.position[1], b.position[1], t), lerp(a.position[2], b.position[2], t)),
      target: new THREE.Vector3(lerp(a.target[0], b.target[0], t), lerp(a.target[1], b.target[1], t), lerp(a.target[2], b.target[2], t)),
      fov: lerp(a.fov ?? baseFov, b.fov ?? baseFov, t),
      shift: [lerp(a.shift?.[0] ?? 0, b.shift?.[0] ?? 0, t), lerp(a.shift?.[1] ?? 0, b.shift?.[1] ?? 0, t)] as [number, number],
    };
  };

  // Cache: many labels project through the same frame's camera.
  let lastFrame = NaN;
  let lastCam: THREE.PerspectiveCamera | null = null;
  const camera = (frame: number) => {
    if (frame === lastFrame && lastCam) return lastCam;
    const s = at(frame);
    const cam = new THREE.PerspectiveCamera(s.fov, aspect, near, far);
    cam.position.copy(s.position);
    cam.lookAt(s.target);
    applyShift(cam, s.shift, aspect);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    lastFrame = frame;
    lastCam = cam;
    return cam;
  };

  const project = (p: THREE.Vector3, frame: number, width: number, height: number) => {
    const v = p.clone().project(camera(frame));
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, behind: v.z > 1 };
  };

  return { keys: sorted, aspect, near, far, at, camera, project };
};
