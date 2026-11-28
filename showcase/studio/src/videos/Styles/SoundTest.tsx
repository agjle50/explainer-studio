import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Ambience, DrawPath, FLAT2, FlatStage, Foley, LabelSet, Shots, SvgText, ZoomThrough } from "@kit";

/**
 * Automatic-foley + ambience check (tools render this and measure the audio at the cue frames):
 * underwater bed 0–144 · label ticks at 20 and 32 · path draw at 50 · zoom at 80 · cut to shot 2 at 110.
 */
export const SOUND_TEST_FRAMES = 144;
export const SoundTest: React.FC = () => {
  const f = useCurrentFrame();
  const shot1 = (
    <ZoomThrough f={f} at={80}>
      <FlatStage>
        <SvgText x={960} y={200} text="shot 1" size={60} />
        <DrawPath d="M300,700 C700,500 1200,900 1600,600" f={f} from={50} to={78} color={FLAT2.cyan} width={8} />
        <LabelSet
          f={f}
          labels={[
            { at: 20, text: "label one", color: FLAT2.gold, tag: [600, 400], point: [700, 600] },
            { at: 32, text: "label two", color: FLAT2.pink, tag: [1300, 400], point: [1200, 700] },
          ]}
        />
      </FlatStage>
    </ZoomThrough>
  );
  const shot2 = (
    <FlatStage>
      <SvgText x={960} y={540} text="shot 2" size={60} />
    </FlatStage>
  );
  return (
    <AbsoluteFill>
      <Foley>
        <Ambience bed="underwater" from={0} to={SOUND_TEST_FRAMES} fade={12} />
        <Shots
          f={f}
          end={SOUND_TEST_FRAMES}
          shots={[
            [0, shot1],
            [110, shot2],
          ]}
        />
      </Foley>
    </AbsoluteFill>
  );
};
