import { RoundedBox } from "@react-three/drei";
import { M, pvc } from "@kit/three/materials";
import { useDisposable } from "@kit/three/useDisposable";
import React, { useMemo } from "react";
import * as THREE from "three";
import { CABLE } from "./theme";

/** Visible length of a plug outside the socket (boot + exposed body). */
export const PLUG_OUT = 1.9;

/** RJ45 plug. Placed at `position` (the cable end); local +z points INTO the socket. */
export const RJ45Plug: React.FC<{ position: THREE.Vector3; into: THREE.Vector3; color?: string }> = ({ position, into, color = CABLE.cat6Blue }) => {
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), into.clone().normalize()), [into]);
  return (
    <group position={position} quaternion={quat}>
      <RoundedBox args={[1.12, 0.92, 1.2]} radius={0.22} smoothness={3} position={[0, 0, 0.5]} material={pvc(color)} />
      <mesh position={[0, 0, 1.95]} material={M.clearPlastic}>
        <boxGeometry args={[1.18, 0.86, 1.8]} />
      </mesh>
      {Array.from({ length: 8 }).map((_, i) => (
        <mesh key={i} position={[-0.42 + i * 0.12, 0.36, 2.55]} material={M.gold}>
          <boxGeometry args={[0.06, 0.12, 0.6]} />
        </mesh>
      ))}
      <mesh position={[0, -0.5, 1.7]} rotation-x={0.25} material={M.clearPlastic}>
        <boxGeometry args={[0.5, 0.08, 1.3]} />
      </mesh>
    </group>
  );
};

export type PortEnd = { point: THREE.Vector3; into: THREE.Vector3 };

/**
 * Builds a natural cable curve between two ports: leaves each port straight,
 * then drops to the desk (y = radius) and follows the `via` points.
 */
export const cableBetween = (from: PortEnd, to: PortEnd, via: THREE.Vector3[] = [], radius = 0.32) => {
  const startEnd = from.point.clone().addScaledVector(from.into, -PLUG_OUT);
  const endEnd = to.point.clone().addScaledVector(to.into, -PLUG_OUT);
  const out1 = startEnd.clone().addScaledVector(from.into, -1.5);
  const out2 = endEnd.clone().addScaledVector(to.into, -1.6);
  const drop = (v: THREE.Vector3, d: THREE.Vector3, k: number) => {
    const p = v.clone().addScaledVector(d, -k);
    p.y = Math.max(radius, p.y * 0.35);
    return p;
  };
  const pts = [
    startEnd,
    out1,
    drop(out1, from.into, 2.2),
    ...via.map((v) => new THREE.Vector3(v.x, Math.max(radius, v.y), v.z)),
    drop(out2, to.into, 2.4),
    out2,
    endEnd,
  ];
  return new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5);
};

export type EthernetCableProps = {
  curve: THREE.Curve<THREE.Vector3>;
  color?: string;
  radius?: number;
  plugs?: { start?: PortEnd | false; end?: PortEnd | false };
};

/**
 * Patch cable along a curve, with RJ45 plugs at the ends. Pass `plugs.start/end` = the
 * port the end goes into (from laptopPortWorld / routerPortWorld) — or build the curve
 * with `cableBetween()` and pass the same ports.
 */
export const EthernetCable: React.FC<EthernetCableProps> = ({ curve, color = CABLE.cat6Blue, radius = 0.32, plugs = {} }) => {
  const geo = useDisposable(() => new THREE.TubeGeometry(curve, 400, radius, 18, false), [curve, radius]);
  return (
    <>
      <mesh geometry={geo} material={pvc(color)} />
      {plugs.start && <RJ45Plug position={curve.getPointAt(0)} into={plugs.start.into} color={color} />}
      {plugs.end && <RJ45Plug position={curve.getPointAt(1)} into={plugs.end.into} color={color} />}
    </>
  );
};
