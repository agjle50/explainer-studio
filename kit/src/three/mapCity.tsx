import React, { useMemo } from "react";
import * as THREE from "three";
import { rng } from "./textures";
import { useDisposable } from "./useDisposable";

/**
 * Style "map-route" (port of claude-animation-skills /map-route, MIT): a clean white 3D city map
 * with parks, a river and bridges; a route that draws itself; a red pin that drops with a bounce.
 * Map units: streets every 4 units (CELL), north = −z. Use with <Stage3D lighting={false} fx={false} shadows>
 * and <MapLights/>. Overlay cards are plain 2D (shot.project for positions).
 */
export const MAP = {
  bg: "#eef0f1",
  ground: "#f7f7f5",
  pad: "#e6e6e2",
  park: "#d3e9c6",
  water: "#9fcbf2",
  bank: "#dfe3e0",
  trees: ["#8fcd78", "#7cbf68"],
  pin: "#f0483e",
  route: "#2f7cf6",
  CELL: 4,
};

export const MapLights: React.FC<{ target?: [number, number] }> = ({ target = [0, 0] }) => {
  const light = useMemo(() => {
    const d = new THREE.DirectionalLight("#ffffff", 1.55);
    d.castShadow = true;
    d.shadow.mapSize.set(2048, 2048);
    Object.assign(d.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 160 });
    d.shadow.bias = -0.0006;
    d.shadow.normalBias = 0.02;
    return d;
  }, []);
  React.useEffect(() => () => light.dispose(), [light]);
  light.position.set(target[0] - 18, 34, target[1] + 12);
  light.target.position.set(target[0], 0, target[1] - 4);
  light.target.updateMatrixWorld();
  return (
    <>
      <color attach="background" args={[MAP.bg]} />
      <fog attach="fog" args={[MAP.bg, 90, 170]} />
      <hemisphereLight args={["#ffffff", "#cfd3d6", 1.9]} />
      <primitive object={light} />
      <primitive object={light.target} />
    </>
  );
};

