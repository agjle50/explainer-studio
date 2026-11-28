import { ThreeCanvas } from "@remotion/three";
import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import * as THREE from "three";
import { fonts } from "../theme";
import { ShotCamera } from "./Stage3D";
import type { Shot } from "./shot";

/**
 * Style "low-poly" — PS1/N64 look (port of claude-animation-skills /low-poly, MIT):
 * render at 1/`pixel` resolution and upscale with nearest-neighbour, snap vertices to that pixel grid,
 * Bayer-dither colours to 15-bit, flat-shaded Lambert, 16–64 px nearest-filtered textures, warm fog,
 * small yellow captions with a thin black outline. Create its shot with { near: 0.08, far: 80 }. Named for the look of "low poly shorts" videos only.
 */

/** Patch any three material with PS1 vertex snapping + 4×4 Bayer dither. `res` = internal render size. */
export const ps1 = <M extends THREE.Material>(m: M, res: [number, number]): M => {
  const sx = (res[0] / 2).toFixed(1),
    sy = (res[1] / 2).toFixed(1);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      if (gl_Position.w > 0.0) { vec2 sn = vec2(${sx}, ${sy});
        gl_Position.xy = floor(gl_Position.xy / gl_Position.w * sn + 0.5) / sn * gl_Position.w; }`,
    );
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <dithering_fragment>",
      `#include <dithering_fragment>
      { const float BY[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
        ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
        float th = (BY[q.x + q.y * 4] + 0.5) / 16.0 - 0.5;
        gl_FragColor.rgb = clamp(floor(gl_FragColor.rgb * 31.0 + th + 0.5) / 31.0, 0.0, 1.0); }`,
    );
  };
  m.customProgramCacheKey = () => `ps1-${sx}-${sy}`;
  return m;
};

/** Tiny pixel texture drawn in code (nearest filter, no mips, repeat-wrapped). */
export const pixelTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Material factory bound to a render size: lam() flat Lambert, basic() unlit — both PS1-patched. */
export const lowPolyMaterials = (res: [number, number]) => ({
  lam: (o: THREE.MeshLambertMaterialParameters = {}) => ps1(new THREE.MeshLambertMaterial({ flatShading: true, ...o }), res),
  basic: (o: THREE.MeshBasicMaterialParameters = {}) => ps1(new THREE.MeshBasicMaterial(o), res),
});

/** Internal render size for a given pixel factor (e.g. 1920×1080 / 3 → 640×360). */
export const useLowPolyRes = (pixel = 3): [number, number] => {
  const { width, height } = useVideoConfig();
  return [Math.round(width / pixel), Math.round(height / pixel)];
};

export const LowPolyStage: React.FC<{
  shot: Shot;
  pixel?: number;
  fog?: [string, number, number];
  ambient?: number;
  children: React.ReactNode;
  overlay?: React.ReactNode;
}> = ({ shot, pixel = 3, fog = ["#4a3426", 10, 30], ambient = 0.55, children, overlay }) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: fog[0] }}>
      <ThreeCanvas
        width={width}
        height={height}
        dpr={1 / pixel}
        gl={{ antialias: false }}
        style={{ imageRendering: "pixelated" }}
        camera={{ fov: 52, near: 0.08, far: 80 }}
      >
        <ShotCamera shot={shot} />
        <color attach="background" args={[fog[0]]} />
        <fog attach="fog" args={[fog[0], fog[1], fog[2]]} />
        <ambientLight intensity={ambient} color="#ffe2c4" />
        {children}
      </ThreeCanvas>
      {overlay}
    </AbsoluteFill>
  );
};

/** Small yellow caption with a thin black outline, about two thirds down. */
export const LowPolyCaption: React.FC<{ text: string; opacity?: number; top?: number }> = ({ text, opacity = 1, top }) => {
  const { width, height } = useVideoConfig();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        width,
        top: top ?? height * (width > height ? 0.78 : 0.66),
        textAlign: "center",
        fontFamily: fonts.sans,
        fontWeight: 700,
        fontSize: width > height ? 44 : 50,
        letterSpacing: "0.05em",
        color: "#fff21a",
        WebkitTextStroke: "2px #000",
        paintOrder: "stroke fill",
        textShadow: "0 3px 0 #000",
        opacity,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );
};
