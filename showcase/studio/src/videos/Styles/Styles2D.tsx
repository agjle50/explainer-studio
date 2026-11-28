import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BranchTree, FLAT, FlatPlanet, FlatSpace, LineGraph, PillTag, StepsClimb, clamp, ease } from "@kit";

/** Style demos (networking-themed) for the four 2D styles ported from claude-animation-skills. */

// graph — people online, ITU estimates (billions)
export const GraphDemo: React.FC = () => (
  <LineGraph
    values={[0.016, 0.36, 1.02, 2.0, 3.2, 4.6, 6.0]}
    labels={["1995", "2000", "2005", "2010", "2015", "2020", "2025"]}
    label="People online"
    suffix=" billion"
    decimals={1}
    final={6.0}
  />
);

// minimalistic-graphics — a frame arriving climbs the seven OSI layers
export const MinimalDemo: React.FC = () => (
  <StepsClimb lines={["Arriving data climbs seven layers", "Now an app can read it."]} steps={7} labels={["L1", "L2", "L3", "L4", "L5", "L6", "L7"]} />
);

// line-tree — one network links to two, then four… the internet
export const LineTreeDemo: React.FC = () => (
  <BranchTree
    lines={["One network links to another", "Keep going, and that's the internet."]}
    depth={9}
    label={(d) => `${(2 ** (d + 1) - 1).toLocaleString("en-US")} networks`}
  />
);

// flat space — LEO vs GEO satellites around a flat Earth
export const FlatSpaceDemo: React.FC = () => {
  const f = useCurrentFrame();
  const { width: W, height: H, fps } = useVideoConfig();
  const t = f / fps;
  const cx = W / 2,
    cy = H * 0.45,
    r = H * 0.17;
  const pop = (at: number) =>
    interpolate(t, [at, at + 0.35], [0, 1], {
      ...clamp,
      easing: ease.backOut(1.8),
    });
  const leo = { rx: r * 1.45, ry: r * 0.5, a: -0.6 + t * 1.6 };
  const geo = { rx: r * 3.1, ry: r * 1.05, a: 2.4 + t * 0.25 };
  const at = (o: { rx: number; ry: number; a: number }) => [cx + Math.cos(o.a) * o.rx, cy + Math.sin(o.a) * o.ry] as const;
  const [lx, ly] = at(leo),
    [gx, gy] = at(geo);
  const front = (o: { a: number }) => Math.sin(o.a) > 0;
  const sat = (x: number, y: number, c: string, k: string) => (
    <g key={k} transform={`translate(${x} ${y})`}>
      <rect x={-34} y={-7} width={22} height={14} rx={2} fill="#5ab4ff" />
      <rect x={12} y={-7} width={22} height={14} rx={2} fill="#5ab4ff" />
      <rect x={-11} y={-11} width={22} height={22} rx={5} fill={c} />
    </g>
  );
  const orbit = (o: { rx: number; ry: number }, c: string, k: string) => (
    <ellipse key={k} cx={cx} cy={cy} rx={o.rx} ry={o.ry} fill="none" stroke={c} strokeWidth={2.5} strokeDasharray="8 10" opacity={0.55} />
  );
  const caption = t < 3 ? "Satellites carry internet too" : "Higher orbit, longer trip";
  return (
    <FlatSpace
      caption={caption}
      overlay={
        <>
          <PillTag x={lx + 30} y={ly - 46} text="LEO · 550 km · ~30 ms" color={FLAT.pink} scale={pop(1.0)} />
          <PillTag x={gx + 30} y={gy - 46} text="GEO · 35,786 km · ~600 ms" color="#ff8a1f" scale={pop(2.2)} />
        </>
      }
    >
      {orbit(geo, FLAT.gold, "og")}
      {orbit(leo, FLAT.sparkle, "ol")}
      {!front(geo) && sat(gx, gy, FLAT.gold, "g")}
      {!front(leo) && sat(lx, ly, "#ff6f91", "l")}
      <FlatPlanet cx={cx} cy={cy} r={r} colors={["#2f7de1", "#2a6fd0"]} earth scale={pop(0.1)} />
      {front(geo) && sat(gx, gy, FLAT.gold, "g")}
      {front(leo) && sat(lx, ly, "#ff6f91", "l")}
      <FlatPlanet cx={W * 0.12} cy={H * 0.18} r={H * 0.05} colors={["#e2a35a", "#c97e3e", "#f0c27f"]} seed={5} />
      <FlatPlanet cx={W * 0.88} cy={H * 0.74} r={H * 0.07} colors={["#b98cff", "#8f62e6"]} rings seed={8} light="left" />
    </FlatSpace>
  );
};
