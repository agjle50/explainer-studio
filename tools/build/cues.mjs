#!/usr/bin/env node
// A scene's narration with the frames the kit will use, in a few lines (instead of reading manifest.json).
//
//   es cues                         every scene of the newest video: frames, length, sentence count
//   es cues <scene> [--words]       that scene's sentences: index, scene-relative frame (what t.at returns), time
//                                   in the narration, text; --words adds each word's frame (what t.word returns)
//   options: --project <studio> (es fills it in) · --id V01 (pick the video) · --json
import fs from "node:fs";
import { die, parseArgs } from "../lib/lib.mjs";
import { pickVideo, sceneTimeline } from "../lib/cues.mjs";

const a = parseArgs();
if (!a.project) die("usage: es cues [<scene>] [--words] [--id V01] [--project <studio>]");
const scene = a._?.[0];
const v = pickVideo(a.project, { id: a.id, scene });
if (!v) die(scene ? `no video in ${a.project} has a scene "${scene}"` : `no video with a manifest.json in ${a.project}/src/videos`);
const tl = sceneTimeline(JSON.parse(fs.readFileSync(v.manifest, "utf8")), v);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

if (!scene) {
  if (a.json) console.log(JSON.stringify(Object.values(tl.scenes).map(({ id, from, dur, sentences }) => ({ id, from, dur, sentences: sentences.length }))));
  else {
    console.log(`${v.id}: ${tl.durationInFrames} frames @ ${tl.fps} fps, lead ${tl.lead} s`);
    for (const s of Object.values(tl.scenes))
      console.log(
        `  ${s.id.padEnd(14)} from ${String(s.from).padStart(6)}  ${String(s.dur).padStart(5)} frames (${(s.dur / tl.fps).toFixed(0)} s)  ${s.sentences.length} sentences`,
      );
  }
  process.exit(0);
}
const s = tl.scenes[scene];
if (a.json) {
  console.log(JSON.stringify({ video: v.id, ...s, sentences: s.sentences.map(({ n, ...x }) => x) }));
  process.exit(0);
}
console.log(
  `${v.id} · ${scene}: from frame ${s.from}, ${s.dur} frames (${(s.dur / tl.fps).toFixed(0)} s), ${s.sentences.length} sentences. Frames are scene-relative (t.at / t.word).`,
);
s.sentences.forEach((x, i) => {
  console.log(`${String(i).padStart(3)} f${String(x.from).padEnd(5)} ${mmss(x.start)}  ${x.text.length > 110 ? `${x.text.slice(0, 107)}…` : x.text}`);
  if (a.words && x.words.length) console.log(`       ${x.words.map((w) => `${w.w.replace(/^["“]+|["”.,!?;:]+$/g, "")}@${w.from}`).join(" ")}`);
});
