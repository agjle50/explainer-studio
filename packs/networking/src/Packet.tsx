import { M, glow } from "@kit/three/materials";
import { useDisposable } from "@kit/three/useDisposable";
import React from "react";
import * as THREE from "three";
import { LAYER, LINK_LED, SIGNAL } from "./theme";

export type PacketProps = {
  position: THREE.Vector3;
  /** travel direction (capsule axis aligns to it) */
  direction?: THREE.Vector3;
  scale?: number;
  /** header rings, front to back. Default = Ethernet, IP, transport. */
  headers?: string[];
  coreColor?: string;
  /** emit a real point light onto nearby surfaces */
  light?: boolean;
};

/**
 * The series' packet: a glass capsule with a glowing payload core and one coloured ring
 * per header (colour = layer, see theme.LAYER). 4.3 units long at scale 1.
 */
export const Packet: React.FC<PacketProps> = ({
  position,
  direction = new THREE.Vector3(1, 0, 0),
  scale = 1,
  headers = [LAYER.ethernet, LAYER.ip, LAYER.transport],
  coreColor = SIGNAL,
  light = true,
}) => {
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  return (
    <group position={position} quaternion={quat} scale={scale}>
      <mesh material={M.glass}>
        <capsuleGeometry args={[0.85, 2.6, 12, 32]} />
      </mesh>
      <mesh>
        <capsuleGeometry args={[0.46, 2.1, 8, 24]} />
        <meshBasicMaterial color={glow(coreColor, 3.2)} toneMapped={false} />
      </mesh>
      {headers.map((c, i) => (
        <mesh key={i} position={[0, 1.0 - i * 0.45, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.88, 0.07, 10, 48]} />
          <meshBasicMaterial color={glow(c, 2.4)} toneMapped={false} />
        </mesh>
      ))}
      {light && <pointLight color="#59d2ff" intensity={260 * scale} distance={30} decay={2} />}
    </group>
  );
};

/** Packet riding `lift` units above a curve at progress u (0..1). */
export const packetOnCurve = (curve: THREE.Curve<THREE.Vector3>, u: number, lift = 1.55) => ({
  position: curve.getPointAt(u).add(new THREE.Vector3(0, lift, 0)),
  direction: curve.getTangentAt(Math.min(0.999, Math.max(0.001, u))),
});

/** Glowing signal running along a cable behind the packet (additive, fades toward the tail). */
export const SignalTrail: React.FC<{ curve: THREE.Curve<THREE.Vector3>; u: number; length?: number; strength?: number; radius?: number; color?: string }> = ({
  curve,
  u,
  length = 0.22,
  strength = 1,
  radius = 0.36,
  color = SIGNAL,
}) => {
  const geo = useDisposable(() => {
    const a = Math.max(0, u - length);
    const b = Math.max(a + 0.001, u);
    const pts = Array.from({ length: 40 }, (_, i) => curve.getPointAt(a + ((b - a) * i) / 39));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, radius, 12, false);
    const base = new THREE.Color(color);
    const rings = 81;
    const perRing = g.attributes.position.count / rings;
    const colors: number[] = [];
    for (let r = 0; r < rings; r++) {
      const k = Math.pow(r / (rings - 1), 2.2) * strength * 2.1;
      for (let j = 0; j < perRing; j++) colors.push(base.r * k, base.g * k, base.b * k);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return g;
  }, [curve, u, length, strength, radius, color]);
  if (strength <= 0.01) return null;
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
};

/** Expanding ring at a port face when something arrives. t = 0..1 through the pulse. */
export const PortPulse: React.FC<{ position: THREE.Vector3; facing?: THREE.Vector3; t: number; color?: string; maxRadius?: number }> = ({
  position,
  facing = new THREE.Vector3(0, 0, 1),
  t,
  color = LINK_LED,
  maxRadius = 3.5,
}) => {
  if (t <= 0 || t >= 1) return null;
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), facing.clone().normalize());
  return (
    <mesh position={position} quaternion={quat}>
      <torusGeometry args={[0.9 + t * (maxRadius - 0.9), 0.04 + (1 - t) * 0.08, 8, 64]} />
      <meshBasicMaterial color={glow(color, 2 * (1 - t))} transparent opacity={0.8 * (1 - t)} toneMapped={false} />
    </mesh>
  );
};
