import React, { useMemo } from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import {
  LeaderLabels,
  LowPolyCaption,
  LowPolyStage,
  M,
  MAP,
  MapCity,
  MapLights,
  MapPin,
  RouteRibbon,
  Stage3D,
  VoxelBuild,
  clamp,
  createShot,
  ease,
  explodeY,
  explodedPoint,
  fonts,
  lowPolyMaterials,
  makeVoxelTextures,
  pixelTex,
  routeAt,
  routePath,
  styleFonts,
  useLowPolyRes,
  type Block,
  type CamKey,
} from "@kit";

/* ───────────────────────── breakdown — exploded home router ───────────────────────── */
const RP = [
  { y0: 0, y1: 0 }, // base
  { y0: 1.2, y1: 6.5 }, // board
  { y0: 1.6, y1: 12.5 }, // heatsink (sits on the SoC)
  { y0: 1.2, y1: 19 }, // top cover
];
const EX = { start: 18, dur: 30, stagger: 2 };
const routerRot = (f: number) => -0.55 + 0.25 * ease.smooth(Math.min(1, f / 144));
const routerShot = createShot(
  [
    { frame: 0, position: [8, 38, 76], target: [0, 4, 0], shift: [-0.12, 0] },
    {
      frame: 60,
      position: [10, 60, 104],
      target: [0, 10, 0],
      shift: [-0.12, 0],
    },
  ],
  { aspect: 16 / 9, fov: 30 },
);

const RouterParts: React.FC<{ ys: number[] }> = ({ ys }) => {
  const pcb = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#0f3b2c",
        roughness: 0.6,
        metalness: 0.2,
      }),
    [],
  );
  const shell = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#e9ecef",
        roughness: 0.5,
        clearcoat: 0.3,
      }),
    [],
  );
  return (
    <>
      <group position-y={ys[0]}>
        <mesh position-y={0.6} material={M.graphite}>
          <boxGeometry args={[26, 1.2, 18]} />
        </mesh>
        {[
          [-11, -7],
          [11, -7],
          [-11, 7],
          [11, 7],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x, -0.2, z]} material={M.rubberBlack}>
            <cylinderGeometry args={[1, 1, 0.4, 16]} />
          </mesh>
        ))}
      </group>
      <group position-y={ys[1]}>
        <mesh position-y={0.1} material={pcb}>
          <boxGeometry args={[24, 0.2, 16]} />
        </mesh>
        <mesh position={[-2, 0.35, -1]} material={M.glossBlack}>
          <boxGeometry args={[3.4, 0.3, 3.4]} />
        </mesh>
        {[2.6, 4.6].map((x) => (
          <mesh key={x} position={[x, 0.3, -1]} material={M.matteBlack}>
            <boxGeometry args={[1.4, 0.2, 2.4]} />
          </mesh>
        ))}
        {[-8, 8].map((x) => (
          <mesh key={x} position={[x, 0.45, -3]} material={M.aluminium}>
            <boxGeometry args={[4, 0.5, 4]} />
          </mesh>
        ))}
        {[-8, -5, -2, 1, 4].map((x, i) => (
          <mesh key={i} position={[x, 0.9, 6.6]} material={i === 0 ? M.gold : M.aluminium}>
            <boxGeometry args={[2.4, 1.6, 2.6]} />
          </mesh>
        ))}
      </group>
      <group position-y={ys[2]}>
        <mesh position={[-2, 0.5, -1]} material={M.aluminium}>
          <boxGeometry args={[6, 0.4, 6]} />
        </mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[-2 - 2.6 + i * 0.866, 1.6, -1]} material={M.aluminium}>
            <boxGeometry args={[0.25, 1.8, 6]} />
          </mesh>
        ))}
      </group>
      <group position-y={ys[3]}>
        <mesh position-y={2.95} material={shell}>
          <boxGeometry args={[26.4, 0.5, 18.4]} />
        </mesh>
        {[
          [0, 1.5, 9, 26.4, 3, 0.4],
          [0, 1.5, -9, 26.4, 3, 0.4],
          [13, 1.5, 0, 0.4, 3, 18.4],
          [-13, 1.5, 0, 0.4, 3, 18.4],
        ].map(([x, y, z, w, h, d], i) => (
          <mesh key={i} position={[x, y, z]} material={shell}>
            <boxGeometry args={[w, h, d]} />
          </mesh>
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} position={[-8 + i * 2, 3.22, -4]} material={M.matteBlack}>
            <boxGeometry args={[0.7, 0.05, 6]} />
          </mesh>
        ))}
      </group>
    </>
  );
};

