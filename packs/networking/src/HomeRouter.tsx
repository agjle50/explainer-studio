import { RoundedBox } from "@react-three/drei";
import { M, glow } from "@kit/three/materials";
import React from "react";
import * as THREE from "three";
import { LINK_LED } from "./theme";

import type { V3 } from "@kit/three/shot";

/** Port x-offsets on the front panel: LAN1..LAN4, then WAN (yellow surround). */
export const ROUTER_PORT_XS = [-11.5, -8.6, -5.7, -2.8, 1.6];
const WAN_SURROUND = new THREE.MeshStandardMaterial({ color: "#3a3416", roughness: 0.6 });

export type HomeRouterProps = {
  position?: V3;
  rotationY?: number;
  /** 0..1 brightness per port activity LED (index = ROUTER_PORT_XS index) */
  portActivity?: number[];
  /** which ports show a steady link light (default: none lit beyond a dim idle) */
  linked?: boolean[];
  /** 0..1 extra flash on the middle status LED (internet activity) */
  statusActivity?: number;
  antennas?: boolean;
  scale?: number;
};

/**
 * Consumer Wi-Fi router, 28×4.5×17 cm, graphite with glossy front bezel, 4 LAN + 1 WAN,
 * 3 status LEDs, top vents, two antennas. Origin = centre of the base, on the desk.
 * Use `routerPortWorld(i)` to plug cables in.
 */
export const HomeRouter: React.FC<HomeRouterProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  portActivity = [],
  linked = [],
  statusActivity = 0,
  antennas = true,
  scale = 1,
}) => (
  <group position={position} rotation-y={rotationY} scale={scale}>
    <RoundedBox args={[28, 4.5, 17]} radius={0.9} smoothness={6} position={[0, 2.25, 0]} material={M.graphite} />
    {Array.from({ length: 16 }).map((_, i) => (
      <mesh key={i} position={[-9 + i * 1.2, 4.505, -1.5]} rotation-x={-Math.PI / 2} material={M.matteBlack}>
        <planeGeometry args={[0.42, 9]} />
      </mesh>
    ))}
    <mesh position={[0, 2.15, 8.46]} material={M.glossBlack}>
      <boxGeometry args={[26.4, 3.5, 0.12]} />
    </mesh>
    {ROUTER_PORT_XS.map((x, i) => {
      const act = portActivity[i] ?? 0;
      const idle = linked[i] ? 0.8 : i === 4 ? 0.25 : 0.12;
      return (
        <group key={i} position={[x, 1.75, 8.5]}>
          <mesh material={i === 4 ? WAN_SURROUND : M.graphite}>
            <boxGeometry args={[2.1, 1.65, 0.12]} />
          </mesh>
          <mesh position={[0, 0, 0.02]} material={M.matteBlack}>
            <boxGeometry args={[1.62, 1.2, 0.12]} />
          </mesh>
          <mesh position={[0.62, 1.15, 0.06]}>
            <boxGeometry args={[0.42, 0.16, 0.06]} />
            <meshBasicMaterial color={glow(LINK_LED, Math.max(idle, act * 5.5))} toneMapped={false} />
          </mesh>
        </group>
      );
    })}
    {[7.2, 8.6, 10].map((x, i) => (
      <mesh key={i} position={[x, 2.2, 8.54]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.16, 0.16, 0.05, 20]} />
        <meshBasicMaterial color={glow("#bfe6ff", i === 1 ? 1.4 + statusActivity * 3 : 1.6)} toneMapped={false} />
      </mesh>
    ))}
    {antennas &&
      [-10, 10].map((x, i) => (
        <group key={i} position={[x, 3.6, -8.2]} rotation={[-0.12, 0, i === 0 ? 0.1 : -0.1]}>
          <mesh rotation-z={Math.PI / 2} material={M.rubberBlack}>
            <cylinderGeometry args={[0.8, 0.8, 1.4, 24]} />
          </mesh>
          <mesh position={[0, 8.6, 0]} material={M.rubberBlack}>
            <capsuleGeometry args={[0.62, 15.5, 8, 24]} />
          </mesh>
        </group>
      ))}
  </group>
);

/** World position of port i's face + direction pointing INTO the port. */
export const routerPortWorld = (i: number, position: V3 = [0, 0, 0], rotationY = 0) => {
  const up = new THREE.Vector3(0, 1, 0);
  const local = new THREE.Vector3(ROUTER_PORT_XS[i], 1.75, 8.56).applyAxisAngle(up, rotationY);
  const into = new THREE.Vector3(0, 0, -1).applyAxisAngle(up, rotationY);
  return { point: local.add(new THREE.Vector3(...position)), into };
};
