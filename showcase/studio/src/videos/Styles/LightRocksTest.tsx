import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Caustics, FLAT2, FlatStage, FxLayer, GodRays, Motes, Pebbles, ProcRock, Seaweed, SvgText, looks, variantOf } from "@kit";

/**
 * Review sheet for the light + procedural pieces (flatFx GodRays / Caustics / Motes, flatProcedural ProcRock /
 * Pebbles): left half under water, right half a soil cross-section. Also used by tools/build/kit-sheet.mjs.
 * Render-cost test via the `mode` prop: 0 = no light effects · 1 = SVG light (default) · 2 = SVG light + GPU looks.
 */
export const LightRocksTest: React.FC<{ mode?: number }> = ({ mode = 1 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps;
  const scene = (
    <FlatStage stars={false} bg={`linear-gradient(${FLAT2.seaTop}, ${FLAT2.seaMid} 45%, ${FLAT2.seaDeep})`}>
      <path d="M0,820 Q250,800 500,815 T1000,812 L1000,1080 L0,1080 Z" fill={FLAT2.seabed} />
      {/* under water */}
      {mode > 0 && (
        <>
          <Caustics x={0} y={0} width={1000} height={820} t={t} opacity={0.1} />
          <Caustics x={0} y={812} width={1000} height={110} t={t} opacity={0.28} seed={5} scale={0.6} />
          <GodRays x={40} y={0} width={900} length={900} t={t} n={7} seed={4} floorY={820} dust={5} />
          <Motes x={0} y={40} width={1000} height={760} t={t} n={45} seed={3} size={2.4} />
        </>
      )}

      {[90, 300, 760, 900].map((x, i) => (
        <Seaweed key={x} x={x} y={822} h={90 + ((i * 31) % 60)} t={t} color={["#2fae7a", "#249066", "#3fc48a"][i % 3]} variant={variantOf(i, 4, 2)} />
      ))}
      {[
        [170, 828, 120, 11],
        [430, 826, 70, 12],
        [610, 830, 150, 13],
        [520, 832, 40, 14],
        [840, 830, 90, 15],
      ].map(([x, y, s, seed]) => (
        <ProcRock key={seed} x={x} y={y} s={s} seed={seed} color="#3a2f63" />
      ))}
      <Pebbles x={0} y={826} width={1000} height={22} n={40} seed={9} size={[5, 16]} resting colors={["#3a2f63", "#46397a", "#2f2752"]} />
      {/* soil cross-section */}
      <rect x={1000} y={0} width={920} height={1080} fill={FLAT2.ground2} />
      <rect x={1000} y={0} width={920} height={360} fill={FLAT2.ground1} />
      <rect x={1000} y={700} width={920} height={380} fill={FLAT2.ground3} />
      <Pebbles x={1000} y={20} width={920} height={330} n={70} seed={21} colors={["#5a3a78", "#674785", "#73548f"]} />
      <Pebbles x={1000} y={370} width={920} height={320} n={80} seed={22} colors={["#4c3068", "#5a3a78", "#432a5e"]} depthFade={0.4} fadeTo={FLAT2.ground2} />
      <Pebbles x={1000} y={710} width={920} height={360} n={90} seed={23} size={[8, 26]} colors={["#3c2554", "#452c5f", "#4c3068"]} />
      <SvgText x={500} y={60} text="GodRays + Caustics + Motes + ProcRock" size={30} />
      <SvgText x={1460} y={1050} text="Pebbles (3 soil layers)" size={30} />
    </FlatStage>
  );
  return <AbsoluteFill>{mode === 2 ? <FxLayer effects={[...looks.filmic(f), ...looks.dreamy()]}>{scene}</FxLayer> : scene}</AbsoluteFill>;
};
