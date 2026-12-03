#!/usr/bin/env node
// Visual QA for a rendered video: is any part of the picture empty or lifeless? (detail standard,
// docs/guide/styles/flat-space.md + style brief §0). Pixels only, one ffmpeg decode at low resolution: fast, no browser.
//
//   node tools/look/visual-qa.mjs <video.mp4> [--fps 2] [--empty-sec 2] [--still-sec 4] [--level 4] [--out report.md]
//
// Checks, on a 3 × 3 grid of the frame (each cell = 1/3 × 1/3):
//   EMPTY     a cell that stays one flat colour (no detail at all) for longer than --empty-sec
//   LIFELESS  stretches where fewer cells move than the detail level needs, for longer than --still-sec
//             (level 1: 0, 2: 1, 3: 2, 4–6: 3 moving cells of 9; story motion counts too)
//   FROZEN    the whole picture doesn't change for longer than --still-sec (complements qa.mjs freezedetect)
// It finds candidates for a human or Claude to look at; it can't see layout (overlapping labels) or meaning.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { die, parseArgs } from "../lib/lib.mjs";

const a = parseArgs();
const file = a._[0];
if (!file || !fs.existsSync(file)) die("usage: visual-qa.mjs <video.mp4> [--fps 2] [--empty-sec 2] [--still-sec 4] [--level 4] [--out report.md]");
const FPS = Number(a.fps ?? 2);
const W = 192;
const H = 108;
const EMPTY_SEC = Number(a["empty-sec"] ?? 2);
const STILL_SEC = Number(a["still-sec"] ?? 4);
const LEVEL = Number(a.level ?? 4);
const NEED = [0, 0, 1, 2, 3, 3, 3][LEVEL] ?? 3;

const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `fps=${FPS},scale=${W}:${H},format=gray`, "-f", "rawvideo", "pipe:1"], {
  maxBuffer: 1 << 30,
});
if (r.status !== 0) die(`ffmpeg failed: ${r.stderr}`);
const buf = r.stdout;
const N = Math.floor(buf.length / (W * H));
if (!N) die("no frames decoded");

const CW = W / 3;
const CH = H / 3;
const cellStats = (f) => {
  const out = [];
  for (let cy = 0; cy < 3; cy++)
    for (let cx = 0; cx < 3; cx++) {
      let s = 0;
      let s2 = 0;
      let n = 0;
      for (let y = Math.round(cy * CH); y < Math.round((cy + 1) * CH); y++)
        for (let x = Math.round(cx * CW); x < Math.round((cx + 1) * CW); x++) {
          const v = buf[f * W * H + y * W + x];
          s += v;
          s2 += v * v;
          n++;
        }
      const m = s / n;
      out.push({ mean: m, sd: Math.sqrt(Math.max(0, s2 / n - m * m)) });
    }
  return out;
};
const cellDiff = (f) => {
  const out = new Array(9).fill(0);
  for (let cy = 0; cy < 3; cy++)
    for (let cx = 0; cx < 3; cx++) {
      let d = 0;
      let n = 0;
      for (let y = Math.round(cy * CH); y < Math.round((cy + 1) * CH); y++)
        for (let x = Math.round(cx * CW); x < Math.round((cx + 1) * CW); x++) {
          d += Math.abs(buf[f * W * H + y * W + x] - buf[(f - 1) * W * H + y * W + x]);
          n++;
        }
      out[cy * 3 + cx] = d / n;
    }
  return out;
};

const SD_EMPTY = 2.2; // luma std-dev below this = one flat colour (stars, texture or edges push it above)
const MOVE = 0.35; // mean |Δluma| per pixel above this = something moves in the cell
const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const runs = (flags, minLen) => {
  const out = [];
  let st = -1;
  flags.forEach((on, i) => {
    if (on && st < 0) st = i;
    if ((!on || i === flags.length - 1) && st >= 0) {
      const end = on ? i + 1 : i;
      if ((end - st) / FPS > minLen) out.push([st / FPS, end / FPS]);
      st = -1;
    }
  });
  return out;
};

const emptyFlags = Array.from({ length: 9 }, () => []);
const lifeless = [];
const frozen = [];
const names = ["top-left", "top", "top-right", "left", "centre", "right", "bottom-left", "bottom", "bottom-right"];
for (let f = 0; f < N; f++) {
  const st = cellStats(f);
  st.forEach((c, i) => emptyFlags[i].push(c.sd < SD_EMPTY && c.mean > 3)); // ignore pure black (fades)
  if (f === 0) {
    lifeless.push(false);
    frozen.push(false);
    continue;
  }
  const d = cellDiff(f);
  const moving = d.filter((x) => x > MOVE).length;
  lifeless.push(moving < NEED);
  frozen.push(Math.max(...d) < 0.08);
}

const rows = [];
emptyFlags.forEach((fl, i) => runs(fl, EMPTY_SEC).forEach(([s, e]) => rows.push(["EMPTY", s, e, `${names[i]} third is one flat colour`])));
runs(lifeless, STILL_SEC).forEach(([s, e]) => rows.push(["LIFELESS", s, e, `fewer than ${NEED} of 9 regions move (detail level ${LEVEL})`]));
runs(frozen, STILL_SEC).forEach(([s, e]) => rows.push(["FROZEN", s, e, "the whole picture is still"]));
rows.sort((x, y) => x[1] - y[1]);

const report = [
  `# Visual QA — ${path.basename(file)}`,
  "",
  `${N} frames sampled at ${FPS} fps · detail level ${LEVEL} · ${rows.length} finding(s)`,
  "",
  "| kind | from | to | what |",
  "|---|---|---|---|",
  ...(rows.length ? rows.map(([k, s, e, w]) => `| ${k} | ${fmt(s)} | ${fmt(e)} | ${w} |`) : ["| ✔ | — | — | nothing empty, lifeless or frozen |"]),
  "",
].join("\n");
const out = a.out ? path.resolve(a.out) : file.replace(/\.[^.]+$/, "") + ".visual-qa.md";
fs.writeFileSync(out, report);
for (const [k, s, e, w] of rows.slice(0, 30)) console.log(`⚠ ${k} ${fmt(s)}–${fmt(e)} ${w}`);
console.log(`✔ visual QA: ${rows.length} finding(s) → ${out}`);