const ribbonGeo = (pts: THREE.Vector2[], hw: number, y: number) => {
  const pos: number[] = [],
    idx: number[] = [];
  const N = pts.length;
  for (let i = 0; i < N; i++) {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(N - 1, i + 1)];
    const t = b.clone().sub(a).normalize();
    pos.push(pts[i].x - t.y * hw, y, pts[i].y + t.x * hw, pts[i].x + t.y * hw, y, pts[i].y - t.x * hw);
    if (i) {
      const k = (i - 1) * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

/** Default river: a gentle sine band across the map (module constant so memos stay stable). */
export const defaultRiver = (x: number) => -18 + 2.2 * Math.sin(x * 0.16 + 0.6);
const DEFAULT_PARKS = ["-4,-7", "-3,-7", "2,-3", "3,1", "-5,2", "4,-11", "-2,-12"];

export type CityOpts = {
  seed?: number;
  kx?: [number, number];
  kz?: [number, number];
  river?: ((x: number) => number) | null;
  riverHalfWidth?: number;
  parks?: string[];
  tallChance?: number;
};

/** White city: pavement pads, parks with round trees, instanced buildings, an optional river with bridges. */
export const MapCity: React.FC<CityOpts> = ({
  seed = 7,
  kx = [-9, 9],
  kz = [-22, 6],
  river = defaultRiver,
  riverHalfWidth = 1.75,
  parks = DEFAULT_PARKS,
  tallChance = 0.07,
}) => {
  // NOTE: pass `river` as a stable function (module constant / useCallback) — a new function each
  // render would rebuild the whole city every frame.
  const C = MAP.CELL,
    ST = 1,
    BLK = C - ST;
  const data = useMemo(() => {
    const r = rng(seed);
    const pads: [number, number, boolean][] = [],
      lots: number[][] = [],
      trees: number[][] = [];
    const PK = new Set(parks);
    for (let i = kx[0]; i < kx[1]; i++)
      for (let j = kz[0]; j < kz[1]; j++) {
        const cx = i * C + C / 2,
          cz = j * C + C / 2;
        if (river && Math.abs(cz - river(cx)) < riverHalfWidth + 2.3) continue;
        const park = PK.has(`${i},${j}`) || r() < 0.05;
        pads.push([cx, cz, park]);
        if (park) {
          const n = 5 + Math.floor(r() * 5);
          for (let t = 0; t < n; t++) trees.push([cx + (r() - 0.5) * (BLK - 0.8), cz + (r() - 0.5) * (BLK - 0.8), 0.32 + r() * 0.22, r() < 0.5 ? 0 : 1]);
          continue;
        }
        const q = r(),
          s = BLK - 0.36;
        const h2 = s / 2 - 0.12;
        const parts =
          q < 0.22
            ? [[0, 0, s, s]]
            : q < 0.55
              ? r() < 0.5
                ? [
                    [-s / 4 - 0.06, 0, h2, s],
                    [s / 4 + 0.06, 0, h2, s],
                  ]
                : [
                    [0, -s / 4 - 0.06, s, h2],
                    [0, s / 4 + 0.06, s, h2],
                  ]
              : [
                  [-1, -1],
                  [1, -1],
                  [-1, 1],
                  [1, 1],
                ].map(([a, b]) => [a * (s / 4 + 0.06), b * (s / 4 + 0.06), h2, h2]);
        for (const [dx, dz, w, d] of parts) {
          const tall = r() < tallChance;
          lots.push([cx + dx, cz + dz, w, d, tall ? 1.9 + r() * 1.1 : 0.42 + r() * 1.0, 0.955 + r() * 0.045]);
        }
      }
    return { pads, lots, trees };
  }, [seed, kx.join(), kz.join(), parks.join(), riverHalfWidth, tallChance, river]);

  const mats = useMemo(
    () => ({
      pad: new THREE.MeshStandardMaterial({ color: MAP.pad, roughness: 1 }),
      park: new THREE.MeshStandardMaterial({ color: MAP.park, roughness: 1 }),
      bld: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.92 }),
      tree: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85 }),
      ground: new THREE.MeshStandardMaterial({ color: MAP.ground, roughness: 1 }),
      water: new THREE.MeshStandardMaterial({ color: MAP.water, roughness: 0.9, side: THREE.DoubleSide }),
      bank: new THREE.MeshStandardMaterial({ color: MAP.bank, roughness: 0.9, side: THREE.DoubleSide }),
    }),
    [],
  );
  const box = useDisposable(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const ico = useDisposable(() => new THREE.IcosahedronGeometry(1, 2), []);
  const padGeo = useDisposable(() => new THREE.BoxGeometry(BLK + 0.2, 0.04, BLK + 0.2), [BLK]);
  const inst = useMemo(() => {
    const m4 = new THREE.Matrix4(),
      col = new THREE.Color();
    const b = new THREE.InstancedMesh(box, mats.bld, data.lots.length);
    data.lots.forEach(([x, z, w, d, h, g], i) => {
      b.setMatrixAt(i, m4.makeScale(w, h, d).setPosition(x, 0, z));
      b.setColorAt(i, col.setRGB(g, g, g));
    });
    const t = new THREE.InstancedMesh(ico, mats.tree, data.trees.length);
    data.trees.forEach(([x, z, r, c], i) => {
      t.setMatrixAt(i, m4.makeScale(r, r * 0.92, r).setPosition(x, r * 0.9, z));
      t.setColorAt(i, col.set(MAP.trees[c]));
    });
    const pk = data.pads.filter((p) => p[2]),
      pv = data.pads.filter((p) => !p[2]);
    const mk = (list: [number, number, boolean][], mat: THREE.Material) => {
      const m = new THREE.InstancedMesh(padGeo, mat, list.length);
      list.forEach(([x, z], i) => m.setMatrixAt(i, m4.makeTranslation(x, 0.02, z)));
      m.receiveShadow = true;
      return m;
    };
    for (const m of [b, t]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    return { b, t, parks: mk(pk, mats.park), paves: mk(pv, mats.pad) };
  }, [data, box, ico, padGeo, mats]);
  const riverGeos = useMemo(() => {
    if (!river) return null;
    const pts = Array.from({ length: 201 }, (_, i) => new THREE.Vector2(-80 + i * 0.8, river(-80 + i * 0.8)));
    return { bank: ribbonGeo(pts, riverHalfWidth + 0.55, 0.012), water: ribbonGeo(pts, riverHalfWidth, 0.02) };
  }, [river, riverHalfWidth]);
  // one cleanup per resource group (a cleanup must never free something the next render reuses)
  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  React.useEffect(() => () => Object.values(inst).forEach((m) => m.dispose()), [inst]);
  React.useEffect(
    () => () => {
      riverGeos?.bank.dispose();
      riverGeos?.water.dispose();
    },
    [riverGeos],
  );
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow material={mats.ground}>
        <planeGeometry args={[400, 400]} />
      </mesh>
      {riverGeos && (
        <>
          <mesh geometry={riverGeos.bank} material={mats.bank} receiveShadow />
          <mesh geometry={riverGeos.water} material={mats.water} receiveShadow />
          {Array.from({ length: kx[1] - kx[0] + 1 }, (_, k) => {
            const x = (kx[0] + k) * C;
            return (
              <mesh key={k} position={[x, 0.06, river!(x)]} castShadow receiveShadow material={mats.ground}>
                <boxGeometry args={[ST + 0.3, 0.12, riverHalfWidth * 2 + 1.6]} />
              </mesh>
            );
          })}
        </>
      )}
      <primitive object={inst.paves} />
      <primitive object={inst.parks} />
      <primitive object={inst.b} />
      <primitive object={inst.t} />
    </group>
  );
};

