import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { rng } from "./textures";

/**
 * Style "minecraft" (look only — never Mojang's textures, logos or characters; port of
 * claude-animation-skills /minecraft, MIT): 16×16 pixel textures drawn in code, blocks that drop in
 * with a bounce + squash, one per InstancedMesh draw call per block type. Positions are a pure
 * function of time, so any frame renders on its own.
 */
type RGBA = number[];
const C = (h: string): RGBA => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mul = (c: RGBA, k: number): RGBA => [
  Math.min(255, Math.max(0, Math.round(c[0] * k))),
  Math.min(255, Math.max(0, Math.round(c[1] * k))),
  Math.min(255, Math.max(0, Math.round(c[2] * k))),
];

export const voxelTex = (draw: (x: number, y: number) => RGBA, { mip = true }: { mip?: boolean } = {}) => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 16;
  const ctx = cv.getContext("2d")!;
  const img = ctx.createImageData(16, 16);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const p = draw(x, y),
        k = (y * 16 + x) * 4;
      img.data[k] = p[0];
      img.data[k + 1] = p[1];
      img.data[k + 2] = p[2];
      img.data[k + 3] = p.length > 3 ? p[3] : 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
  t.generateMipmaps = mip;
  t.anisotropy = 8;
  return t;
};

/** Procedural block textures (seeded). grass = [top, side, dirt] for a 6-face material array. */
export const makeVoxelTextures = (seed = 1) => {
  const r = rng(seed);
  const pick = (arr: RGBA[], w?: number[]) => {
    if (!w) return arr[Math.floor(r() * arr.length)];
    let s = w.reduce((a, b) => a + b, 0) * r();
    for (let i = 0; i < arr.length; i++) if ((s -= w[i]) <= 0) return arr[i];
    return arr[arr.length - 1];
  };
  const GREENS = ["#5c9b3b", "#65a443", "#6fad4b", "#558f37", "#79b655", "#4c8631"].map(C),
    GW = [3, 3, 2, 2, 1, 1];
  const DIRT = ["#866043", "#7a573c", "#96704d", "#6b4a31", "#8d6849", "#5f432c"].map(C);
  const drip = Array.from({ length: 16 }, () => 3 + (r() < 0.55 ? 1 : 0) + (r() < 0.22 ? 1 : 0));
  const cob = Array.from({ length: 10 }, () => [r() * 16, r() * 16, 0.78 + r() * 0.4]);
  const stonelike = (base: string, mortar: string) =>
    voxelTex((x, y) => {
      let d1 = 99,
        d2 = 99,
        k1 = 0;
      for (let i = 0; i < cob.length; i++)
        for (let ox = -16; ox <= 16; ox += 16)
          for (let oy = -16; oy <= 16; oy += 16) {
            const d = Math.hypot(x + 0.5 - cob[i][0] - ox, y + 0.5 - cob[i][1] - oy);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              k1 = i;
            } else if (d < d2) d2 = d;
          }
      if (d2 - d1 < 1.15) return mul(C(mortar), 0.9 + r() * 0.2);
      return mul(C(base), cob[k1][2] * (0.9 + r() * 0.2));
    });
  const planks = (pal: string[], seam: string) => {
    const offs = [3 + Math.floor(r() * 4), 9 + Math.floor(r() * 4), 1 + Math.floor(r() * 4), 7 + Math.floor(r() * 5)];
    const tone = Array.from({ length: 32 }, () => 0.9 + r() * 0.2);
    const P = pal.map(C);
    return voxelTex((x, y) => {
      const b = Math.floor(y / 4);
      if (y % 4 === 3) return mul(C(seam), 0.95 + r() * 0.1);
      if (x === offs[b]) return mul(C(seam), 1.1);
      return mul(pick(P), tone[b * 8 + (x >> 1)] * (0.95 + r() * 0.08));
    });
  };
  const bark = Array.from({ length: 16 }, () => pick(["#6a5032", "#5c4429", "#4d3820", "#76593a"].map(C)));
  const LEAF = ["#3c7b28", "#468b2f", "#306b21", "#295d1b", "#549a3b"].map(C);
  return {
    grassTop: voxelTex(() => pick(GREENS, GW)),
    grassSide: voxelTex((x, y) => (y < drip[x] ? mul(pick(GREENS, GW), 0.92) : r() < 0.05 ? C("#7d7a76") : pick(DIRT))),
    dirt: voxelTex(() => (r() < 0.04 ? C("#7d7a76") : pick(DIRT))),
    cobble: stonelike("#8b8b8b", "#4e4e4e"),
    iron: voxelTex((x, y) =>
      x === 0 || y === 0 || x === 15 || y === 15 ? C("#9ea3a8") : (x + y) % 7 === 0 ? C("#e8ecef") : mul(C("#d4d8dc"), 0.94 + r() * 0.08),
    ),
    plank: planks(["#b48c56", "#a7814d", "#bd975e", "#9e7848"], "#6f5333"),
    roof: planks(["#7a4a2e", "#6d4128", "#855236", "#633a23"], "#3f2414"),
    logSide: voxelTex((x) => mul(bark[x], r() < 0.16 ? 0.72 : 0.92 + r() * 0.16)),
    leaves: voxelTex(() => (r() < 0.13 ? [0, 0, 0, 0] : pick(LEAF)), { mip: false }),
    glass: voxelTex(
      (x, y) =>
        x === 0 || x === 15 || y === 0 || y === 15
          ? [222, 240, 248, 255]
          : (x - y === 3 && x > 4 && x < 10) || (x - y === -5 && x > 2 && x < 6)
            ? [255, 255, 255, 200]
            : [196, 228, 242, 46],
      { mip: false },
    ),
    lamp: voxelTex(
      (x, y) => (x < 2 || x > 13 || y < 2 || y > 13 ? mul(C("#3d3d46"), 0.9 + r() * 0.2) : pick(["#ffd66e", "#ffbe48", "#ffe7a0", "#ffc95a"].map(C))),
      { mip: false },
    ),
    led: voxelTex((x, y) => (x < 2 || x > 13 || y < 2 || y > 13 ? C("#2a2a30") : x > 4 && x < 11 && y > 4 && y < 11 ? C("#ff5048") : C("#c0302a")), {
      mip: false,
    }),
  };
};

