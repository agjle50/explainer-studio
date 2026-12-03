import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { useDisposable } from "./useDisposable";

const VERT = `varying vec2 v_uv;
void main() { v_uv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export type ShaderUniforms = Record<string, number | [number, number] | [number, number, number] | [number, number, number, number]>;

/** The full-frame quad inside a canvas. Uniforms every shader gets: u_time (s, from the frame: deterministic),
 *  u_resolution (px), u_frame; plus yours (numbers or vectors, animatable per frame). */
export const ShaderQuad: React.FC<{ frag: string; uniforms?: ShaderUniforms }> = ({ frag, uniforms = {} }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const size = useThree((s) => s.size);
  const names = Object.keys(uniforms).sort().join(",");
  const mat = useDisposable(() => {
    const u: Record<string, THREE.IUniform> = { u_time: { value: 0 }, u_frame: { value: 0 }, u_resolution: { value: new THREE.Vector2() } };
    for (const k of names ? names.split(",") : []) u[k] = { value: null };
    return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false });
  }, [frag, names]);
  mat.uniforms.u_time.value = frame / fps;
  mat.uniforms.u_frame.value = frame;
  (mat.uniforms.u_resolution.value as THREE.Vector2).set(size.width, size.height);
  for (const [k, v] of Object.entries(uniforms))
    mat.uniforms[k].value =
      typeof v === "number" ? v : v.length === 2 ? new THREE.Vector2(...v) : v.length === 3 ? new THREE.Vector3(...v) : new THREE.Vector4(...v);
  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <primitive object={mat} attach="material" />
    </mesh>
  );
};

/**
 * A full-frame GLSL fragment shader as a Remotion layer: procedural skies, water, plasma, noise fields, transitions.
 * Import the shader file (`import frag from "./sky.frag"`; kit/glsl-loader.cjs inlines #include, lygia only in a
 * non-commercial project). The shader reads `varying vec2 v_uv` and the uniforms of ShaderQuad.
 */
export const ShaderPlane: React.FC<{ frag: string; uniforms?: ShaderUniforms; style?: React.CSSProperties }> = ({ frag, uniforms, style }) => {
  const { width, height } = useVideoConfig();
  return (
    <div style={{ position: "absolute", inset: 0, ...style }}>
      <ThreeCanvas width={width} height={height} gl={{ antialias: false }} dpr={1} orthographic camera={{ position: [0, 0, 1] }}>
        <ShaderQuad frag={frag} uniforms={uniforms} />
      </ThreeCanvas>
    </div>
  );
};
