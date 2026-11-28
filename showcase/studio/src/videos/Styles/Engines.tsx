import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import * as THREE from "three";
import {
  ChunkCaption,
  Grade2D,
  GlowSprite,
  S,
  ShotList,
  SkyStudio,
  Sparks,
  Stage3D,
  StickCanvas,
  Streak,
  chunkWords,
  createShot,
  ease,
  type Cam,
  type Word,
} from "@kit";
import { CartoonHuman, POSES, lerpPose } from "@pack/characters";
import { HomeRouter } from "@pack/networking";

/** Fake word timings for the demos (real videos use the manifest's Parakeet word timings). */
const words = (text: string, start = 0.15, wps = 2.6): Word[] => text.split(" ").map((w, i) => ({ w, s: start + i / wps, e: start + (i + 0.85) / wps }));

/* ───────────────────────── stick-figure — two people, one packet ───────────────────────── */
const STICK_WORDS = chunkWords(words("Every message you send is cut into small packets. Each one finds its own way."));

const stickA = (ctx: CanvasRenderingContext2D, t: number) => {
  const sh = S.shake(t * 0.35, 3, 1, 2);
  const cam: Cam = { x: 960 + sh[0], y: 540 + sh[1] - t * 6, z: 1 + t * 0.03 };
  S.applyCam(ctx, cam, 0.08);
  S.drawSky(ctx, "#3ea6ee", "#c9ecfb", -300, 700);
  S.applyCam(ctx, cam, 0.14);
  S.drawCloud(ctx, 300 + t * 8, 160, 110, 1);
  S.drawCloud(ctx, 1400 + t * 5, 110, 80, 2);
  S.applyCam(ctx, cam, 0.45);
  S.drawSea(ctx, 560, t, 1600, ["#9be07a", "#5fbf52", "#3f9a3c"]);
  S.applyCam(ctx, cam, 1);
  S.drawCrate(ctx, 960, 690, 170, 120, 0, "ROUTER");
  // the packet arcs from the left person to the router
  const k = ease.inOut3(Math.min(1, Math.max(0, (t - 0.6) / 1.1)));
  const px = 560 + (960 - 560) * k,
    py = 470 - Math.sin(k * Math.PI) * 220 + k * 110;
  if (t > 0.6 && k < 1) {
    S.rrect(ctx, px - 34, py - 22, 68, 44, 8);
    S.fillStroke(ctx, "#ffd23a", 6);
    S.text(ctx, "01", px, py + 1, 26, "#221c22");
  }
  if (k >= 1) S.burst(ctx, 960, 560, 70 * Math.min(1, (t - 1.7) * 6), 11, "#ffd23a", 5);
  const throwing = t > 0.45 && t < 0.9;
  S.drawStick(ctx, {
    x: 470,
    y: 760,
    s: 420,
    hat: "none",
    cols: S.PAL.red,
    face: { eyes: "happy", mouth: "grin", look: [0.6, 0] },
    arms: { L: [0.3, -0.1], R: throwing ? [2.2, 0.4] : [0.9, -0.6] },
  });
  S.drawStick(ctx, {
    x: 1450,
    y: 760,
    s: 420,
    flip: -1,
    hat: "none",
    cols: S.PAL.blue,
    face: {
      eyes: k >= 1 ? "wide" : "normal",
      mouth: k >= 1 ? "o" : "smile",
      look: [0.7, 0],
    },
    ...S.POSE.idle,
  });
};

const stickB = (ctx: CanvasRenderingContext2D, t: number) => {
  const cam: Cam = { x: 960, y: 540, z: 1.04 + t * 0.05 };
  S.applyCam(ctx, cam, 0.1);
  S.drawSky(ctx, "#ffcf6b", "#ffeec0", -300, 700);
  S.applyCam(ctx, cam, 1);
  // three packets take three different roads
  const roads = [
    [400, 600, 1650, 260],
    [400, 600, 1650, 450],
    [400, 600, 1650, 640],
  ];
  roads.forEach(([x0, y0, x1, y1], i) => {
    S.line(ctx, x0, y0, x1, y1, 10, "rgba(34,28,34,.25)");
    const k = ease.inOut3(Math.min(1, Math.max(0, (t - 0.2 - i * 0.25) / 1.2)));
    const x = x0 + (x1 - x0) * k,
      y = y0 + (y1 - y0) * k;
    S.rrect(ctx, x - 34, y - 22, 68, 44, 8);
    S.fillStroke(ctx, ["#ffd23a", "#7ad3ff", "#ff7a9a"][i], 6);
    S.text(ctx, `0${i + 1}`, x, y + 1, 26, "#221c22");
  });
  S.drawStick(ctx, {
    x: 330,
    y: 800,
    s: 380,
    hat: "none",
    cols: S.PAL.red,
    face: { eyes: "smug", mouth: "smirk" },
    ...S.POSE.hips,
  });
};

