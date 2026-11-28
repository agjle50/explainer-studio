import { RoundedBox } from "@react-three/drei";
import { M, glow } from "@kit/three/materials";
import type { V3 } from "@kit/three/shot";
import { useDisposable } from "@kit/three/useDisposable";
import React, { useMemo } from "react";
import * as THREE from "three";

// Generic, topic-agnostic props. Units: 1 = 1 cm. Origin = bottom centre unless noted.

const screenTex = (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 540, h = 1170) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

export type ChatBubble = { text: string; mine?: boolean; status?: string };

/** Smartphone (7.4 × 15.6 × 0.8 cm) lying flat or standing; screen shows a chat or custom draw. */
export const Phone: React.FC<{
  position?: V3;
  rotation?: V3;
  scale?: number;
  bubbles?: ChatBubble[];
  typing?: string;
  draw?: (g: CanvasRenderingContext2D, w: number, h: number) => void;
  screenGlow?: number;
}> = ({ position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, bubbles = [], typing, draw, screenGlow = 1.15 }) => {
  const key = JSON.stringify({ bubbles, typing, d: !!draw });
  // useDisposable: bubbles/typing change during chat animations — free each replaced screen texture
  const tex = useDisposable(
    () =>
      screenTex((g, w, h) => {
        if (draw) return draw(g, w, h);
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "#0d1524");
        grad.addColorStop(1, "#070b14");
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#1a2436";
        g.fillRect(0, 0, w, 150);
        g.fillStyle = "#e8eef8";
        g.font = "600 40px Arial";
        g.fillText("Alex", 40, 105);
        let y = 230;
        g.font = "38px Arial";
        for (const b of bubbles) {
          const tw = g.measureText(b.text).width + 60;
          const x = b.mine ? w - tw - 30 : 30;
          g.fillStyle = b.mine ? "#2f7cf6" : "#2a3446";
          g.beginPath();
          g.roundRect(x, y, tw, 74, 30);
          g.fill();
          g.fillStyle = "#fff";
          g.fillText(b.text, x + 30, y + 50);
          if (b.status) {
            g.fillStyle = "#8ea3c2";
            g.font = "26px Arial";
            g.fillText(b.status, w - 30 - g.measureText(b.status).width, y + 108);
            g.font = "38px Arial";
          }
          y += 140;
        }
        // compose bar
        g.fillStyle = "#1a2436";
        g.beginPath();
        g.roundRect(24, h - 140, w - 48, 90, 45);
        g.fill();
        g.fillStyle = typing ? "#fff" : "#5d6d88";
        g.fillText(typing ?? "Message", 60, h - 80);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <RoundedBox args={[7.4, 0.8, 15.6]} radius={0.38} smoothness={6} position={[0, 0.4, 0]} material={M.graphite} />
      <mesh position={[0, 0.805, 0]} rotation-x={-Math.PI / 2} material={M.glossBlack}>
        <planeGeometry args={[7.1, 15.3]} />
      </mesh>
      <mesh position={[0, 0.81, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[6.7, 14.5]} />
        <meshBasicMaterial map={tex} toneMapped={false} color={new THREE.Color(screenGlow, screenGlow, screenGlow)} />
      </mesh>
      <mesh position={[0, 0.812, -6.85]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.16, 24]} />
        <meshBasicMaterial color="#05070a" />
      </mesh>
    </group>
  );
};

/** Wall light switch (8.6 cm plate). `on` 0..1 animates the rocker. Origin = plate centre, facing +z. */
export const WallSwitch: React.FC<{ position?: V3; rotation?: V3; on: number; scale?: number }> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  on,
  scale = 1,
}) => (
  <group position={position} rotation={rotation} scale={scale}>
    <RoundedBox args={[8.6, 8.6, 0.6]} radius={0.35} smoothness={5}>
      <meshPhysicalMaterial color="#e9e6df" roughness={0.35} clearcoat={0.5} />
    </RoundedBox>
    <mesh position={[0, 0, 0.31]}>
      <boxGeometry args={[3.2, 5.0, 0.05]} />
      <meshStandardMaterial color="#cfcbc2" roughness={0.6} />
    </mesh>
    <group position={[0, 0, 0.45]} rotation-x={THREE.MathUtils.lerp(0.22, -0.22, on)}>
      <RoundedBox args={[2.9, 4.6, 0.5]} radius={0.2} smoothness={4}>
        <meshPhysicalMaterial color="#f4f1ea" roughness={0.3} clearcoat={0.6} />
      </RoundedBox>
    </group>
    {/* tiny indicator */}
    <mesh position={[0, -3.6, 0.32]}>
      <circleGeometry args={[0.18, 20]} />
      <meshBasicMaterial color={glow(on > 0.5 ? "#ffcf6b" : "#3a3a3a", on > 0.5 ? 2.5 : 0.6)} toneMapped={false} />
    </mesh>
  </group>
);

/** Simple modern house shell with warm windows (width 30 cm-scale model; use as a tabletop model). */
export const House: React.FC<{ position?: V3; rotationY?: number; scale?: number; lit?: number; color?: string }> = ({
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  lit = 1,
  color = "#2a2f38",
}) => (
  <group position={position} rotation-y={rotationY} scale={scale}>
    <mesh position={[0, 6, 0]}>
      <boxGeometry args={[24, 12, 16]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
    {/* gable roof: a triangular prism */}
    <mesh position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[1.18, 1, 0.62]}>
      <cylinderGeometry args={[11.8, 11.8, 17.2, 3, 1, false, Math.PI]} />
      <meshStandardMaterial color="#1a1d23" roughness={0.6} flatShading />
    </mesh>
    {[-6.5, 0, 6.5].map((x) => (
      <mesh key={x} position={[x, 6.5, 8.02]}>
        <planeGeometry args={[3.6, 4.2]} />
        <meshBasicMaterial color={glow("#ffc978", 0.35 + 1.4 * lit)} toneMapped={false} />
      </mesh>
    ))}
  </group>
);

