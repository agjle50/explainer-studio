// Library checks under Remotion (2026-12-03), through the kit: @react-three/postprocessing (kit Effects), N8AO in the
// studio look (Stage3D ao), Spark splats made in code (kit Splats). es audit's smoke renders these; every render of a
// frame must be identical.
import { useThree } from "@react-three/fiber";
import { Bloom, N8AO, Vignette } from "@react-three/postprocessing";
import { ThreeCanvas } from "@remotion/three";
import React, { useMemo } from "react";
import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Effects } from "@kit/three/Effects";
import { Splats } from "@kit/three/Splats";
import { cloudSplats, galaxySplats } from "@kit/three/splatShapes";
import { ShaderPlane } from "@kit/three/ShaderPlane";
import { M, Stage3D, createShot } from "@kit";
import nebula from "./shaders/nebula.frag";

export type LibTestProps = { which: "rpp" | "spark" | "manim" | "lygia" | "ao" | "ao-off" };

const aoShot = createShot([{ frame: 0, position: [-30, 34, 70], target: [0, 6, 0] }], { aspect: 1920 / 1080 });
// the studio look with ambient occlusion on (or off, to compare): boxes on the floor and against each other
const AoScene: React.FC<{ on: boolean }> = ({ on }) => (
  <Stage3D shot={aoShot} ao={on ? { radius: 10, intensity: 3 } : false}>
    {[...Array(5)].map((_, i) => (
      <mesh key={i} position={[(i - 2) * 9, 6 + (i % 2) * 3, (i % 3) * 4 - 4]} material={M.aluminium}>
        <boxGeometry args={[8, 12 + (i % 2) * 6, 8]} />
      </mesh>
    ))}
  </Stage3D>
);

const Cam: React.FC = () => {
  const frame = useCurrentFrame();
  const camera = useThree((s) => s.camera);
  const a = frame * 0.02;
  camera.position.set(Math.sin(a) * 8, 3, Math.cos(a) * 8);
  camera.lookAt(0, 0.5, 0);
  camera.updateMatrixWorld();
  return null;
};

const RppScene: React.FC = () => (
  <>
    <color attach="background" args={["#0b1020"]} />
    <ambientLight intensity={0.4} />
    <directionalLight position={[4, 8, 5]} intensity={2.5} />
    <mesh position={[0, 0.8, 0]}>
      <torusKnotGeometry args={[0.8, 0.28, 160, 24]} />
      <meshStandardMaterial color="#58a6ff" roughness={0.35} metalness={0.2} emissive="#ff7a00" emissiveIntensity={0.4} />
    </mesh>
    <mesh position={[0, -0.4, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[20, 20]} />
      <meshStandardMaterial color="#1b2333" />
    </mesh>
    {[...Array(6)].map((_, i) => (
      <mesh key={i} position={[Math.cos(i) * 2.6, 0.1, Math.sin(i) * 2.6]}>
        <boxGeometry args={[0.6, 1, 0.6]} />
        <meshStandardMaterial color="#c9d1d9" />
      </mesh>
    ))}
    <Effects>
      <N8AO aoRadius={1.2} intensity={3} />
      <Bloom intensity={0.8} luminanceThreshold={0.6} mipmapBlur />
      <Vignette darkness={0.6} />
    </Effects>
  </>
);

const SparkScene: React.FC = () => {
  const galaxy = useMemo(() => galaxySplats({ count: 40000 }), []);
  const haze = useMemo(() => cloudSplats({ count: 3000, extent: [5, 1.2, 5], rgb: [0.35, 0.3, 0.6], opacity: 0.06 }), []);
  return (
    <>
      <color attach="background" args={["#05060c"]} />
      <Splats splats={haze} />
      <Splats splats={galaxy} position={[0, 0.8, 0]} />
    </>
  );
};

export const LibTest: React.FC<LibTestProps> = ({ which }) => {
  const { width, height } = useVideoConfig();
  if (which === "ao" || which === "ao-off") return <AoScene on={which === "ao"} />;
  if (which === "lygia") return <ShaderPlane frag={nebula} />; // lygia fbm + palette through kit/glsl-loader.cjs
  if (which === "manim")
    // a transparent Manim clip (es manim --alpha) laid over a Remotion background
    return (
      <AbsoluteFill style={{ background: "radial-gradient(circle at 30% 30%, #20314f, #070a12)" }}>
        <OffthreadVideo src={staticFile("libtest/manim-pythag.mov")} transparent muted />
      </AbsoluteFill>
    );
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 40, position: [0, 3, 8], near: 0.1, far: 100 }} gl={{ antialias: false }} dpr={1}>
        <Cam />
        {which === "rpp" ? <RppScene /> : <SparkScene />}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
