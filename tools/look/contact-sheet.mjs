#!/usr/bin/env node
// Grid of evenly spaced frames from a rendered video — for reviewing a finished render.
//
//   node contact-sheet.mjs <video.mp4> <out.png> [--count 12] [--cols 3] [--width 640]
import { die, parseArgs, run } from "../lib/lib.mjs";

const a = parseArgs();
const [video, out] = a._;
if (!video || !out) die("usage: contact-sheet.mjs <video> <out.png> [--count 12] [--cols 3] [--width 640]");
const count = Number(a.count ?? 12);
const cols = Number(a.cols ?? 3);
const width = Number(a.width ?? 640);

const r = run("ffprobe", ["-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", video], {
  capture: true,
});
const total = Number(r.stdout.trim());
const picks = Array.from({ length: count }, (_, i) => Math.round(((i + 0.5) * total) / count));
const select = picks.map((n) => `eq(n\\,${n})`).join("+");
const rows = Math.ceil(count / cols);
run("ffmpeg", ["-v", "error", "-y", "-i", video, "-vf", `select='${select}',scale=${width}:-1,tile=${cols}x${rows}`, "-frames:v", "1", out]);
console.log(`✔ ${out}  (frames ${picks.join(", ")} of ${total})`);
