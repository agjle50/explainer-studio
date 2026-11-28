import { RoundedBox } from "@react-three/drei";
import { M, glow, pvc } from "@kit/three/materials";
import type { V3 } from "@kit/three/shot";
import { useDisposable } from "@kit/three/useDisposable";
import React from "react";
import * as THREE from "three";
import { LINK_LED, SIGNAL } from "./theme";

// Units: 1 = 1 cm. Origin = bottom centre unless noted.

/** 1U 24-port managed switch (44 × 4.4 × 25 cm). `activity` 0..1 per port (length 24) or a single number. */
export const NetSwitch: React.FC<{ position?: V3; rotationY?: number; scale?: number; activity?: number[] | number; ports?: number }> = ({
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  activity = 0,
  ports = 24,
}) => {
  const act = (i: number) => (Array.isArray(activity) ? (activity[i] ?? 0) : activity);
  const cols = ports / 2;
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      <RoundedBox args={[44, 4.4, 25]} radius={0.3} smoothness={3} position={[0, 2.2, 0]} material={M.graphite} />
      <mesh position={[0, 2.2, 12.52]} material={M.glossBlack}>
        <boxGeometry args={[43, 3.8, 0.06]} />
      </mesh>
      {Array.from({ length: ports }).map((_, i) => {
        const c = i % cols;
        const row = Math.floor(i / cols);
        const x = -15 + c * 2.15 + Math.floor(c / 6) * 0.8;
        const y = row === 0 ? 3.05 : 1.45;
        return (
          <group key={i} position={[x, y, 12.56]}>
            <mesh material={M.matteBlack}>
              <boxGeometry args={[1.6, 1.25, 0.08]} />
            </mesh>
            <mesh position={[0.55, row === 0 ? 0.72 : -0.72, 0.02]}>
              <boxGeometry args={[0.32, 0.12, 0.04]} />
              <meshBasicMaterial color={glow(LINK_LED, 0.5 + act(i) * 5)} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
      {/* SFP cages on the right */}
      {[0, 1, 2, 3].map((k) => (
        <mesh key={k} position={[14.5 + (k % 2) * 2.4, k < 2 ? 3.0 : 1.5, 12.56]} material={M.aluminiumDark}>
          <boxGeometry args={[1.9, 1.0, 0.08]} />
        </mesh>
      ))}
      {/* status LEDs */}
      {[0, 1, 2].map((k) => (
        <mesh key={k} position={[-19.5, 1.4 + k * 0.9, 12.56]}>
          <circleGeometry args={[0.16, 16]} />
          <meshBasicMaterial color={glow(k === 0 ? LINK_LED : "#bfe6ff", 1.8)} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
};

/** 42U-ish server rack (60 × 200 × 100 cm) filled with servers; `units` servers with blinking LEDs. `blink` = frame for deterministic LED flicker. */
export const ServerRack: React.FC<{ position?: V3; rotationY?: number; scale?: number; units?: number; blink?: number; glass?: boolean }> = ({
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  units = 16,
  blink = 0,
  glass = true,
}) => (
  <group position={position} rotation-y={rotationY} scale={scale}>
    <mesh position={[0, 100, 0]} material={M.graphite}>
      <boxGeometry args={[60, 200, 100]} />
    </mesh>
    <mesh position={[0, 100, 50.2]} material={M.matteBlack}>
      <planeGeometry args={[54, 192]} />
    </mesh>
    {Array.from({ length: units }).map((_, k) => {
      const y = 14 + k * 11;
      return (
        <group key={k} position={[0, y, 50.4]}>
          <mesh material={k % 4 === 0 ? M.aluminiumDark : M.graphite}>
            <boxGeometry args={[52, 8.6, 0.4]} />
          </mesh>
          {Array.from({ length: 6 }).map((_, j) => {
            const on = Math.sin(blink * 0.9 + k * 7.1 + j * 3.3) > 0.2;
            return (
              <mesh key={j} position={[16 + j * 1.6, 2.4, 0.25]}>
                <circleGeometry args={[0.32, 12]} />
                <meshBasicMaterial color={glow(j === 0 ? "#bfe6ff" : LINK_LED, on ? 2.4 : 0.4)} toneMapped={false} />
              </mesh>
            );
          })}
          {/* drive bays */}
          {Array.from({ length: 8 }).map((_, j) => (
            <mesh key={`d${j}`} position={[-22 + j * 4.2, -0.6, 0.22]} material={M.matteBlack}>
              <boxGeometry args={[3.8, 5.6, 0.05]} />
            </mesh>
          ))}
        </group>
      );
    })}
    {glass && (
      <mesh position={[0, 100, 51.5]}>
        <planeGeometry args={[58, 198]} />
        <meshPhysicalMaterial color="#9fb8d0" transparent opacity={0.08} roughness={0.05} clearcoat={1} depthWrite={false} />
      </mesh>
    )}
  </group>
);

/** Silicon die with a grid of "transistors"; `pattern` = 0/1 string lights cells (e.g. the bits of "Hi"). Origin = centre, facing +y. */
export const Chip: React.FC<{ position?: V3; rotation?: V3; scale?: number; pattern?: string; cols?: number; intensity?: number }> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  pattern = "",
  cols = 8,
  intensity = 1,
}) => {
  const rows = Math.max(1, Math.ceil(pattern.length / cols));
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* package + gold pins */}
      <RoundedBox args={[30, 2, 30]} radius={0.6} smoothness={3} material={M.graphite} />
      {Array.from({ length: 4 * 14 }).map((_, i) => {
        const side = Math.floor(i / 14);
        const k = (i % 14) - 6.5;
        const pos: V3 = side === 0 ? [k * 2, 0, 15.6] : side === 1 ? [k * 2, 0, -15.6] : side === 2 ? [15.6, 0, k * 2] : [-15.6, 0, k * 2];
        return (
          <mesh key={i} position={pos} material={M.gold}>
            <boxGeometry args={side < 2 ? [0.8, 0.5, 1.6] : [1.6, 0.5, 0.8]} />
          </mesh>
        );
      })}
      {/* die */}
      <mesh position={[0, 1.05, 0]}>
        <boxGeometry args={[18, 0.2, 18]} />
        <meshPhysicalMaterial color="#2a3550" metalness={0.8} roughness={0.25} clearcoat={1} iridescence={0.6} />
      </mesh>
      {pattern.split("").map((b, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const x = (c - (cols - 1) / 2) * 1.9;
        const z = (r - (rows - 1) / 2) * 2.6;
        return (
          <mesh key={i} position={[x, 1.2, z]}>
            <boxGeometry args={[1.3, 0.2, 1.8]} />
            <meshBasicMaterial color={b === "1" ? glow(SIGNAL, 2.8 * intensity) : new THREE.Color("#11192a")} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
};

/** Expanding radio rings from a point (Wi-Fi / radio). t = time in seconds; rings spawn every `period`. */
export const RadioRings: React.FC<{
  position?: V3;
  rotation?: V3;
  t: number;
  period?: number;
  speed?: number;
  maxR?: number;
  color?: string;
  count?: number;
}> = ({ position = [0, 0, 0], rotation = [-Math.PI / 2, 0, 0], t, period = 0.6, speed = 18, maxR = 40, color = SIGNAL, count = 6 }) => (
  <group position={position} rotation={rotation}>
    {Array.from({ length: count }).map((_, k) => {
      const age = (((t - k * period) % (count * period)) + count * period) % (count * period);
      const r = age * speed;
      if (r <= 0.3 || r > maxR) return null;
      const fadeOut = 1 - r / maxR;
      return (
        <mesh key={k}>
          <ringGeometry args={[r, r + 0.35, 96]} />
          <meshBasicMaterial color={glow(color, 1.6 * fadeOut)} transparent opacity={fadeOut} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      );
    })}
  </group>
);

/** Optical fibre: glass core + cladding along x from 0..length; light pulses for a bit string travel along it. Origin = left end. */
export const FiberStrand: React.FC<{ position?: V3; length?: number; bits?: string; t: number; speed?: number; color?: string }> = ({
  position = [0, 0, 0],
  length = 120,
  bits = "01001000",
  t,
  speed = 24,
  color = "#7fe8ff",
}) => {
  const spacing = 6;
  return (
    <group position={position}>
      <mesh rotation-z={Math.PI / 2} position={[length / 2, 0, 0]}>
        <cylinderGeometry args={[0.9, 0.9, length, 32, 1, true]} />
        <meshPhysicalMaterial color="#cfe8ff" transparent opacity={0.18} roughness={0.05} clearcoat={1} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation-z={Math.PI / 2} position={[length / 2, 0, 0]}>
        <cylinderGeometry args={[0.35, 0.35, length, 24]} />
        <meshPhysicalMaterial color="#e8f6ff" transparent opacity={0.35} roughness={0.02} />
      </mesh>
      {bits.split("").map((b, i) => {
        const x = (t * speed - i * spacing) % (length + bits.length * spacing);
        if (b !== "1" || x < 0 || x > length) return null;
        return (
          <mesh key={i} position={[x, 0, 0]} rotation-z={Math.PI / 2}>
            <capsuleGeometry args={[0.36, 2.6, 6, 16]} />
            <meshBasicMaterial color={glow(color, 4)} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
};

/** Ethernet cable cutaway: jacket peeled back (`peel` 0..1) to reveal 4 twisted pairs. Along +x, origin = left end. */
export const CopperPairs: React.FC<{ position?: V3; length?: number; peel?: number; twist?: number }> = ({
  position = [0, 0, 0],
  length = 60,
  peel = 1,
  twist = 0.55,
}) => {
  const pairs = [
    ["#e98a2c", "#f3efe6"],
    ["#3a8f4a", "#f3efe6"],
    ["#2f62c7", "#f3efe6"],
    ["#7a4a2a", "#f3efe6"],
  ];
  const geoSet = useDisposable(() => {
    const list = pairs.map((_, p) => {
      const off = [
        [0.55, 0.55],
        [-0.55, 0.55],
        [0.55, -0.55],
        [-0.55, -0.55],
      ][p];
      return [0, 1].map((w) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 200; i++) {
          const x = (i / 200) * length;
          const a = x * twist * (1 + p * 0.12) + w * Math.PI;
          pts.push(new THREE.Vector3(x, off[0] + Math.cos(a) * 0.32, off[1] + Math.sin(a) * 0.32));
        }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 400, 0.22, 10, false);
      });
    });
    return { list, dispose: () => list.flat().forEach((g) => g.dispose()) };
  }, [length, twist]);
  const geos = geoSet.list;
  const jacketLen = length * (1 - 0.7 * peel);
  return (
    <group position={position}>
      {geos.map((pair, p) =>
        pair.map((g, w) => (
          <mesh key={`${p}${w}`} geometry={g}>
            <meshPhysicalMaterial color={pairs[p][w]} roughness={0.4} clearcoat={0.4} />
          </mesh>
        )),
      )}
      <mesh rotation-z={Math.PI / 2} position={[jacketLen / 2, 0, 0]} material={pvc("#2a5fb8")}>
        <cylinderGeometry args={[1.75, 1.75, jacketLen, 40]} />
      </mesh>
    </group>
  );
};

/** Thick coax "bus" along a path with vampire-tap drops to nodes and terminators at both ends. */
export const CoaxBus: React.FC<{ from: V3; to: V3; taps?: number[]; broken?: number; glowAt?: number }> = ({ from, to, taps = [], broken, glowAt }) => {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  return (
    <group>
      <mesh position={mid} quaternion={quat} material={pvc("#d8b23a")}>
        <cylinderGeometry args={[0.9, 0.9, len, 24]} />
      </mesh>
      {[a, b].map((p, k) => (
        <mesh key={k} position={p} quaternion={quat} material={M.aluminium}>
          <cylinderGeometry args={[1.3, 1.3, 2.4, 20]} />
        </mesh>
      ))}
      {taps.map((u, k) => (
        <mesh key={k} position={a.clone().lerp(b, u)} material={M.aluminiumDark}>
          <boxGeometry args={[2.2, 2.2, 2.2]} />
        </mesh>
      ))}
      {broken !== undefined && (
        <mesh position={a.clone().lerp(b, broken)}>
          <sphereGeometry args={[1.6, 16, 16]} />
          <meshBasicMaterial color={glow("#ff5a5f", 2.5)} toneMapped={false} />
        </mesh>
      )}
      {glowAt !== undefined && glowAt >= 0 && glowAt <= 1 && (
        <mesh position={a.clone().lerp(b, glowAt)} quaternion={quat}>
          <capsuleGeometry args={[1.1, 4, 6, 16]} />
          <meshBasicMaterial color={glow(SIGNAL, 3)} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
};

/** Antique telegraph key on a wooden base. `press` 0..1. Origin = base centre bottom. */
export const TelegraphKey: React.FC<{ position?: V3; rotationY?: number; scale?: number; press?: number }> = ({
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  press = 0,
}) => (
  <group position={position} rotation-y={rotationY} scale={scale}>
    <RoundedBox args={[16, 1.8, 8]} radius={0.4} smoothness={3} position={[0, 0.9, 0]}>
      <meshPhysicalMaterial color="#5a3418" roughness={0.45} clearcoat={0.6} />
    </RoundedBox>
    <mesh position={[-4, 2.4, 0]} material={M.copper}>
      <cylinderGeometry args={[0.9, 1.1, 1.4, 20]} />
    </mesh>
    <group position={[-4, 3.4, 0]} rotation-z={-0.04 - press * 0.06}>
      <mesh position={[5.5, 0, 0]} material={M.copper}>
        <boxGeometry args={[12, 0.5, 1.2]} />
      </mesh>
      <mesh position={[11.2, 0.9, 0]}>
        <cylinderGeometry args={[1.6, 1.6, 0.9, 32]} />
        <meshPhysicalMaterial color="#111" roughness={0.3} clearcoat={0.8} />
      </mesh>
    </group>
    {[-6.5, 2].map((x) => (
      <mesh key={x} position={[x, 2.0, 2.6]} material={M.copper}>
        <cylinderGeometry args={[0.45, 0.45, 0.8, 16]} />
      </mesh>
    ))}
  </group>
);
