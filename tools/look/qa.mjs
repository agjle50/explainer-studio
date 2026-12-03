#!/usr/bin/env node
// Render QA: checks a finished video against the delivery rules (docs/guide/CRAFT.md §9, §10, §13) and writes
// <video>.qa.md next to it. Exit code 1 if a hard rule fails.
//
//   node qa.mjs <video.mp4> [--lufs -14] [--tp -1] [--no-flash]
//
// Hard rules (FAIL): H.264 + yuv420p + BT.709 tags, AAC 48 kHz, loudness within ±1 LU of the target,
//   true peak ≤ ceiling + 0.1, ≤ 3 flashes in any 1 s (WCAG 2.3.1, per screen region).
// Info (WARN, a human decides): black stretches ≥ 1 s, frozen picture ≥ 4 s, silence ≥ 3 s.
//
// Flash check: the picture is averaged into a 4×4 grid (each cell ≈ 6 % of the frame); a flash is a pair of
// opposing luminance changes of ≥ 10 % of full scale where the darker state is below 80 %, counted per cell
// in every 1-second window. Red-flash analysis is not covered (use PEAT for broadcast-critical work).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs, run } from "../lib/lib.mjs";

const a = parseArgs();
const video = a._[0];
if (!video || !fs.existsSync(video)) die("usage: qa.mjs <video.mp4> [--lufs -14] [--tp -1] [--no-flash]");
const target = Number(a.lufs ?? -14);
const ceiling = Number(a.tp ?? -1);
const rows = [];
const add = (status, check, detail) => rows.push({ status, check, detail });

// ---- 1. container / streams
const probe = JSON.parse(run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", video], { capture: true }).stdout);
const v = probe.streams.find((s) => s.codec_type === "video");
const au = probe.streams.find((s) => s.codec_type === "audio");
const fps = v ? (([n, d]) => Number(n) / Number(d || 1))(String(v.r_frame_rate).split("/")) : 24; // "24/1" or "30000/1001"
const dur = Number(probe.format.duration);
if (!v) add("FAIL", "video stream", "missing");
else {
  add(v.codec_name === "h264" ? "ok" : "FAIL", "video codec", `${v.codec_name} ${v.profile ?? ""} ${v.width}×${v.height} @ ${fps} fps`);
  add(v.pix_fmt === "yuv420p" ? "ok" : "FAIL", "pixel format", `${v.pix_fmt} (${v.color_range ?? "?"} range)`);
  const tags = [v.color_space, v.color_primaries, v.color_transfer];
  add(tags.every((t) => t === "bt709") ? "ok" : "FAIL", "colour tags", tags.join(" / "));
}
if (!au) add("WARN", "audio stream", "none (silent video)");
else
  add(
    au.codec_name === "aac" && Number(au.sample_rate) === 48000 ? "ok" : "FAIL",
    "audio",
    `${au.codec_name} ${au.sample_rate} Hz ${au.channels} ch ${Math.round(Number(au.bit_rate ?? 0) / 1000)} kbps`,
  );

// ---- 2–4. ONE decode for everything: the video is split into black / freeze / 4×4-luma branches and the audio
// into loudness / silence branches inside a single ffmpeg run (3 video decodes + 2 audio passes before).
const G = 4;
const parts = [];
if (v)
  parts.push(
    `[0:v]split=3[vb][vf][vs];[vb]blackdetect=d=1:pic_th=0.98:pix_th=0.02,nullsink;[vf]freezedetect=n=0.0008:d=4,nullsink;[vs]scale=${G}:${G}:flags=area,format=gray[vo]`,
  );
if (au)
  parts.push(
    v
      ? "[0:a]asplit=2[a1][a2];[a1]ebur128=peak=true,anullsink;[a2]silencedetect=noise=-50dB:d=3,anullsink"
      : "[0:a]asplit=2[a1][a2];[a1]ebur128=peak=true,anullsink;[a2]silencedetect=noise=-50dB:d=3[ao]",
  );
const outArgs = v ? ["-map", "[vo]", "-f", "rawvideo", "pipe:1"] : ["-map", "[ao]", "-f", "null", "-"];
const one = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", video, "-filter_complex", parts.join(";"), ...outArgs], { maxBuffer: 1 << 30 });
if (one.status !== 0) die(`ffmpeg analysis failed: ${String(one.stderr).split("\n").slice(-3).join(" ")}`);
const log = String(one.stderr);
const raw = v ? one.stdout : Buffer.alloc(0);

if (au) {
  const I = Number((log.match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:\s)/) ?? [])[1]);
  const TP = Number((log.match(/Peak:\s+(-?[\d.]+) dBFS(?![\s\S]*Peak:)/) ?? [])[1]);
  const LRA = Number((log.match(/LRA:\s+(-?[\d.]+) LU(?![\s\S]*LRA:)/) ?? [])[1]);
  add(Math.abs(I - target) <= 1 ? "ok" : "FAIL", "integrated loudness", `${I} LUFS (target ${target} ± 1)`);
  add(TP <= ceiling + 0.1 ? "ok" : "FAIL", "true peak", `${TP} dBTP (ceiling ${ceiling})`);
  add("info", "loudness range", `${LRA} LU`);
  const sil = [...log.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_duration: ([\d.]+)/g)];
  add(sil.length ? "WARN" : "ok", "silence ≥ 3 s", sil.length ? sil.map((m) => `${fmt(+m[1])} (${(+m[2]).toFixed(1)} s)`).join(", ") : "none");
}

