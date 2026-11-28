import { Composition, Folder } from "remotion";
import { Hello } from "./videos/Hello/Hello";
import { LineTreeDemo, FlatSpaceDemo, GraphDemo, MinimalDemo } from "./videos/Styles/Styles2D";
import { BreakdownDemo, LowPolyDemo, MapRouteDemo, VoxelDemo } from "./videos/Styles/Styles3D";
import { FilmsDemo, StickDemo } from "./videos/Styles/Engines";
import { REEL_FRAMES, StylesReel } from "./videos/Styles/StylesReel";
import { FlatKitSheet } from "./videos/Styles/FlatKitSheet";
import { FX_TEST_FRAMES, FxTest } from "./videos/Styles/FxTest";
import { LightRocksTest } from "./videos/Styles/LightRocksTest";
import { SOUND_TEST_FRAMES, SoundTest } from "./videos/Styles/SoundTest";

const VIDEO = { fps: 24, width: 1920, height: 1080 } as const;
const REEL = { fps: 24, width: 1080, height: 1920 } as const;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Hello" component={Hello} durationInFrames={96} {...VIDEO} />
    <Composition id="StylesReel" component={StylesReel} durationInFrames={REEL_FRAMES} {...VIDEO} />
    <Composition id="FlatKitSheet" component={FlatKitSheet} durationInFrames={1} {...VIDEO} />
    <Composition id="FxTest" component={FxTest} durationInFrames={FX_TEST_FRAMES} {...VIDEO} />
    <Composition id="LightRocksTest" component={LightRocksTest} durationInFrames={240} {...VIDEO} />
    <Composition id="SoundTest" component={SoundTest} durationInFrames={SOUND_TEST_FRAMES} {...VIDEO} />
    <Folder name="Styles">
      <Composition id="Style-Graph" component={GraphDemo} durationInFrames={120} {...VIDEO} />
      <Composition id="Style-Graph-Reel" component={GraphDemo} durationInFrames={120} {...REEL} />
      <Composition id="Style-Minimal" component={MinimalDemo} durationInFrames={120} {...VIDEO} />
      <Composition id="Style-LineTree" component={LineTreeDemo} durationInFrames={132} {...VIDEO} />
      <Composition id="Style-FlatSpace" component={FlatSpaceDemo} durationInFrames={144} {...VIDEO} />
      <Composition id="Style-Breakdown" component={BreakdownDemo} durationInFrames={144} {...VIDEO} />
      <Composition id="Style-MapRoute" component={MapRouteDemo} durationInFrames={108} {...VIDEO} />
      <Composition id="Style-LowPoly" component={LowPolyDemo} durationInFrames={120} {...VIDEO} />
      <Composition id="Style-Voxel" component={VoxelDemo} durationInFrames={120} {...VIDEO} />
      <Composition id="Style-Stick" component={StickDemo} durationInFrames={132} {...VIDEO} />
      <Composition id="Style-Films3D" component={FilmsDemo} durationInFrames={132} {...VIDEO} />
    </Folder>
  </>
);