export const StickDemo: React.FC = () => (
  <AbsoluteFill>
    <ShotList
      shots={[
        { from: 0, to: 60, tr: "whip", render: <StickCanvas draw={stickA} /> },
        { from: 60, to: 132, render: <StickCanvas draw={stickB} /> },
      ]}
    />
    <Grade2D />
    <ChunkCaption chunks={STICK_WORDS} />
  </AbsoluteFill>
);

/* ───────────────────────── 3D cartoon short — a wave, a packet, a router ───────────────────────── */
const FILM_WORDS = chunkWords(words("Your phone talks to the router dozens of times a second."), { maxWords: 3, maxChars: 16 });
const filmShotA = createShot(
  [
    { frame: 0, position: [-40, 150, 520], target: [80, 85, 0] },
    { frame: 60, position: [-10, 140, 470], target: [85, 85, 0] },
  ],
  { aspect: 16 / 9, fov: 34, near: 2, far: 4000 },
);
const filmShotB = createShot(
  [
    { frame: 0, position: [95, 110, 175], target: [165, 52, 0] },
    { frame: 72, position: [110, 100, 150], target: [168, 52, 0] },
  ],
  { aspect: 16 / 9, fov: 34, near: 2, far: 4000 },
);

const FilmWorld: React.FC<{ f: number }> = ({ f }) => {
  const t = f / 24;
  const pose = lerpPose(POSES.stand, POSES.point, ease.smooth(Math.min(1, t / 0.6)));
  const k = Math.min(1, Math.max(0, (t - 2.6) / 0.6));
  const from = useMemo(() => new THREE.Vector3(45, 125, 35), []);
  const to = useMemo(() => new THREE.Vector3(170, 48, 0), []);
  const head = from.clone().lerp(to, ease.inOut3(k));
  const tail = from.clone().lerp(to, ease.inOut3(Math.max(0, k - 0.25)));
  return (
    <>
      <SkyStudio unit={100} shadowSize={4} />
      <CartoonHuman
        position={[0, 0, 0]}
        rotationY={0.9}
        outfit="hoodie"
        colors={{ shirt: "#2f63c9" }}
        pose={pose}
        mouth={t < 2.4 ? 0.4 + 0.4 * Math.sin(t * 14) : 0}
      />
      <mesh position={[170, 37, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[40, 40, 4, 40]} />
        <meshStandardMaterial color="#e9e2d6" roughness={0.6} />
      </mesh>
      <mesh position={[170, 17.5, 0]} castShadow>
        <cylinderGeometry args={[4, 6, 35, 16]} />
        <meshStandardMaterial color="#8a6a50" roughness={0.7} />
      </mesh>
      <HomeRouter position={[170, 39, 0]} rotationY={-0.4} scale={1.4} statusActivity={k >= 1 ? 1 : 0} />
      {k > 0 && k < 1 && (
        <>
          <Streak a={tail} b={head} radius={1.2} color="#bfe6ff" />
          <GlowSprite position={[head.x, head.y, head.z]} size={22} color="#9fdcff" intensity={2} />
        </>
      )}
      <Sparks t={t - 3.2} position={[170, 48, 0]} count={50} speed={60} spread={1} gravity={-180} life={0.6} size={1.4} />
    </>
  );
};

export const FilmsDemo: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <ShotList
        shots={[
          {
            from: 0,
            to: 60,
            tr: "whip",
            render: (
              <Stage3D shot={filmShotA} lighting={false} shadows grain={0.06} bloom={0.4} vignette={0.4} tone="aces" dof={{ focus: 500, range: 200, bokeh: 2 }}>
                <FilmWorld f={f} />
              </Stage3D>
            ),
          },
          {
            from: 60,
            to: 132,
            render: (
              <Stage3D shot={filmShotB} lighting={false} shadows grain={0.06} bloom={0.6} vignette={0.4} tone="aces" dof={{ focus: 190, range: 60, bokeh: 3 }}>
                <FilmWorld f={f} />
              </Stage3D>
            ),
          },
        ]}
      />
      <ChunkCaption chunks={FILM_WORDS} lower={false} />
    </AbsoluteFill>
  );
};