if (v) {
  const blk = [...log.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)];
  add(blk.length ? "WARN" : "ok", "black ≥ 1 s", blk.length ? blk.map((m) => `${fmt(+m[1])}–${fmt(+m[2])}`).join(", ") : "none");
  const frz = [...log.matchAll(/freeze_start: ([\d.]+)[\s\S]*?freeze_duration: ([\d.]+)/g)];
  add(frz.length ? "WARN" : "ok", "frozen ≥ 4 s", frz.length ? frz.map((m) => `${fmt(+m[1])} (${(+m[2]).toFixed(1)} s)`).join(", ") : "none");
}

// ---- flashes (WCAG 2.3.1), from the 4×4 luma branch above
if (!a["no-flash"] && v) {
  const n = Math.floor(raw.length / (G * G));
  let worst = { count: 0, t: 0, cell: 0 };
  for (let c = 0; c < G * G; c++) {
    const lum = Array.from({ length: n }, (_, i) => raw[i * G * G + c] / 255);
    // transitions: extrema-to-extrema changes of ≥ 0.1 with the darker side < 0.8
    const trans = [];
    let ref = lum[0],
      dir = 0;
    for (let i = 1; i < n; i++) {
      const d = lum[i] - ref;
      if (Math.abs(d) >= 0.1 && Math.min(lum[i], ref) < 0.8) {
        const nd = Math.sign(d);
        if (nd !== dir) trans.push(i);
        dir = nd;
        ref = lum[i];
      } else if ((dir > 0 && lum[i] > ref) || (dir < 0 && lum[i] < ref)) ref = lum[i];
    }
    // a flash = two opposing transitions; count flashes in every 1 s window
    const flashes = trans.filter((_, k) => k % 2 === 1);
    for (let k = 0, j = 0; k < flashes.length; k++) {
      while (flashes[k] - flashes[j] >= fps) j++;
      if (k - j + 1 > worst.count) worst = { count: k - j + 1, t: flashes[j] / fps, cell: c };
    }
  }
  add(
    worst.count <= 3 ? "ok" : "FAIL",
    "flashes per second (WCAG 2.3.1)",
    worst.count ? `max ${worst.count} in 1 s at ${fmt(worst.t)} (grid cell ${worst.cell})` : "none",
  );
}

function fmt(t) {
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
}

const fails = rows.filter((r) => r.status === "FAIL").length;
const md = [
  `# QA — ${path.basename(video)}`,
  "",
  `${(dur / 60).toFixed(2)} min · ${fails ? `**${fails} FAIL**` : "all hard rules pass"}`,
  "",
  "| | check | result |",
  "|---|---|---|",
  ...rows.map((r) => `| ${r.status} | ${r.check} | ${r.detail} |`),
  "",
].join("\n");
fs.writeFileSync(`${video}.qa.md`, md);
for (const r of rows) console.log(`${r.status === "ok" ? "✔" : r.status === "FAIL" ? "✖" : r.status === "WARN" ? "⚠" : "·"} ${r.check}: ${r.detail}`);
console.log(`→ ${video}.qa.md`);
if (fails) process.exit(1);
