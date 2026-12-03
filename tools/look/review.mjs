#!/usr/bin/env node
// Turn the user's timestamped notes into exactly the frames they mean, straight from a rendered video (ffmpeg, no
// re-render): one small labelled contact sheet Claude reads instead of guessing or rendering scenes again.
//
//   node tools/look/review.mjs --video output/preview/V01-ColdOpen-preview.mp4 --at "0:23, 0:56-1:00, 1:49"
//                         [--out review.png] [--width 640] [--per-range 3]
//
// A single time gives one frame; a range a-b gives --per-range frames across it. Times: s, m:ss or h:mm:ss.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abs, die, parseArgs, run } from "../lib/lib.mjs";

const a = parseArgs();
if (!a.video || !a.at) die('usage: review.mjs --video <file.mp4> --at "0:23, 0:56-1:00" [--out review.png] [--width 640]');
const video = abs(a.video);
if (!fs.existsSync(video)) die(`no video ${video}`);
const W = Number(a.width ?? 640);
const per = Number(a["per-range"] ?? 3);
const sec = (s) => s.split(":").reduce((acc, x) => acc * 60 + Number(x), 0);
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
const times = [];
for (const part of String(a.at)
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean)) {
  const [x, y] = part.split("-").map((s) => sec(s.trim()));
  if (Number.isNaN(x) || (y !== undefined && Number.isNaN(y))) die(`can't read time "${part}"`);
  if (y === undefined) times.push(x);
  else for (let i = 0; i < per; i++) times.push(x + ((y - x) * i) / Math.max(1, per - 1));
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "review-"));
// a system font for the time labels (without one, ffmpeg's lookup warns about fontconfig on Windows)
const font = ["C:/Windows/Fonts/arial.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].find((p) =>
  fs.existsSync(p),
);
const fontArg = font ? `fontfile='${font.replace(":", "\\:")}':` : "";
const frames = times.map((t, i) => {
  const f = path.join(tmp, `${String(i).padStart(3, "0")}.png`);
  // label each frame with its time (colons escaped for the filter syntax)
  run("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-ss",
    String(t),
    "-i",
    video,
    "-frames:v",
    "1",
    "-vf",
    `scale=${W}:-2,drawtext=${fontArg}text='${fmt(t).replace(":", "\\:")}':x=12:y=12:fontsize=${Math.round(W / 22)}:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6`,
    f,
  ]);
  return f;
});
const cols = Math.min(3, frames.length);
const outFile = abs(a.out ?? path.join(path.dirname(video), `${path.basename(video, path.extname(video))}-review.png`));
const inputs = frames.flatMap((f) => ["-i", f]);
const rows = Math.ceil(frames.length / cols);
const layout = frames
  .map(
    (_, i) =>
      `${i % cols === 0 ? "0" : Array.from({ length: i % cols }, (_, k) => `w${k}`).join("+")}_${Math.floor(i / cols) === 0 ? "0" : Array.from({ length: Math.floor(i / cols) }, (_, k) => `h${k * cols}`).join("+")}`,
  )
  .join("|");
if (frames.length === 1) fs.copyFileSync(frames[0], outFile);
else run("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", `xstack=inputs=${frames.length}:layout=${layout}:fill=black`, outFile]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`✔ ${outFile} (${frames.length} frame(s), ${cols}×${rows})`);
