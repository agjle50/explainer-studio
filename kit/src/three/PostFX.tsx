import { useFrame, useThree } from "@react-three/fiber";
import {
  BlendFunction,
  BloomEffect,
  DepthOfFieldEffect,
  NoiseEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";
import { N8AOPostPass } from "n8ao";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Post-processing chain: [ambient occlusion (N8AO)] → [depth of field] → bloom (only HDR >1 values glow) → tone mapping → vignette
 * [→ film grain] → SMAA (or MSAA via `msaa`). Bloom, vignette, tone, grain and DoF update IN PLACE, so they
 * can be animated per frame; the composer is only rebuilt when the set of effects changes.
 *
 * This is the house chain (Stage3D uses it). Driving the `postprocessing` library directly from a priority-1
 * useFrame works under Remotion (advance() once per frame). For an effect this chain lacks (glitch, chromatic
 * aberration, outline, god rays, LUT…) use <Effects> (kit/src/three/Effects.tsx) in a bare ThreeCanvas instead:
 * never both in one canvas (two composers tone-map twice).
 */
export type ToneCurve = "agx" | "aces" | "neutral";
const TONE: Record<ToneCurve, ToneMappingMode> = { agx: ToneMappingMode.AGX, aces: ToneMappingMode.ACES_FILMIC, neutral: ToneMappingMode.NEUTRAL };

export const PostFX: React.FC<{
  width: number;
  height: number;
  bloom?: number;
  vignette?: number;
  /** film grain strength 0..1 (0.06 ≈ the 3D-films look); 0 = off */
  grain?: number;
  /** depth of field: focus distance in world units, range = in-focus depth, bokeh = blur size */
  dof?: { focus: number; range?: number; bokeh?: number } | false;
  /** tone curve: "agx" (default: soft highlights, the dark cinematic look) · "aces" (punchier, keeps bright skies
   *  saturated) · "neutral" (Khronos PBR Neutral: material colours stay exact, for product shots) */
  tone?: ToneCurve;
  /** MSAA samples on the composer (0 = SMAA only). Sharper thin geometry (cables); costs GPU memory. */
  msaa?: number;
  /** ambient occlusion (N8AO): soft contact darkening where things meet. radius and falloff in world units (scale
   *  them with the scene), intensity ~1–5. Deterministic (temporal accumulation stays off). */
  ao?: { radius?: number; intensity?: number; falloff?: number; quality?: "Low" | "Medium" | "High" | "Ultra" } | false;
}> = ({ width, height, bloom = 0.85, vignette = 0.72, grain = 0, dof = false, tone = "agx", msaa = 0, ao = false }) => {
  const { gl, scene, camera } = useThree();
  const hasDof = !!dof;
  const hasGrain = grain > 0;
  const hasAo = !!ao;

  const { composer, aoPass, dofFx, noiseFx, bloomFx, toneFx, vig } = useMemo(() => {
    gl.toneMapping = THREE.NoToneMapping;
    const c = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: msaa });
    c.addPass(new RenderPass(scene, camera));
    const aoPass = hasAo ? new N8AOPostPass(scene, camera, width, height) : null;
    if (aoPass) {
      aoPass.configuration.accumulate = false; // a frame must look the same in every render
      aoPass.configuration.gammaCorrection = false; // linear in, linear out: tone mapping and bloom come after
      c.addPass(aoPass);
    }
    const dofFx = hasDof ? new DepthOfFieldEffect(camera, { focusDistance: 10, focusRange: 5, bokehScale: 3 }) : null;
    if (dofFx) c.addPass(new EffectPass(camera, dofFx));
    const bloomFx = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.2, intensity: 1, radius: 0.7 });
    const toneFx = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    const vig = new VignetteEffect({ offset: 0.28, darkness: 0.72 });
    const noiseFx = hasGrain ? new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false }) : null;
    c.addPass(new EffectPass(camera, bloomFx, toneFx, vig, ...(noiseFx ? [noiseFx] : [])));
    if (msaa <= 0) c.addPass(new EffectPass(camera, new SMAAEffect()));
    c.setSize(width, height);
    return { composer: c, aoPass, dofFx, noiseFx, bloomFx, toneFx, vig };
  }, [gl, scene, camera, width, height, hasDof, hasGrain, hasAo, msaa]);

  useEffect(() => () => composer.dispose(), [composer]);

  if (dofFx && dof) {
    dofFx.cocMaterial.focusDistance = dof.focus;
    dofFx.cocMaterial.focusRange = dof.range ?? 5;
    dofFx.bokehScale = dof.bokeh ?? 3;
  }
  if (aoPass && ao) {
    aoPass.configuration.aoRadius = ao.radius ?? 2;
    aoPass.configuration.distanceFalloff = ao.falloff ?? 1;
    aoPass.configuration.intensity = ao.intensity ?? 2;
    aoPass.setQualityMode(ao.quality ?? "High");
  }
  if (noiseFx) noiseFx.blendMode.opacity.value = grain;
  bloomFx.intensity = bloom;
  vig.darkness = vignette;
  toneFx.mode = TONE[tone];

  useFrame(() => {
    composer.render();
  }, 1);

  return null;
};
