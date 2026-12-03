import React from "react";
import { AbsoluteFill, HtmlInCanvas, useCurrentFrame } from "remotion";
import { glow } from "@remotion/effects/glow";
import { lightLeak } from "@remotion/effects/light-leak";
import { chromaticAberration } from "@remotion/effects/chromatic-aberration";
import { lensBlur } from "@remotion/effects/lens-blur";
import { filmBurn } from "@remotion/effects/film-burn";
import { snowFall } from "@remotion/effects/snow-fall";
import { rainFall } from "@remotion/effects/rain-fall";
import { halftone } from "@remotion/effects/halftone";
import { vignette } from "@remotion/effects/vignette";
import { lightning } from "@remotion/effects/lightning";
import { shine } from "@remotion/effects/shine";
import { scanlines } from "@remotion/effects/scanlines";
import { FLAT2, FlatStage, Moon, SvgTag, SvgText, Tree } from "@kit";

/**
 * Effects smoke test: one GPU effect per frame (0 = none) over the same flat scene, so tools/look/stills.mjs can show which
 * @remotion/effects run on this machine's renderer. Frames: 0 none · 1 glow · 2 light leak · 3 chromatic aberration ·
 * 4 lens blur · 5 film burn · 6 snow · 7 rain · 8 halftone · 9 vignette · 10 lightning · 11 shine · 12 scanlines.
 */
const NAMES = [
  "none",
  "glow",
  "lightLeak",
  "chromaticAberration",
  "lensBlur",
  "filmBurn",
  "snowFall",
  "rainFall",
  "halftone",
  "vignette",
  "lightning",
  "shine",
  "scanlines",
];
const fxFor = (i: number) =>
  [
    [],
    [glow()],
    [lightLeak({ progress: 0.5 })],
    [chromaticAberration()],
    [lensBlur()],
    [filmBurn()],
    [snowFall()],
    [rainFall()],
    [halftone()],
    [vignette()],
    [lightning()],
    [shine()],
    [scanlines()],
  ][i] ?? [];

export const FX_TEST_FRAMES = NAMES.length;
export const FxTest: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <HtmlInCanvas width={1920} height={1080} effects={fxFor(f)}>
        <FlatStage>
          <Moon x={1500} y={220} r={70} />
          <Tree x={500} y={800} s={2.4} variant={1} />
          <Tree x={800} y={820} s={2} variant={0} />
          <rect x={0} y={800} width={1920} height={280} fill={FLAT2.ground1} />
          <SvgTag x={960} y={420} text="over 99% of traffic between continents" color={FLAT2.gold} dark size={40} />
          <SvgText x={960} y={600} text={`effect: ${NAMES[f]}`} size={60} />
        </FlatStage>
      </HtmlInCanvas>
    </AbsoluteFill>
  );
};
