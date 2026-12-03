import React, { useLayoutEffect, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";

/**
 * A real Earth in the flat-space look. The continents, clouds and city lights come from NASA-derived maps
 * (three.js example textures, assets/textures/earth, see assets/SOURCES.md), re-coloured at load into flat
 * colours: one ocean blue, two greens, desert tan, ice white. Each frame draws an orthographic globe on a canvas
 * with a hard day/night terminator (flat-style crescent), city lights on the night side, drifting clouds, an
 * atmosphere glow, and optional storm spirals pinned to real places.
 *
 * Needs `node tools/build/sync-assets.mjs --project <studio> --include sfx,textures` (files under public/kit/textures).
 * HTML component: place it in a FlatStage `overlay` (or any positioned parent); cx/cy/r are in canvas pixels.
 */
const TEX = "kit/textures/earth/";
const MW = 1024;
const MH = 512;

type Maps = { day: Uint8ClampedArray; night: Uint8ClampedArray; cloud: Float32Array; lights: Float32Array };

const PAL = {
  ocean: [44, 116, 216],
  oceanNight: [22, 40, 104],
  forest: [42, 160, 108],
  grass: [74, 196, 126],
  desert: [232, 196, 122],
  ice: [238, 243, 255],
  landNight: [30, 62, 86],
  iceNight: [84, 96, 140],
  cloudDay: [255, 255, 255],
  cloudNight: [62, 74, 122],
  light: [255, 210, 110],
};

let mapsPromise: Promise<Maps> | null = null;
const load = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`FlatEarth: cannot load ${src} (run sync-assets --include textures)`));
    im.src = staticFile(TEX + src);
  });
const pixels = (im: HTMLImageElement, blur = 0) => {
  const c = document.createElement("canvas");
  c.width = MW;
  c.height = MH;
  const g = c.getContext("2d")!;
  if (blur) g.filter = `blur(${blur}px)`; // smooth shapes before flat classification (no pixel speckle)
  g.drawImage(im, 0, 0, MW, MH);
  return g.getImageData(0, 0, MW, MH).data;
};

/** Load once per page, classify every map pixel into the flat palette. */
const getMaps = () =>
  (mapsPromise ??= Promise.all(["earth_specular_2048.jpg", "earth_atmos_2048.jpg", "earth_clouds_1024.png", "earth_lights_2048.png"].map(load)).then(
    ([spec, atmos, clouds, lights]) => {
      const S = pixels(spec, 1.2);
      const A = pixels(atmos, 3);
      const C = pixels(clouds, 1.5);
      const L = pixels(lights);
      const day = new Uint8ClampedArray(MW * MH * 3);
      const night = new Uint8ClampedArray(MW * MH * 3);
      const cloud = new Float32Array(MW * MH);
      const lit = new Float32Array(MW * MH);
      const put = (arr: Uint8ClampedArray, i: number, c: number[]) => {
        arr[i * 3] = c[0];
        arr[i * 3 + 1] = c[1];
        arr[i * 3 + 2] = c[2];
      };
      for (let y = 0; y < MH; y++) {
        const lat = (0.5 - (y + 0.5) / MH) * 180;
        for (let x = 0; x < MW; x++) {
          const i = y * MW + x;
          const water = S[i * 4] / 255 > 0.35;
          if (water) {
            put(day, i, PAL.ocean);
            put(night, i, PAL.oceanNight);
          } else {
            const r = A[i * 4] / 255;
            const g = A[i * 4 + 1] / 255;
            const b = A[i * 4 + 2] / 255;
            const mx = Math.max(r, g, b);
            const sat = mx > 0 ? (mx - Math.min(r, g, b)) / mx : 0;
            const bri = (r + g + b) / 3;
            const ice = Math.abs(lat) > 62 || (Math.abs(lat) > 42 && bri > 0.8 && sat < 0.12); // the colour map has clouds baked in: no ice in the tropics
            const desert = !ice && r > g * 1.06 && bri > 0.36;
            put(day, i, ice ? PAL.ice : desert ? PAL.desert : bri < 0.28 ? PAL.forest : PAL.grass);
            put(night, i, ice ? PAL.iceNight : PAL.landNight);
          }
          const cl = ((C[i * 4] + C[i * 4 + 1] + C[i * 4 + 2]) / 765) * (C[i * 4 + 3] / 255);
          cloud[i] = Math.min(1, Math.max(0, (cl - 0.32) / 0.18)); // flat edges: smooth step 0.32..0.50
          lit[i] = (L[i * 4] + L[i * 4 + 1]) / 510 > 0.28 ? 1 : 0;
        }
      }
      return { day, night, cloud, lights: lit };
    },
  ));

