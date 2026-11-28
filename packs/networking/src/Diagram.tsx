import { RoundedBox } from "@react-three/drei";
import { M, glow } from "@kit/three/materials";
import type { V3 } from "@kit/three/shot";
import React from "react";
import * as THREE from "three";
import { LINK_LED, SIGNAL } from "./theme";

// Diagram-scale pieces for topology / architecture scenes: small realistic nodes + links.

export type NodeKind = "pc" | "server" | "switch" | "router";

/** Small device "puck" for diagrams (~10 cm). `state`: normal | active | down. */
export const NetNode: React.FC<{ position: V3; kind?: NodeKind; state?: "normal" | "active" | "down"; scale?: number }> = ({
  position,
  kind = "pc",
  state = "normal",
  scale = 1,
}) => {
  const led = state === "down" ? "#ff5a5f" : state === "active" ? SIGNAL : LINK_LED;
  const ledK = state === "active" ? 3.2 : state === "down" ? 2.2 : 1.4;
  const body = kind === "server" ? [7, 12, 7] : kind === "switch" ? [12, 2.6, 7] : kind === "router" ? [9, 3, 7] : [8, 5.5, 6];
  return (
    <group position={position} scale={scale}>
      <RoundedBox
        args={body as V3}
        radius={0.5}
        smoothness={3}
        position={[0, body[1] / 2, 0]}
        material={state === "down" ? M.matteBlack : kind === "pc" ? M.aluminium : M.graphite}
      />
      {kind === "pc" && (
        <mesh position={[0, body[1] / 2 + 0.4, body[2] / 2 + 0.03]}>
          <planeGeometry args={[6.4, 3.6]} />
          <meshBasicMaterial color={state === "down" ? "#080a0e" : glow("#1d3b66", 1.2)} toneMapped={false} />
        </mesh>
      )}
      <mesh position={[body[0] / 2 - 1, body[1] - 0.6, body[2] / 2 + 0.04]}>
        <circleGeometry args={[0.38, 16]} />
        <meshBasicMaterial color={glow(led, ledK)} toneMapped={false} />
      </mesh>
    </group>
  );
};

/** A link between two points: a thin cable tube. state: idle | active (glows) | down (red, gap in the middle). */
export const NetLink: React.FC<{ a: V3; b: V3; state?: "idle" | "active" | "down" | "hidden"; radius?: number; lift?: number; opacity?: number }> = ({
  a,
  b,
  state = "idle",
  radius = 0.32,
  lift = 1.2,
  opacity = 1,
}) => {
  if (state === "hidden" || opacity <= 0.01) return null;
  const A = new THREE.Vector3(a[0], a[1] + lift, a[2]);
  const B = new THREE.Vector3(b[0], b[1] + lift, b[2]);
  const color = state === "active" ? glow(SIGNAL, 2.2) : state === "down" ? glow("#ff5a5f", 1.8) : new THREE.Color("#3d4a5c");
  const seg = (p: THREE.Vector3, q: THREE.Vector3, k: string) => {
    const len = p.distanceTo(q);
    const mid = p.clone().add(q).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
    return (
      <mesh key={k} position={mid} quaternion={quat}>
        <cylinderGeometry args={[radius, radius, len, 10]} />
        <meshBasicMaterial color={color} toneMapped={state === "idle"} transparent={opacity < 1} opacity={opacity} />
      </mesh>
    );
  };
  if (state === "down") {
    const m1 = A.clone().lerp(B, 0.42);
    const m2 = A.clone().lerp(B, 0.58);
    return (
      <>
        {seg(A, m1, "1")}
        {seg(m2, B, "2")}
      </>
    );
  }
  return seg(A, B, "0");
};

/** A glowing dot travelling from a to b (u = 0..1) along a NetLink. */
export const LinkPulse: React.FC<{ a: V3; b: V3; u: number; lift?: number; color?: string; size?: number }> = ({
  a,
  b,
  u,
  lift = 1.2,
  color = SIGNAL,
  size = 0.9,
}) => {
  if (u <= 0 || u >= 1) return null;
  const p = new THREE.Vector3(a[0], a[1] + lift, a[2]).lerp(new THREE.Vector3(b[0], b[1] + lift, b[2]), u);
  return (
    <mesh position={p}>
      <sphereGeometry args={[size, 20, 20]} />
      <meshBasicMaterial color={glow(color, 3.5)} toneMapped={false} />
    </mesh>
  );
};