export type Block = {
  type: string;
  x: number;
  y: number;
  z: number;
  /** landing time (s) */ T: number;
  /** fall duration */ D?: number;
  /** drop height */ h0?: number;
  /** squash amount */ sq?: number;
  spin?: number;
};

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4(),
  q4 = new THREE.Quaternion(),
  e4 = new THREE.Euler(),
  v4 = new THREE.Vector3(),
  s4 = new THREE.Vector3();

/** Drop-in with squash for one block at time t (s). */
export const blockMatrix = (b: Block, t: number) => {
  const D = b.D ?? 0.34,
    h0 = b.h0 ?? 2.6,
    sq0 = b.sq ?? 0.22,
    spin = b.spin ?? 0;
  const u = t - (b.T - D);
  if (u < 0) return ZERO;
  let yOff: number,
    sy: number,
    sxz: number,
    rot = 0;
  if (t < b.T) {
    const p = u / D;
    yOff = h0 * (1 - p * p);
    sy = sxz = 0.5 + 0.5 * p;
    rot = (1 - p) * (1 - p) * spin;
  } else {
    const v = t - b.T;
    yOff = v < 0.16 ? (sq0 > 0.3 ? 0.06 : 0.2) * Math.sin((Math.PI * v) / 0.16) : 0;
    const sq = sq0 * Math.exp(-v * 15) * Math.cos(v * 36);
    sy = 1 - sq;
    sxz = 1 + sq * 0.45;
  }
  q4.setFromEuler(e4.set(rot * 0.4, rot, 0));
  return m4.compose(v4.set(b.x, b.y + yOff + 0.5 * sy, b.z), q4, s4.set(sxz, sy, sxz));
};

/** Renders a build: one InstancedMesh per block type, matrices recomputed from `t` every frame. */
export const VoxelBuild: React.FC<{ blocks: Block[]; t: number; materials: Record<string, THREE.Material | THREE.Material[]> }> = ({
  blocks,
  t,
  materials,
}) => {
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const meshes = useMemo(() => {
    const out: { im: THREE.InstancedMesh; list: Block[] }[] = [];
    for (const [k, mat] of Object.entries(materials)) {
      const list = blocks.filter((b) => b.type === k);
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.castShadow = k !== "glass";
      im.receiveShadow = true;
      im.frustumCulled = false;
      out.push({ im, list });
    }
    return out;
  }, [blocks, materials, geo]);
  // one cleanup per resource group: the shared box lives as long as the component
  useEffect(() => () => meshes.forEach((m) => m.im.dispose()), [meshes]);
  useEffect(() => () => geo.dispose(), [geo]);
  for (const { im, list } of meshes) {
    list.forEach((b, i) => im.setMatrixAt(i, blockMatrix(b, t)));
    im.instanceMatrix.needsUpdate = true;
  }
  return (
    <>
      {meshes.map(({ im }, i) => (
        <primitive key={i} object={im} />
      ))}
    </>
  );
};