/** Window-grid emissive texture (shared): rows of small windows, some lit. */
const windowTex = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = "#000";
    g.fillRect(0, 0, 128, 256);
    let s = 9;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let y = 6; y < 256; y += 12)
      for (let x = 6; x < 128; x += 10) {
        const v = r();
        if (v < 0.42) continue;
        g.fillStyle = v > 0.9 ? "#bcd8ff" : v > 0.6 ? "#ffcf8a" : "#8a6a40";
        g.fillRect(x, y, 6, 7);
      }
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
})();

/** Procedural night city: a grid of blocks with lit windows. Deterministic. Origin = grid centre. Real scale (1 = 1 cm → use group scale). */
export const City: React.FC<{ position?: V3; size?: number; blocks?: number; seed?: number; height?: number; glowK?: number }> = ({
  position = [0, 0, 0],
  size = 400,
  blocks = 14,
  seed = 4,
  height = 60,
  glowK = 1,
}) => {
  const data = useMemo(() => {
    let s = seed;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const out: { x: number; z: number; w: number; d: number; h: number; tone: number }[] = [];
    const cell = size / blocks;
    for (let i = 0; i < blocks; i++)
      for (let j = 0; j < blocks; j++) {
        if (r() < 0.12) continue;
        const h = 8 + Math.pow(r(), 2.2) * height;
        out.push({
          x: (i - blocks / 2 + 0.5) * cell,
          z: (j - blocks / 2 + 0.5) * cell,
          w: cell * (0.5 + r() * 0.3),
          d: cell * (0.5 + r() * 0.3),
          h,
          tone: r(),
        });
      }
    return out;
  }, [size, blocks, seed, height]);
  // materials are created once and freed on unmount; glowK (often animated) is applied in place
  const matSet = useDisposable(() => {
    const list = [0, 1].map(
      (k) =>
        new THREE.MeshStandardMaterial({
          color: k ? "#141922" : "#1a2029",
          roughness: 0.8,
          emissive: new THREE.Color("#ffffff"),
          emissiveMap: windowTex(),
        }),
    );
    return { list, dispose: () => list.forEach((m) => m.dispose()) };
  }, []);
  for (const m of matSet.list) m.emissiveIntensity = 1.1 * glowK;
  const mats = matSet.list;
  return (
    <group position={position}>
      {data.map((b, k) => (
        <mesh key={k} position={[b.x, b.h / 2, b.z]} material={mats[b.tone > 0.5 ? 1 : 0]}>
          <boxGeometry args={[b.w, b.h, b.d]} />
        </mesh>
      ))}
    </group>
  );
};

/** One great-circle-ish route arc over a globe (geometry disposed as progress changes). */
const GlobeArc: React.FC<{ a: THREE.Vector3; b: THREE.Vector3; radius: number; progress: number }> = ({ a, b, radius, progress }) => {
  const geo = useDisposable(() => {
    const mid = a
      .clone()
      .add(b)
      .normalize()
      .multiplyScalar(radius * (1.25 + a.distanceTo(b) / radius / 6));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const pts = curve.getPoints(64).slice(0, Math.max(2, Math.round(64 * progress)));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, radius * 0.006, 6, false);
  }, [a.x, a.y, a.z, b.x, b.y, b.z, radius, Math.round(progress * 64)]);
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial color={glow("#3ccaff", 2.2)} toneMapped={false} />
    </mesh>
  );
};

/** Night globe with glowing continents-ish dots and optional route arcs. Origin = centre. */
export const Globe: React.FC<{ position?: V3; radius?: number; rotationY?: number; arcs?: [number, number, number, number][]; arcProgress?: number }> = ({
  position = [0, 0, 0],
  radius = 30,
  rotationY = 0,
  arcs = [],
  arcProgress = 1,
}) => {
  const dots = useDisposable(() => {
    const pts: number[] = [];
    const n = 9000;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const rr = Math.sqrt(1 - y * y);
      const th = i * 2.399963;
      const x = Math.cos(th) * rr;
      const z = Math.sin(th) * rr;
      // crude "landmass" mask from layered sines (deterministic, looks continental)
      const lat = Math.asin(y);
      const lon = Math.atan2(z, x);
      const land = Math.sin(lon * 2 + 0.6) * Math.cos(lat * 3) + 0.6 * Math.sin(lon * 5 + lat * 4) + 0.35 * Math.cos(lon * 9 - lat * 2);
      if (land > 0.35 && Math.abs(lat) < 1.25) pts.push(x * radius * 1.002, y * radius * 1.002, z * radius * 1.002);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [radius]);
  const ll = (lat: number, lon: number, r = radius) => {
    const la = THREE.MathUtils.degToRad(lat);
    const lo = THREE.MathUtils.degToRad(lon);
    return new THREE.Vector3(Math.cos(la) * Math.cos(lo) * r, Math.sin(la) * r, Math.cos(la) * Math.sin(lo) * r);
  };
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh>
        <sphereGeometry args={[radius, 96, 64]} />
        <meshPhysicalMaterial color="#0a1422" roughness={0.6} metalness={0.1} clearcoat={0.4} />
      </mesh>
      <points geometry={dots}>
        <pointsMaterial size={radius * 0.026} color={glow("#5fb4ff", 2.2)} toneMapped={false} sizeAttenuation />
      </points>
      {arcs.map(([la1, lo1, la2, lo2], k) => (
        <GlobeArc key={k} a={ll(la1, lo1)} b={ll(la2, lo2)} radius={radius} progress={arcProgress} />
      ))}
    </group>
  );
};