/** Screen position of a lon/lat (degrees) on the globe, or null when it's on the far side. */
export const earthPoint = (lon: number, lat: number, o: { cx: number; cy: number; r: number; rot: number; tilt?: number }) => {
  const t = ((o.tilt ?? 18) * Math.PI) / 180;
  const la = (lat * Math.PI) / 180;
  const lo = (lon * Math.PI) / 180 - (o.rot * Math.PI) / 180;
  const x = Math.cos(la) * Math.sin(lo);
  const y2 = Math.sin(la);
  const z2 = Math.cos(la) * Math.cos(lo);
  // undo the tilt (rotation about the view x-axis)
  const vy = y2 * Math.cos(t) + z2 * Math.sin(t);
  const vz = -y2 * Math.sin(t) + z2 * Math.cos(t);
  return vz > 0.05 ? { x: o.cx + x * o.r, y: o.cy - vy * o.r, z: vz } : null;
};

export const FlatEarth: React.FC<{
  cx: number;
  cy: number;
  r: number;
  /** longitude at the centre of the view, degrees (animate it to spin) */
  rot?: number;
  /** extra cloud drift in degrees (animate slowly) */
  cloudRot?: number;
  /** degrees the north pole leans toward the viewer */
  tilt?: number;
  /** sun direction in view space (x right, y up, z toward viewer) */
  sun?: [number, number, number];
  /** storm spirals at [lon, lat] */
  storms?: [number, number][];
  glow?: boolean;
}> = ({ cx, cy, r, rot = 0, cloudRot = 0, tilt = 18, sun = [0.7, 0.35, 0.62], storms = [], glow = true }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [maps, setMaps] = useState<Maps | null>(null);
  const [handle] = useState(() => delayRender("FlatEarth maps"));
  useLayoutEffect(() => {
    getMaps()
      .then((m) => {
        setMaps(m);
        continueRender(handle);
      })
      .catch((e) => cancelRender(e));
  }, [handle]);

  const size = Math.ceil(r * 2);
  useLayoutEffect(() => {
    const cv = ref.current;
    if (!cv || !maps) return;
    const g = cv.getContext("2d")!;
    const img = g.createImageData(size, size);
    const out = img.data;
    const t = (tilt * Math.PI) / 180;
    const ct = Math.cos(t);
    const st = Math.sin(t);
    const sl = Math.hypot(sun[0], sun[1], sun[2]);
    const [sx, sy, sz] = [sun[0] / sl, sun[1] / sl, sun[2] / sl];
    const rr = (rot * Math.PI) / 180;
    const cr = ((rot + cloudRot) * Math.PI) / 180;
    const TAU = Math.PI * 2;
    for (let py = 0; py < size; py++) {
      const ny = (py + 0.5 - r) / r;
      for (let px = 0; px < size; px++) {
        const nx = (px + 0.5 - r) / r;
        const d2 = nx * nx + ny * ny;
        if (d2 >= 1) continue;
        const vx = nx;
        const vy = -ny;
        const vz = Math.sqrt(1 - d2);
        const y2 = vy * ct - vz * st;
        const z2 = vy * st + vz * ct;
        const lat = Math.asin(Math.max(-1, Math.min(1, y2)));
        const lon0 = Math.atan2(vx, z2);
        const v = Math.min(MH - 1, Math.max(0, Math.floor((0.5 - lat / Math.PI) * MH)));
        const u = Math.floor((((((lon0 + rr) / TAU + 0.5) % 1) + 1) % 1) * MW) % MW;
        const uc = Math.floor((((((lon0 + cr) / TAU + 0.5) % 1) + 1) % 1) * MW) % MW;
        const i = v * MW + u;
        const ic = v * MW + uc;
        // flat terminator with a narrow soft band
        const lam = vx * sx + vy * sy + vz * sz;
        const k = Math.min(1, Math.max(0, (lam + 0.04) / 0.08)); // 1 = day
        let R = maps.day[i * 3] * k + maps.night[i * 3] * (1 - k);
        let G = maps.day[i * 3 + 1] * k + maps.night[i * 3 + 1] * (1 - k);
        let B = maps.day[i * 3 + 2] * k + maps.night[i * 3 + 2] * (1 - k);
        if (k < 1 && maps.lights[i] > 0) {
          const w = 1 - k;
          R = R * (1 - w) + PAL.light[0] * w;
          G = G * (1 - w) + PAL.light[1] * w;
          B = B * (1 - w) + PAL.light[2] * w;
        }
        const ca = maps.cloud[ic] * 0.92;
        if (ca > 0) {
          const cR = PAL.cloudDay[0] * k + PAL.cloudNight[0] * (1 - k);
          const cG = PAL.cloudDay[1] * k + PAL.cloudNight[1] * (1 - k);
          const cB = PAL.cloudDay[2] * k + PAL.cloudNight[2] * (1 - k);
          R = R * (1 - ca) + cR * ca;
          G = G * (1 - ca) + cG * ca;
          B = B * (1 - ca) + cB * ca;
        }
        // slight rim darkening for roundness (still flat inside)
        const rim = Math.min(1, Math.max(0, (Math.sqrt(d2) - 0.86) / 0.14)) * 0.22;
        const o = (py * size + px) * 4;
        out[o] = R * (1 - rim) + 70 * rim;
        out[o + 1] = G * (1 - rim) + 120 * rim;
        out[o + 2] = B * (1 - rim) + 230 * rim;
        out[o + 3] = Math.min(1, (1 - Math.sqrt(d2)) * r) * 255; // anti-aliased edge
      }
    }
    g.putImageData(img, 0, 0);
  }, [maps, size, r, rot, cloudRot, tilt, sun[0], sun[1], sun[2]]); // eslint-disable-line react-hooks/exhaustive-deps

  const pins = storms.map(([lo, la]) => earthPoint(lo, la, { cx: r, cy: r, r, rot: rot + cloudRot, tilt })).filter(Boolean) as {
    x: number;
    y: number;
    z: number;
  }[];
  return (
    <div style={{ position: "absolute", left: cx - r, top: cy - r, width: size, height: size }}>
      {glow && (
        <div
          style={{
            position: "absolute",
            left: -r * 0.18,
            top: -r * 0.18,
            width: size + r * 0.36,
            height: size + r * 0.36,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(110,170,255,.55) 58%, rgba(110,170,255,.18) 66%, rgba(110,170,255,0) 72%)",
          }}
        />
      )}
      <canvas ref={ref} width={size} height={size} style={{ position: "absolute", left: 0, top: 0 }} />
      <svg width={size} height={size} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <circle cx={r} cy={r} r={r - 1} fill="none" stroke="#bfe0ff" strokeOpacity={0.45} strokeWidth={Math.max(1.5, r * 0.012)} />
        {pins.map((p, k) => (
          <g key={k} transform={`translate(${p.x} ${p.y}) scale(${(r / 260) * p.z})`} opacity={0.9}>
            {[0, 1, 2].map((a) => (
              <path
                key={a}
                d="M0,0 C8,-14 26,-14 32,0 C36,10 28,22 16,24"
                fill="none"
                stroke="#fff"
                strokeWidth={5}
                strokeLinecap="round"
                transform={`rotate(${a * 120})`}
              />
            ))}
            <circle r={5} fill="#fff" />
          </g>
        ))}
      </svg>
    </div>
  );
};
