import React, { useEffect, useMemo } from "react";
import type { V3 } from "@kit/three/shot";
import { makeHuman, type HumanColors, type Outfit, type Pose } from "./human";

/**
 * R3F wrapper for the poseable cartoon human. `height` is in scene units (cm in our studio):
 * the default 170 makes a 1.7 m person. Pose + mouth are applied every render (frame-exact).
 *   <CartoonHuman position={[0,0,0]} outfit="hoodie" colors={{ shirt: "#2f62c7" }} pose={lerpPose(POSES.stand, POSES.wave, k)} mouth={talk} />
 */
export const CartoonHuman: React.FC<{
  position?: V3;
  rotationY?: number;
  height?: number;
  outfit?: Outfit;
  colors?: HumanColors;
  pose?: Pose;
  mouth?: number;
}> = ({ position = [0, 0, 0], rotationY = 0, height = 170, outfit = "casual", colors = {}, pose = {}, mouth = 0 }) => {
  const key = JSON.stringify(colors);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const human = useMemo(() => makeHuman(outfit, colors), [outfit, key]);
  useEffect(
    () => () =>
      human.root.traverse((o) => {
        const m = o as unknown as { geometry?: { dispose: () => void } };
        m.geometry?.dispose();
      }),
    [human],
  );
  human.setPose(pose);
  human.setMouth(mouth);
  return (
    <group position={position} rotation-y={rotationY} scale={height / 1.78}>
      <primitive object={human.root} />
    </group>
  );
};

/** Talking mouth curve from word timings: open while a word is being said. `words` from useScene().words. */
export const talkMouth = (frame: number, words: { from: number; to: number }[]) => {
  const w = words.find((x) => frame >= x.from && frame <= x.to);
  if (!w) return 0;
  const k = (frame - w.from) / Math.max(1, w.to - w.from);
  return Math.sin(Math.min(1, k) * Math.PI) * 0.8;
};