export const BreakdownDemo: React.FC = () => {
  const f = useCurrentFrame();
  const ys = explodeY(RP, f, EX);
  const rot = routerRot(f);
  const at = (part: number, local: [number, number, number]) => (fr: number) => explodedPoint(local, explodeY(RP, fr, EX)[part], { rotY: routerRot(fr) });
  return (
    <Stage3D
      shot={routerShot}
      lighting={{ shadows: { scale: 120, opacity: 0.6 } }}
      overlay={
        <>
          <div
            style={{
              position: "absolute",
              left: 80,
              top: 70,
              fontFamily: fonts.mono,
              fontSize: 26,
              letterSpacing: 3,
              color: "#b9c8dc",
            }}
          >
            <b style={{ color: "#fff" }}>HOME ROUTER</b> / EXPLODED VIEW
          </div>
          <LeaderLabels
            shot={routerShot}
            start={50}
            settleFrame={100}
            accent="#F08A5D"
            items={[
              {
                anchor: at(3, [12, 3.2, -2]),
                title: "Top cover",
                note: "vented plastic shell",
              },
              {
                anchor: at(2, [1, 2.4, -1]),
                title: "Heatsink",
                note: "pulls heat off the SoC",
              },
              {
                anchor: at(1, [8, 0.7, -3]),
                title: "Wi-Fi radios",
                note: "2.4 GHz + 5 GHz",
              },
              {
                anchor: at(1, [-0.3, 0.5, -1]),
                title: "SoC",
                note: "CPU + switch chip",
              },
              {
                anchor: at(1, [4, 1.7, 6.6]),
                title: "Ethernet ports",
                note: "1 WAN + 4 LAN",
              },
              {
                anchor: at(0, [13, 0.6, 4]),
                title: "Base",
                note: "feet + antenna leads",
              },
            ]}
          />
        </>
      }
    >
      <group rotation-y={rot}>
        <RouterParts ys={ys} />
      </group>
    </Stage3D>
  );
};

/* ───────────────────────── map-route — fibre from home to the data centre ───────────────────────── */
const WP: [number, number][] = [
  [-8, 10],
  [-8, -4],
  [0, -4],
  [0, -28],
  [8, -28],
  [8, -42],
];
const PATH = routePath(WP);
const MAP_DUR = 108,
  DRAW0 = 6,
  DRAW1 = 66,
  PIN = 63;
const prog = (f: number) => ease.inOut3(Math.min(1, Math.max(0, (f - DRAW0) / (DRAW1 - DRAW0))));
const sm = (a: number, b: number, x: number) => ease.smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));
const mapShot = createShot(
  Array.from({ length: MAP_DUR / 3 + 1 }, (_, i): CamKey => {
    const f = i * 3,
      t = f / 24;
    const lag = routeAt(PATH, Math.max(0, prog(f) - 0.02));
    const fin = sm(2.45, MAP_DUR / 24, t);
    const tg = new THREE.Vector3(lag.x, 0, lag.y).lerp(new THREE.Vector3(3, 0, -27), fin * 0.85);
    const intro = sm(0, 1, t);
    const dist = 58 - 14 * intro + 26 * fin;
    const pol = THREE.MathUtils.degToRad(34 + 8 * intro - 10 * fin);
    const az = THREE.MathUtils.degToRad(28 - 18 * sm(0, MAP_DUR / 24, t));
    return {
      frame: f,
      position: [tg.x + dist * Math.sin(pol) * Math.sin(az), dist * Math.cos(pol), tg.z + dist * Math.sin(pol) * Math.cos(az)],
      target: [tg.x, 0, tg.z - 3],
      ease: ease.linear,
    };
  }),
  { aspect: 16 / 9, fov: 30, near: 0.5, far: 300 },
);

