#!/usr/bin/env node
// Bring a voiced video's audio into the Remotion project:
//   <tts-out>/narration.wav → <studio>/public/narration/<id>.wav
//   <tts-out>/manifest.json → <studio>/src/videos/<id>/manifest.json   (import it, feed makeTimeline)
//   optional --music <file> → <studio>/public/music/<id>.<ext>
//
//   node sync-narration.mjs --project <studio> --id V01 --from ../audio/V01 [--music ../audio/V01-music.wav]
import fs from "node:fs";
import path from "node:path";
import { abs, die, ensureDir, parseArgs } from "../lib/lib.mjs";

const a = parseArgs();
if (!a.project || !a.id || !a.from) die("usage: sync-narration.mjs --project <studio> --id <V01> --from <tts-out-dir> [--music <file>]");
const studio = abs(a.project);
const from = path.resolve(studio, a.from);
for (const f of ["narration.wav", "manifest.json"]) if (!fs.existsSync(path.join(from, f))) die(`${from} has no ${f} — run audio/tts.py first`);

ensureDir(path.join(studio, "public", "narration"));
fs.copyFileSync(path.join(from, "narration.wav"), path.join(studio, "public", "narration", `${a.id}.wav`));
ensureDir(path.join(studio, "src", "videos", a.id));
fs.copyFileSync(path.join(from, "manifest.json"), path.join(studio, "src", "videos", a.id, "manifest.json"));
if (fs.existsSync(path.join(from, "narration.srt"))) {
  ensureDir(path.join(studio, "..", "output"));
  fs.copyFileSync(path.join(from, "narration.srt"), path.join(studio, "..", "output", `${a.id}.srt`));
}
if (a.music) {
  const m = path.resolve(studio, a.music);
  ensureDir(path.join(studio, "public", "music"));
  fs.copyFileSync(m, path.join(studio, "public", "music", `${a.id}${path.extname(m)}`));
}
const man = JSON.parse(fs.readFileSync(path.join(from, "manifest.json"), "utf8"));
console.log(`✔ ${a.id}: ${(man.duration / 60).toFixed(2)} min, ${Object.keys(man.scenes).length} scenes, ${man.sentences.length} sentences synced`);
console.log(`  narration → public/narration/${a.id}.wav · manifest → src/videos/${a.id}/manifest.json · srt → output/${a.id}.srt`);
