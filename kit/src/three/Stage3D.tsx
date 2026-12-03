import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { theme } from "../theme";
import { PostFX, type ToneCurve } from "./PostFX";
import { applyShift, type Shot } from "./shot";

/** Drives the R3F camera from a Shot. Must be inside the canvas. */
export const ShotCamera: React.FC<{ shot: Shot }> = ({ shot }) => {
  const frame = useCurrentFrame();
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const s = shot.at(frame);
  camera.fov = s.fov;
  camera.near = shot.near;
  camera.far = shot.far;
  camera.position.copy(s.position);
  camera.lookAt(s.target);
  applyShift(camera, s.shift, shot.aspect);
  camera.updateProjectionMatrix();
  return null;
};

export type StudioLightingProps = {
  background?: string;
  fog?: [number, number] | false;
  floor?: string | false;
  /** multiplier for the environment softboxes (reflections) */
  envIntensity?: number;
  /** multiplier for the key spot + rim */
  keyIntensity?: number;
  shadows?: { scale?: number; opacity?: number; far?: number } | false;
  /** floor plane size (units); raise it for long journeys so nothing floats past its edge */
  floorSize?: number;
  /** floor centre */
  floorCenter?: [number, number];
};

/**
 * The approved studio: dark gradient background, softbox reflections,
 * warm key spot from above-front, cool rim from behind, matte floor, soft contact shadows.
 * Scale assumption: 1 unit ≈ 1 cm, subjects within ~±50 units of the origin.
 */
export const StudioLighting: React.FC<StudioLightingProps> = ({
  background = theme.bg,
  fog = [110, 230],
  floor = theme.floor,
  envIntensity = 1,
  keyIntensity = 1,
  shadows = {},
  floorSize = 800,
  floorCenter = [0, 0],
}) => (
  <>
    <color attach="background" args={[background]} />
    {fog && <fog attach="fog" args={[background, fog[0], fog[1]]} />}
    <Environment resolution={256} frames={1}>
      <Lightformer form="rect" intensity={2.8 * envIntensity} position={[0, 50, 10]} rotation-x={Math.PI / 2} scale={[90, 50, 1]} />
      <Lightformer form="rect" intensity={1.1 * envIntensity} color="#9cc2ff" position={[-70, 18, 20]} rotation-y={Math.PI / 2} scale={[70, 12, 1]} />
      <Lightformer form="rect" intensity={0.8 * envIntensity} position={[70, 18, -20]} rotation-y={-Math.PI / 2} scale={[70, 12, 1]} />
      <Lightformer form="rect" intensity={0.5 * envIntensity} color="#5fd4ff" position={[0, 12, -80]} scale={[120, 8, 1]} />
    </Environment>
    <ambientLight intensity={0.05} />
    <spotLight position={[-20, 70, 50]} angle={0.55} penumbra={0.9} intensity={2600 * keyIntensity} decay={2} color="#fff4e8" />
    <pointLight position={[40, 20, -40]} intensity={900 * keyIntensity} decay={2} color="#6aa8ff" />
    {floor && (
      <mesh rotation-x={-Math.PI / 2} position={[floorCenter[0], 0, floorCenter[1]]}>
        <planeGeometry args={[floorSize, floorSize]} />
        <meshStandardMaterial color={floor} roughness={0.62} metalness={0.15} />
      </mesh>
    )}
    {shadows && (
      <ContactShadows
        position={[0, 0.02, 0]}
        scale={shadows.scale ?? 160}
        far={shadows.far ?? 24}
        blur={2.6}
        opacity={shadows.opacity ?? 0.75}
        resolution={1024}
        frames={1}
      />
    )}
  </>
);

export type Stage3DProps = {
  shot: Shot;
  /** 3D content (inside the canvas) */
  children: React.ReactNode;
  /** 2D overlays drawn above the 3D (labels, titles) */
  overlay?: React.ReactNode;
  lighting?: StudioLightingProps | false;
  bloom?: number;
  vignette?: number;
  fx?: boolean;
  /** film grain 0..1 and depth of field, see PostFX */
  grain?: number;
  dof?: { focus: number; range?: number; bokeh?: number } | false;
  tone?: ToneCurve;
  /** MSAA samples (0 = SMAA). See PostFX. */
  msaa?: number;
  /** real shadow maps (for lights with castShadow, e.g. MapLights, SkyStudio) */
  shadows?: boolean;
  /** ambient occlusion, see PostFX (scene units: the studio is ~1 unit = 1 cm, so radius ≈ 8–20) */
  ao?: React.ComponentProps<typeof PostFX>["ao"];
};

/** Full-frame 3D stage: canvas + shot camera + studio lighting + post FX + overlay layer. */
export const Stage3D: React.FC<Stage3DProps> = ({
  shot,
  children,
  overlay,
  lighting = {},
  bloom = 0.85,
  vignette = 0.72,
  fx = true,
  shadows = false,
  grain = 0,
  dof = false,
  tone = "agx",
  msaa = 4,
  ao = false,
}) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg }}>
      <ThreeCanvas
        width={width}
        height={height}
        camera={{ fov: 32, position: [0, 20, 90], near: 1, far: 1000 }}
        gl={{ antialias: false }}
        dpr={1}
        shadows={shadows}
      >
        <ShotCamera shot={shot} />
        {lighting && <StudioLighting {...lighting} />}
        {children}
        {fx && <PostFX width={width} height={height} bloom={bloom} vignette={vignette} grain={grain} dof={dof} tone={tone} msaa={msaa} ao={ao} />}
      </ThreeCanvas>
      {overlay}
    </AbsoluteFill>
  );
};
