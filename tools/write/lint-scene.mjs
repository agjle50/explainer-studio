#!/usr/bin/env node
// Check a video's scene files against its narration WITHOUT rendering: every cue phrase resolves the way the kit will
// resolve it, and every scene of the narration has a component. Catches the typo that otherwise surfaces as a crash
// (or a stills render) minutes later. Also flags kit pitfalls (tools/lib/cues.mjs scenePitfalls): EffectComposer or
// SplatMesh used directly instead of the kit's <Effects> / <Splats>.
//
//   es lint-scene                 every scene of the newest video (es fills in --project)
//   es lint-scene <scene>         one scene
//   options: --id V01 · --json
//
// Cues it reads (string literals only; template strings are counted as "dynamic" and skipped):
//   <t>.at("…") · <t>.span("…") · <t>.word("…", "…")   where <t> is a variable assigned from useScene()
//   helper(…) calls where the helper is defined as   const w = (a, b) => <t>.word(a, b)
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs } from "../lib/lib.mjs";
import { cuesIn, findSentence, findWord, pickVideo, sceneTimeline, scenePitfalls } from "../lib/cues.mjs";

const a = parseArgs();
if (!a.project) die("usage: es lint-scene [<scene>] [--id V01] [--project <studio>]");
const only = a._?.[0];
const v = pickVideo(a.project, { id: a.id, scene: only });
if (!v) die(only ? `no video in ${a.project} has a scene "${only}"` : `no video with a manifest.json in ${a.project}/src/videos`);
const tl = sceneTimeline(JSON.parse(fs.readFileSync(v.manifest, "utf8")), v);

const problems = [];
let checked = 0;
let dynamic = 0;
const ids = Object.keys(tl.scenes).filter((id) => !only || id === only);
for (const id of ids) {
  const file = v.sceneFiles[id];
  if (!file || !fs.existsSync(file)) {
    problems.push({ file: path.basename(file ?? "?"), line: 0, msg: `scene "${id}" has no component file (scene map)` });
    continue;
  }
  const src = fs.readFileSync(file, "utf8");
  for (const p of scenePitfalls(src)) problems.push({ file: path.basename(file), line: p.line, msg: p.msg });
  const { cues, dynamic: d } = cuesIn(src);
  dynamic += d;
  for (const c of cues) {
    checked++;
    const scene = tl.scenes[id];
    if (c.kind === "word") {
      const r = findWord(scene, c.args[0], c.args[1]);
      if (r.error) problems.push({ file: path.basename(file), line: c.line, msg: `word("${c.args.join('", "')}"): ${r.error}` });
    } else if (!findSentence(scene, c.args[0]))
      problems.push({ file: path.basename(file), line: c.line, msg: `${c.kind}("${c.args[0]}"): no sentence in "${id}" contains it` });
  }
}
for (const id of Object.keys(v.sceneFiles))
  if (!tl.scenes[id]) problems.push({ file: "scene map", line: 0, msg: `scene "${id}" is mapped but not in the narration` });

if (a.json) console.log(JSON.stringify({ video: v.id, scenes: ids.length, cues: checked, dynamic, problems }));
else {
  for (const p of problems) console.log(`✖ ${p.file}${p.line ? `:${p.line}` : ""}  ${p.msg}`);
  console.log(
    `${problems.length ? "✖" : "✔"} ${v.id}: ${ids.length} scene(s), ${checked} cues checked${dynamic ? `, ${dynamic} dynamic skipped` : ""}, ${problems.length} problem(s)`,
  );
}
process.exit(problems.length ? 1 : 0);
