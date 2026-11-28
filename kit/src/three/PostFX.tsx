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
import { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Post-processing chain: [depth of field] → bloom (only HDR >1 values glow) → tone mapping → vignette
 * [→ film grain] → SMAA (or MSAA via `msaa`). Bloom, vignette, tone, grain and DoF update IN PLACE, so they
 * can be animated per frame; the composer is only rebuilt when the set of effects changes.
 *
 * Why not @react-three/postprocessing's <EffectComposer>? Under Remotion on this machine it
 * renders a fully black frame. Driving the `postprocessing` library directly from a
 * priority-1 useFrame works (Remotion calls advance() once per frame).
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
}> = ({ width, height, bloom = 0.85, vignette = 0.72, grain = 0, dof = false, tone = "agx", msaa = 0 }) => {
  const { gl, scene, camera } = useThree();
  const hasDof = !!dof;
  const hasGrain = grain > 0;

  const { composer, dofFx, noiseFx, bloomFx, toneFx, vig } = useMemo(() => {
    gl.toneMapping = THREE.NoToneMapping;
    const c = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: msaa });
    c.addPass(new RenderPass(scene, camera));
    const dofFx = hasDof ? new DepthOfFieldEffect(camera, { focusDistance: 10, focusRange: 5, bokehScale: 3 }) : null;
    if (dofFx) c.addPass(new EffectPass(camera, dofFx));
    const bloomFx = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.2, intensity: 1, radius: 0.7 });
    const toneFx = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    const vig = new VignetteEffect({ offset: 0.28, darkness: 0.72 });
    const noiseFx = hasGrain ? new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false }) : null;
    c.addPass(new EffectPass(camera, bloomFx, toneFx, vig, ...(noiseFx ? [noiseFx] : [])));
    if (msaa <= 0) c.addPass(new EffectPass(camera, new SMAAEffect()));
    c.setSize(width, height);
    return { composer: c, dofFx, noiseFx, bloomFx, toneFx, vig };
  }, [gl, scene, camera, width, height, hasDof, hasGrain, msaa]);

  useEffect(() => () => composer.dispose(), [composer]);

  if (dofFx && dof) {
    dofFx.cocMaterial.focusDistance = dof.focus;
    dofFx.cocMaterial.focusRange = dof.range ?? 5;
    dofFx.bokehScale = dof.bokeh ?? 3;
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
