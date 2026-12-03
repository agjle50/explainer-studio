import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import React, { useEffect } from "react";
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * Draws the current frame once more after the first draw, before Remotion captures it. Remotion draws each frame
 * exactly once; anything that sets itself up in an effect after that draw (the @react-three/postprocessing composer)
 * would be missing from it, which is why <EffectComposer> used to render black here (LESSONS). Put inside the canvas.
 */
export const SettleFrame: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const advance = useThree((s) => s.advance);
  useEffect(() => {
    const h = delayRender(`settle frame ${frame}`);
    const id = requestAnimationFrame(() => {
      advance((frame * 1000) / fps); // the clock follows the frame, not the wall: chunked renders match
      continueRender(h);
    });
    return () => {
      cancelAnimationFrame(id);
      continueRender(h);
    };
  }, [frame, fps, advance]);
  return null;
};

/**
 * @react-three/postprocessing under Remotion: its <EffectComposer> plus <SettleFrame>, multisampling off by default
 * (SMAA is an effect you add). Use any of its effects as children, e.g.
 *   <Effects><N8AO aoRadius={1.2} intensity={3} /><Bloom mipmapBlur luminanceThreshold={0.6} /><Vignette /></Effects>
 * (import the effects from "@react-three/postprocessing"; never its EffectComposer directly: es lint-scene flags it).
 * Effects with time-based state must be driven from useCurrentFrame(), and N8AO must keep accumulate off (the
 * default), so a frame looks the same in every render. For the approved studio look use Stage3D/PostFX instead.
 */
export const Effects: React.FC<React.ComponentProps<typeof EffectComposer>> = ({ multisampling = 0, children, ...rest }) => (
  <>
    <SettleFrame />
    <EffectComposer multisampling={multisampling} {...rest}>
      {children}
    </EffectComposer>
  </>
);