export const MapRouteDemo: React.FC = () => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const p = prog(f);
  const head = routeAt(PATH, p);
  const end = PATH[PATH.length - 1];
  const hops = Math.max(1, Math.round(1 + p * 6));
  const card = mapShot.project(new THREE.Vector3(end.x, 3.6, end.y), f, W, H);
  const ca = sm(PIN + 10, PIN + 16, f);
  return (
    <Stage3D
      shot={mapShot}
      lighting={false}
      fx={false}
      shadows
      overlay={
        <>
          <div
            style={{
              position: "absolute",
              left: 70,
              top: 60,
              display: "flex",
              gap: 18,
              alignItems: "center",
              background: "#fff",
              borderRadius: 22,
              padding: "18px 28px",
              boxShadow: "0 10px 30px rgba(0,0,0,.12)",
              fontFamily: fonts.sans,
            }}
          >
            <div
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                background: MAP.route,
                color: "#fff",
                display: "grid",
                placeItems: "center",
                fontSize: 24,
                fontWeight: 700,
              }}
            >
              ▲
            </div>
            <div>
              <div style={{ fontSize: 34, fontWeight: 700, color: "#111" }}>{p >= 1 ? "Arrived" : `Hop ${hops} of 7`}</div>
              <div style={{ fontSize: 22, color: "#666" }}>{p >= 1 ? "18 ms round trip" : `${(4.2 * (1 - p)).toFixed(1)} km of fibre to go`}</div>
            </div>
          </div>
          {ca > 0 && (
            <div
              style={{
                position: "absolute",
                left: card.x,
                top: card.y - 20,
                transform: `translate(-50%,-100%) scale(${0.9 + 0.1 * ca})`,
                opacity: ca,
                background: "#fff",
                borderRadius: 18,
                padding: "14px 24px",
                boxShadow: "0 10px 30px rgba(0,0,0,.14)",
                fontFamily: fonts.sans,
                textAlign: "center",
                whiteSpace: "nowrap",
              }}
            >
              <div style={{ fontSize: 30, fontWeight: 700, color: "#111" }}>Data centre</div>
              <div style={{ fontSize: 22, color: "#666" }}>7 hops · 4.2 km</div>
            </div>
          )}
        </>
      }
    >
      <MapLights target={[head.x, head.y]} />
      <MapCity />
      <RouteRibbon path={PATH} progress={p} pulse={(f / 24) * 1.6} />
      <MapPin x={end.x} z={end.y} t={(f - PIN) / 24} />
    </Stage3D>
  );
};

/* ───────────────────────── low-poly — the first web server ───────────────────────── */
const lpShot = createShot(
  [
    { frame: 0, position: [-1.6, 1.45, 2.6], target: [0.2, 0.95, 0] },
    { frame: 120, position: [-0.7, 1.25, 1.55], target: [0.35, 0.98, 0] },
  ],
  { aspect: 16 / 9, fov: 52, near: 0.08, far: 80 },
);

