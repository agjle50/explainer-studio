import React from "react";
import { BitTrace, CableSection, ChatScreen, FlatHouse, FlatPhone, FlatRouter, FlatSatellite, LandingStation, SwitchTile } from "@pack/networking";
import {
  Bubbles,
  CloudLayer,
  FLAT2,
  FlatCar,
  FlatCloud,
  FlatEarth,
  FlatStage,
  Fish,
  LightRays,
  Moon,
  Person,
  Rock,
  Seaweed,
  Ship,
  Skyline,
  StreetLamp,
  SvgTag,
  SvgText,
  Tree,
  WaterSurface,
  FlatDefs,
} from "@kit";

/**
 * The flat-space kit on one sheet (rendered to docs/guide/styles/flat-kit-sheet.png by tools/build/kit-sheet.mjs), so Claude and
 * the user can see every piece at a glance instead of reading code. 1920 × 1080, one still.
 */
const Cell: React.FC<{ x: number; y: number; w: number; h: number; name: string; children: React.ReactNode }> = ({ x, y, w, h, name, children }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={16} fill="#1a1250" stroke="#3a2f8a" strokeWidth={2} />
    <svg x={x} y={y} width={w} height={h - 30} viewBox={`0 0 ${w} ${h - 30}`} overflow="hidden">
      <FlatDefs />
      {children}
    </svg>
    <SvgText x={x + w / 2} y={y + h - 10} text={name} size={17} color={FLAT2.sparkle} weight={500} />
  </g>
);

export const FlatKitSheet: React.FC = () => {
  const W = 300;
  const H = 240;
  const col = (i: number) => 20 + i * (W + 16);
  const row = (j: number) => 60 + j * (H + 12);
  return (
    <FlatStage
      stars={false}
      bg="#0d0930"
      overlay={
        <div style={{ position: "absolute", left: col(5), top: row(3), width: W, height: H - 30, overflow: "hidden", borderRadius: 16 }}>
          <FlatEarth cx={W / 2} cy={(H - 30) / 2} r={95} rot={-30} storms={[[-45, 22]]} glow={false} />
        </div>
      }
    >
      <SvgText x={960} y={40} text="flat-space kit · kit/src/styles/flat*.tsx + packs/networking/src/flat.tsx" size={22} color={FLAT2.white} />
      <Cell x={col(0)} y={row(0)} w={W} h={H} name="FlatPhone + ChatScreen">
        <g transform="translate(105 8) scale(0.85)">
          <FlatPhone x={0} y={0}>
            <ChatScreen typed="Hi" caret keyboard={1} />
          </FlatPhone>
        </g>
      </Cell>
      <Cell x={col(1)} y={row(0)} w={W} h={H} name="FlatRouter (rings)">
        <FlatRouter x={50} y={110} s={1} rings={1} />
      </Cell>
      <Cell x={col(2)} y={row(0)} w={W} h={H} name="FlatHouse + Person">
        <FlatHouse x={40} y={-30} s={0.68}>
          <Person x={110} y={238} s={0.8} />
        </FlatHouse>
      </Cell>
      <Cell x={col(3)} y={row(0)} w={W} h={H} name="FlatSatellite">
        <FlatSatellite x={150} y={105} s={0.9} />
      </Cell>
      <Cell x={col(4)} y={row(0)} w={W} h={H} name="SwitchTile ×2">
        <SwitchTile x={50} y={20} on s={0.8} place={64} />
        <SwitchTile x={170} y={20} on={false} s={0.8} place={32} />
      </Cell>
      <Cell x={col(5)} y={row(0)} w={W} h={H} name="CableSection">
        <CableSection cx={150} cy={105} r={90} />
      </Cell>
      <Cell x={col(0)} y={row(1)} w={W} h={H} name="LandingStation">
        <LandingStation x={150} y={170} s={1} glow={1} />
      </Cell>
      <Cell x={col(1)} y={row(1)} w={W} h={H} name="BitTrace">
        <BitTrace bits="01001000" x={22} y={105} slot={32} amp={36} />
      </Cell>
      <Cell x={col(2)} y={row(1)} w={W} h={H} name="Moon · FlatCloud">
        <Moon x={90} y={90} r={44} />
        <FlatCloud x={200} y={130} s={40} color="#3b2f7e" />
      </Cell>
      <Cell x={col(3)} y={row(1)} w={W} h={H} name="Skyline">
        <Skyline x={0} y={210} width={300} t={3} height={170} />
      </Cell>
      <Cell x={col(4)} y={row(1)} w={W} h={H} name="StreetLamp · Tree">
        <StreetLamp x={90} y={200} s={1} />
        <Tree x={210} y={200} s={1.2} />
      </Cell>
      <Cell x={col(5)} y={row(1)} w={W} h={H} name="FlatCar">
        <FlatCar x={140} y={150} s={1.2} />
      </Cell>
      <Cell x={col(0)} y={row(2)} w={W} h={H} name="Fish · Bubbles">
        <rect width={W} height={H} fill={FLAT2.seaMid} />
        <Fish x={110} y={100} s={1.2} />
        <Fish x={210} y={150} s={0.8} color="#ff7f9e" flip />
        <Bubbles x={250} y0={200} y1={20} t={4} n={6} />
      </Cell>
      <Cell x={col(1)} y={row(2)} w={W} h={H} name="Seaweed · Rock">
        <rect width={W} height={H} fill={FLAT2.seaDeep} />
        <Seaweed x={70} y={205} h={150} />
        <Seaweed x={110} y={205} h={110} color="#249066" />
        <Rock x={210} y={205} s={1.4} />
      </Cell>
      <Cell x={col(2)} y={row(2)} w={W} h={H} name="LightRays · WaterSurface">
        <rect width={W} height={H} fill={FLAT2.seaTop} />
        <LightRays x={0} y={40} width={300} height={200} t={1} n={3} />
        <WaterSurface x={0} y={40} width={300} t={1} />
      </Cell>
      <Cell x={col(3)} y={row(2)} w={W} h={H} name="Ship">
        <rect y={130} width={W} height={H} fill={FLAT2.seaTop} />
        <Ship x={150} y={130} s={0.9} />
      </Cell>
      <Cell x={col(4)} y={row(2)} w={W} h={H} name="CloudLayer">
        <CloudLayer t={2} y={110} width={300} count={3} s={36} />
      </Cell>
      <Cell x={col(5)} y={row(2)} w={W} h={H} name="SvgTag (pill label)">
        <SvgTag x={150} y={80} text="≈ 1.5 million km" color="#2b6fd6" size={24} />
        <SvgTag x={150} y={150} text="over 99%" color={FLAT2.gold} dark size={24} />
      </Cell>
      <Cell x={col(5)} y={row(3)} w={W} h={H} name="FlatEarth (canvas)">
        <g />
      </Cell>
      <SvgText
        x={col(0)}
        y={row(3) + 40}
        text="Recipes (flatRecipes.tsx): camera · pop / Popped · Shots · ZoomThrough · DrawPath · LabelSet"
        size={20}
        anchor="start"
        color={FLAT2.white}
      />
      <SvgText
        x={col(0)}
        y={row(3) + 80}
        text="Earth: FlatEarth · earthPoint(lon, lat) pins things to real places"
        size={20}
        anchor="start"
        color={FLAT2.white}
      />
      <SvgText
        x={col(0)}
        y={row(3) + 120}
        text="Stage: FlatStage · FlatDefs (fk-glow, fk-glow2, fk-sky, fk-sea) · ShadedRect · SvgText · squareWave · wavePath"
        size={20}
        anchor="start"
        color={FLAT2.white}
      />
    </FlatStage>
  );
};