/** Waypoints ([x, z], on streets = multiples of 4) → rounded corners → evenly resampled points. */
export const routePath = (wp: [number, number][], radius = 1.6, step = 0.06) => {
  const v = (a: [number, number]) => new THREE.Vector2(a[0], a[1]);
  const out = [v(wp[0])];
  for (let i = 1; i < wp.length - 1; i++) {
    const A = v(wp[i - 1]),
      P = v(wp[i]),
      B = v(wp[i + 1]);
    const c1 = P.clone().add(A.clone().sub(P).normalize().multiplyScalar(radius));
    const c2 = P.clone().add(B.clone().sub(P).normalize().multiplyScalar(radius));
    out.push(c1);
    for (let k = 1; k < 12; k++) {
      const t = k / 12;
      out.push(c1.clone().lerp(P, t).lerp(P.clone().lerp(c2, t), t));
    }
    out.push(c2);
  }
  out.push(v(wp[wp.length - 1]));
  const res = [out[0].clone()];
  let carry = 0;
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1],
      b = out[i],
      seg = a.distanceTo(b);
    let d = step - carry;
    while (d <= seg) {
      res.push(a.clone().lerp(b, d / seg));
      d += step;
    }
    carry = seg - (d - step);
  }
  res.push(out[out.length - 1].clone());
  return res;
};
/** point on a resampled path at progress 0..1 */
export const routeAt = (path: THREE.Vector2[], p: number) => {
  const f = Math.min(1, Math.max(0, p)) * (path.length - 1),
    i = Math.floor(f),
    j = Math.min(path.length - 1, i + 1);
  return path[i].clone().lerp(path[j], f - i);
};

/** The route: white edge + coloured line drawn to `progress`, start ring, moving head with a pulse. */
export const RouteRibbon: React.FC<{ path: THREE.Vector2[]; progress: number; color?: string; width?: number; pulse?: number; head?: boolean }> = ({
  path,
  progress,
  color = MAP.route,
  width = 0.34,
  pulse = 0,
  head = true,
}) => {
  const edge = useDisposable(() => ribbonGeo(path, width + 0.16, 0.16), [path, width]);
  const line = useDisposable(() => ribbonGeo(path, width, 0.17), [path, width]);
  const k = Math.floor(Math.min(1, Math.max(0, progress)) * (path.length - 1));
  edge.setDrawRange(0, k * 6);
  line.setDrawRange(0, k * 6);
  const hp = routeAt(path, progress);
  const s = path[0];
  const disc = (r: number, c: string, pos: THREE.Vector2, y: number, order: number, opacity = 1, scale = 1) => (
    <mesh rotation-x={-Math.PI / 2} position={[pos.x, y, pos.y]} renderOrder={order} scale={scale}>
      <circleGeometry args={[r, 48]} />
      <meshBasicMaterial color={c} transparent opacity={opacity} polygonOffset polygonOffsetFactor={-order} />
    </mesh>
  );
  const ph = pulse % 1;
  return (
    <group>
      <mesh geometry={edge} renderOrder={2}>
        <meshBasicMaterial color="#ffffff" polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-8} />
      </mesh>
      <mesh geometry={line} renderOrder={3}>
        <meshBasicMaterial color={color} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-12} />
      </mesh>
      {disc(0.62, color, s, 0.19, 4)}
      {disc(0.36, "#ffffff", s, 0.2, 5)}
      {head && progress > 0 && (
        <>
          {disc(1, color, hp, 0.185, 4, 0.35 * (1 - ph), 0.8 + ph * 0.9)}
          {disc(0.72, "#ffffff", hp, 0.2, 6)}
          {disc(0.5, color, hp, 0.21, 7)}
        </>
      )}
    </group>
  );
};

/** Red map pin that drops at `t` seconds after its cue (t < 0 → hidden), one bounce + squash. */
export const MapPin: React.FC<{ x: number; z: number; t: number; color?: string; scale?: number }> = ({ x, z, t, color = MAP.pin, scale = 1 }) => {
  if (t <= 0) return null;
  let py = 0;
  if (t < 0.28) py = 9 * (1 - (t / 0.28) ** 2);
  else if (t < 0.5) py = 1.1 * Math.sin((Math.PI * (t - 0.28)) / 0.22);
  const sq = t > 0.28 && t < 0.4 ? 1 - 0.18 * Math.sin((Math.PI * (t - 0.28)) / 0.12) : 1;
  const k = Math.min(1, py / 9);
  return (
    <group position={[x, 0, z]} scale={scale}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.19} scale={1.2 - k * 0.5}>
        <circleGeometry args={[0.9, 40]} />
        <meshBasicMaterial color="#000" transparent opacity={0.16 * (1 - k * 0.8)} />
      </mesh>
      <group position-y={py} scale={[1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)]}>
        <mesh position-y={2.25} castShadow>
          <sphereGeometry args={[0.85, 40, 28]} />
          <meshStandardMaterial color={color} roughness={0.45} />
        </mesh>
        <mesh position-y={1.08} rotation-x={Math.PI} castShadow>
          <coneGeometry args={[0.6, 1.7, 40]} />
          <meshStandardMaterial color={color} roughness={0.45} />
        </mesh>
        <mesh position-y={2.3}>
          <sphereGeometry args={[0.34, 24, 16]} />
          <meshStandardMaterial color="#fff" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
};