export const LowPolyDemo: React.FC = () => {
  const f = useCurrentFrame();
  const res = useLowPolyRes(3);
  const mats = useMemo(() => {
    const { lam, basic } = lowPolyMaterials(res);
    const floor = pixelTex(32, 32, (g) => {
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          g.fillStyle = (x >> 3) % 2 === (y >> 3) % 2 ? "#6b5a48" : "#5d4d3d";
          g.fillRect(x, y, 1, 1);
        }
    });
    floor.repeat.set(6, 6);
    const wall = pixelTex(32, 32, (g) => {
      g.fillStyle = "#9c8a6e";
      g.fillRect(0, 0, 32, 32);
      g.fillStyle = "#8e7c62";
      for (let i = 0; i < 40; i++) g.fillRect((i * 13) % 32, (i * 7) % 32, 1, 1);
    });
    wall.repeat.set(4, 2);
    const screen = pixelTex(64, 48, (g) => {
      g.fillStyle = "#cfd2cf";
      g.fillRect(0, 0, 64, 48);
      g.fillStyle = "#7d8a9a";
      g.fillRect(2, 2, 60, 5);
      g.fillStyle = "#fff";
      g.fillRect(6, 11, 38, 30);
      g.fillStyle = "#333";
      for (let i = 0; i < 8; i++) g.fillRect(9, 14 + i * 3, 14 + ((i * 11) % 18), 1);
      g.fillStyle = "#2c4a8a";
      g.fillRect(9, 14, 20, 2);
    });
    const note = pixelTex(32, 16, (g) => {
      g.fillStyle = "#f4f1e6";
      g.fillRect(0, 0, 32, 16);
      g.fillStyle = "#c0201a";
      [3, 7, 11].forEach((y, i) => g.fillRect(3, y, 26 - i * 5, 2));
    });
    return {
      floor: lam({ map: floor }),
      wall: lam({ map: wall }),
      desk: lam({ color: "#8a6a48" }),
      cube: lam({ color: "#1a1a1d" }),
      mon: lam({ color: "#2a2a2e" }),
      screen: basic({ map: screen }),
      note: basic({ map: note }),
      key: lam({ color: "#3a3a3e" }),
      lamp: basic({ color: "#ffe6a8" }),
    };
  }, [res[0], res[1]]);
  const t = f / 24;
  const cap1 = interpolate(t, [0.3, 0.6, 2.4, 2.6], [0, 1, 1, 0], clamp);
  const cap2 = interpolate(t, [2.7, 3.0], [0, 1], clamp);
  const flick = 1 + 0.06 * Math.sin(t * 9) * Math.sin(t * 2.3);
  return (
    <LowPolyStage
      shot={lpShot}
      fog={["#4a3426", 3, 9]}
      overlay={
        <>
          <LowPolyCaption text="the first web server was one computer" opacity={cap1} />
          <LowPolyCaption text="with a note: do not power it down" opacity={cap2} />
        </>
      }
    >
      <pointLight position={[0.9, 1.6, 0.3]} intensity={3.2 * flick} distance={6} color="#ffc98a" />
      <directionalLight position={[-3, 4, 3]} intensity={0.6} color="#ffe9d0" />
      <mesh rotation-x={-Math.PI / 2} material={mats.floor}>
        <planeGeometry args={[12, 12]} />
      </mesh>
      <mesh position={[0, 1.5, -0.7]} material={mats.wall}>
        <planeGeometry args={[8, 3]} />
      </mesh>
      {/* desk */}
      <mesh position={[0, 0.74, 0]} material={mats.desk}>
        <boxGeometry args={[1.8, 0.06, 0.8]} />
      </mesh>
      {[
        [-0.85, -0.35],
        [0.85, -0.35],
        [-0.85, 0.35],
        [0.85, 0.35],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.36, z]} material={mats.desk}>
          <boxGeometry args={[0.06, 0.72, 0.06]} />
        </mesh>
      ))}
      {/* the cube (server) + its note */}
      <mesh position={[0.5, 0.92, -0.05]} material={mats.cube}>
        <boxGeometry args={[0.3, 0.3, 0.3]} />
      </mesh>
      <mesh position={[0.5, 0.95, 0.102]} material={mats.note}>
        <planeGeometry args={[0.2, 0.1]} />
      </mesh>
      {/* monitor + keyboard */}
      <mesh position={[-0.25, 1.0, -0.1]} material={mats.mon}>
        <boxGeometry args={[0.46, 0.38, 0.3]} />
      </mesh>
      <mesh position={[-0.25, 1.0, 0.052]} material={mats.screen}>
        <planeGeometry args={[0.38, 0.29]} />
      </mesh>
      <mesh position={[-0.25, 0.78, 0.2]} material={mats.key}>
        <boxGeometry args={[0.44, 0.02, 0.15]} />
      </mesh>
      {/* desk lamp */}
      <mesh position={[0.82, 0.95, -0.2]} rotation-z={0.3} material={mats.key}>
        <cylinderGeometry args={[0.01, 0.01, 0.4, 5]} />
      </mesh>
      <mesh position={[0.9, 1.15, -0.2]} rotation-z={-0.6} material={mats.lamp}>
        <coneGeometry args={[0.07, 0.1, 6]} />
      </mesh>
    </LowPolyStage>
  );
};

