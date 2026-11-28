import { RoundedBox } from "@react-three/drei";
import { M } from "@kit/three/materials";
import { useDisposable } from "@kit/three/useDisposable";
import React from "react";
import * as THREE from "three";

import type { V3 } from "@kit/three/shot";
export type { V3 };

export type LaptopProps = {
  position?: V3;
  rotationY?: number;
  /** lid opening angle in degrees from closed (default 109) */
  lidDeg?: number;
  /** terminal lines drawn on the screen; first char '$' = prompt line (cyan) */
  screenLines?: string[];
  showCursor?: boolean;
  /** which side the Ethernet port is on (default right) */
  portSide?: "left" | "right";
  scale?: number;
};

/**
 * 32×22 cm aluminium laptop (1 unit = 1 cm). Origin = centre of the base, on the desk.
 * Ethernet port on the right side: see `laptopPortWorld`.
 */
// useDisposable: the screen text changes during typing animations — each new texture must free the old one
const useScreen = (lines: string[], cursor: boolean) =>
  useDisposable(() => {
    const c = document.createElement("canvas");
    c.width = 1160;
    c.height = 760;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, "#0b1220");
    grad.addColorStop(1, "#060a12");
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#151d2c";
    g.fillRect(70, 70, c.width - 140, c.height - 140);
    g.fillStyle = "#1d2738";
    g.fillRect(70, 70, c.width - 140, 44);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(100 + i * 30, 92, 9, 0, Math.PI * 2);
      g.fill();
    });
    g.font = "30px Consolas, monospace";
    let y = 175;
    for (const line of lines) {
      g.fillStyle = line.startsWith("$") ? "#7fe3ff" : "#9aa7bd";
      g.fillText(line, 100, y);
      y += 47;
    }
    if (cursor) {
      g.fillStyle = "#7fe3ff";
      g.fillRect(100, y - 29, 16, 30);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [lines.join("\n"), cursor]);

const KEYS: [number, number][] = [];
for (let r = 0; r < 5; r++) for (let k = 0; k < 14; k++) KEYS.push([-12.35 + k * 1.9, -6.4 + r * 1.9]);

export const Laptop: React.FC<LaptopProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  lidDeg = 109,
  screenLines = ["$ ping 192.168.1.1", "PING 192.168.1.1: 56 data bytes"],
  showCursor = true,
  scale = 1,
  portSide = "right",
}) => {
  const screen = useScreen(screenLines, showCursor);
  return (
    <group position={position} rotation-y={rotationY} scale={scale}>
      <RoundedBox args={[32, 1.6, 22]} radius={0.55} smoothness={5} position={[0, 0.8, 0]} material={M.aluminium} />
      <mesh position={[0, 1.605, -2.6]} rotation-x={-Math.PI / 2} material={M.aluminiumDark}>
        <planeGeometry args={[27.6, 10.2]} />
      </mesh>
      {KEYS.map(([x, z], i) => (
        <RoundedBox key={i} args={[1.62, 0.22, 1.62]} radius={0.08} smoothness={2} position={[x, 1.68, z]} material={M.keycap} />
      ))}
      <mesh position={[0, 1.606, 6.6]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[11, 6.6]} />
        <meshPhysicalMaterial color="#6d727a" metalness={0.8} roughness={0.25} clearcoat={0.6} />
      </mesh>
      {/* Ethernet port, right side */}
      <mesh position={[portSide === "left" ? -16.02 : 16.02, 0.8, 4]} material={M.matteBlack}>
        <boxGeometry args={[0.1, 1.0, 1.5]} />
      </mesh>
      {/* lid, hinged at the back edge */}
      <group position={[0, 1.6, -11]} rotation-x={-THREE.MathUtils.degToRad(lidDeg)}>
        <RoundedBox args={[32, 0.7, 22]} radius={0.3} smoothness={4} position={[0, 0.35, 11]} material={M.aluminium} />
        <mesh position={[0, -0.005, 11]} rotation-x={Math.PI / 2} material={M.glossBlack}>
          <planeGeometry args={[31, 21]} />
        </mesh>
        <mesh position={[0, -0.02, 11.2]} rotation-x={Math.PI / 2}>
          <planeGeometry args={[29, 19]} />
          <meshBasicMaterial map={screen} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
};

/** World position of the laptop's Ethernet port face + the direction pointing INTO the port. */
export const laptopPortWorld = (position: V3 = [0, 0, 0], rotationY = 0, portSide: "left" | "right" = "right") => {
  const sx = portSide === "left" ? -1 : 1;
  const local = new THREE.Vector3(16.07 * sx, 0.8, 4).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  const into = new THREE.Vector3(-sx, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  return { point: local.add(new THREE.Vector3(...position)), into };
};
