import React from "react";
import { AbsoluteFill, Series, interpolate, useCurrentFrame } from "remotion";
import { clamp, fonts } from "@kit";
import { FlatSpaceDemo, GraphDemo, LineTreeDemo, MinimalDemo } from "./Styles2D";
import { BreakdownDemo, LowPolyDemo, MapRouteDemo, VoxelDemo } from "./Styles3D";
import { FilmsDemo, StickDemo } from "./Engines";

/** Review reel: every ported style demo back to back, with its name + number in a small corner tag. */
export const REEL_ITEMS: { name: string; comp: React.FC; frames: number }[] = [
  { name: "graph", comp: GraphDemo, frames: 120 },
  { name: "minimal steps", comp: MinimalDemo, frames: 120 },
  { name: "line-tree", comp: LineTreeDemo, frames: 132 },
  { name: "flat space", comp: FlatSpaceDemo, frames: 144 },
  { name: "breakdown", comp: BreakdownDemo, frames: 144 },
  { name: "map route", comp: MapRouteDemo, frames: 108 },
  { name: "low-poly", comp: LowPolyDemo, frames: 120 },
  { name: "voxel build", comp: VoxelDemo, frames: 120 },
  { name: "stick figure", comp: StickDemo, frames: 132 },
  { name: "3D cartoon short", comp: FilmsDemo, frames: 132 },
];
export const REEL_FRAMES = REEL_ITEMS.reduce((a, b) => a + b.frames, 0);

const Tag: React.FC<{ i: number; name: string }> = ({ i, name }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 6, 54, 66], [0, 1, 1, 0.55], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: 40,
        bottom: 36,
        opacity: o,
        display: "flex",
        gap: 12,
        alignItems: "center",
        padding: "10px 18px",
        borderRadius: 10,
        background: "rgba(10,12,18,.72)",
        color: "#fff",
        fontFamily: fonts.sans,
        fontSize: 26,
      }}
    >
      <span style={{ fontFamily: fonts.mono, color: "#8fd0ff" }}>{String(i + 1).padStart(2, "0")}/10</span>
      <b>{name}</b>
    </div>
  );
};

export const StylesReel: React.FC = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Series>
      {REEL_ITEMS.map(({ name, comp: C, frames }, i) => (
        <Series.Sequence key={name} durationInFrames={frames}>
          <C />
          <Tag i={i} name={name} />
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);