/* ───────────────────────── minecraft-like voxels — a comms hut and mast ───────────────────────── */
const voxShot = createShot(
  [
    { frame: 0, position: [13, 9, 15], target: [0, 3.4, 0], shift: [0, -0.06] },
    {
      frame: 120,
      position: [18, 12, 10],
      target: [0, 4.6, 0],
      shift: [0, -0.1],
    },
  ],
  { aspect: 16 / 9, fov: 40, near: 0.1, far: 200 },
);
const buildBlocks = (): Block[] => {
  const b: Block[] = [];
  for (let x = -4; x <= 4; x++)
    for (let z = -4; z <= 4; z++)
      b.push({
        type: "grass",
        x,
        y: -1,
        z,
        T: 0.1 + Math.hypot(x, z) * 0.05,
        h0: 1.4,
        sq: 0.1,
      });
  let k = 0;
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) b.push({ type: "cobble", x, y: 0, z, T: 0.55 + k++ * 0.012 });
  for (const y of [1, 2])
    for (let x = -2; x <= 2; x++)
      for (let z = -2; z <= 2; z++) {
        if (Math.abs(x) < 2 && Math.abs(z) < 2) continue;
        const window = y === 2 && (x === 0 || z === 0);
        b.push({
          type: window ? "glass" : "iron",
          x,
          y,
          z,
          T: 0.9 + (y - 1) * 0.35 + ((x + 2) * 5 + z + 2) * 0.008,
        });
      }
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) b.push({ type: "plank", x, y: 3, z, T: 1.7 + (x + z + 4) * 0.03 });
  for (let y = 4; y <= 7; y++) b.push({ type: "log", x: 0, y, z: 0, T: 2.05 + (y - 4) * 0.12 });
  b.push({ type: "led", x: 0, y: 8, z: 0, T: 2.7, D: 0.23, h0: 5.5, sq: 0.4 });
  return b;
};

export const VoxelDemo: React.FC = () => {
  const f = useCurrentFrame();
  const t = f / 24;
  const blocks = useMemo(buildBlocks, []);
  const glow = interpolate(t, [2.75, 3.1], [0, 1], clamp);
  const mats = useMemo(() => {
    const T = makeVoxelTextures(3);
    const L = (map: THREE.Texture, o: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ map, ...o });
    const side = L(T.grassSide);
    return {
      grass: [side, side, L(T.grassTop), L(T.dirt), side, side],
      cobble: L(T.cobble),
      iron: L(T.iron),
      glass: L(T.glass, {
        transparent: true,
        emissive: new THREE.Color("#ffb347"),
        emissiveIntensity: 0,
      }),
      plank: L(T.plank),
      log: L(T.logSide),
      led: L(T.led, {
        emissive: new THREE.Color("#ff3b30"),
        emissiveMap: T.led,
        emissiveIntensity: 0,
      }),
    } as Record<string, THREE.MeshLambertMaterial | THREE.MeshLambertMaterial[]>;
  }, []);
  (mats.glass as THREE.MeshLambertMaterial).emissiveIntensity = 0.8 * glow;
  (mats.led as THREE.MeshLambertMaterial).emissiveIntensity = 1.4 * glow * (0.75 + 0.25 * Math.sin(t * 8));
  const sun = useMemo(() => {
    const d = new THREE.DirectionalLight("#fff6e0", 2.2);
    d.position.set(-8, 16, 10);
    d.castShadow = true;
    d.shadow.mapSize.set(2048, 2048);
    Object.assign(d.shadow.camera, {
      left: -12,
      right: 12,
      top: 12,
      bottom: -12,
    });
    d.shadow.bias = -0.0008;
    return d;
  }, []);
  const PIX = styleFonts.pixelify();
  const line1 = "one block at a time";
  const shown = Math.floor(interpolate(t, [0.3, 1.4], [0, line1.length], clamp));
  const l1o = interpolate(t, [2.5, 2.65], [1, 0], clamp);
  const slam = interpolate(t, [2.7, 2.82], [2.2, 1], {
    ...clamp,
    easing: ease.out3,
  });
  return (
    <Stage3D
      shot={voxShot}
      lighting={false}
      fx={false}
      shadows
      overlay={
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 90,
            textAlign: "center",
            fontFamily: PIX,
            fontWeight: 700,
            color: "#fff",
            textShadow: "4px 4px 0 #3b3b3b",
          }}
        >
          {t < 2.7 ? (
            <div style={{ fontSize: 72, opacity: l1o }}>{line1.slice(0, shown)}</div>
          ) : (
            <div style={{ fontSize: 120, transform: `scale(${slam})` }}>online.</div>
          )}
        </div>
      }
    >
      <color attach="background" args={["#8fd0ff"]} />
      <fog attach="fog" args={["#8fd0ff", 30, 70]} />
      <hemisphereLight args={["#ffffff", "#6d8f5a", 1.4]} />
      <primitive object={sun} />
      <VoxelBuild blocks={blocks} t={t} materials={mats} />
    </Stage3D>
  );
};
