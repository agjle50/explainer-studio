#!/usr/bin/env node
// One command from "voice is ready" to "preview on the user's phone": run it in the background and wait once.
// Ask the user first which preview they want (docs/guide/WORKFLOW.md "Previews"): pictures of the scenes, a video, or both;
// after a change: pictures of the changed scene, a clip of it, or the full video again.
//
//   node tools/render/preview.mjs --project <studio> --comp V01 [--id V01 --from <tts-out> [--music <wav>]]
//                          [--cues <manifest.json>] [--level 4] [--assets sfx,textures] [--fresh]
//                          [--only sheet|video]                      pictures only, or video only (default: both)
//                          [--scene <id> [--scene-map <file>]]       just one scene (sheet of its cues and/or a clip)
//                          [--at 0:20-0:35]                          just this stretch of the video (clip)
//
// Steps (each skipped when it has nothing to do):
//   1. sync-narration   (--id + --from)          narration wav + manifest into the project
//   2. sync-assets      (--assets, default sfx,textures)
//   3. contact sheet    stills at the narration cues (manifest: --cues, else src/videos/<id>/manifest.json)
//   4. render           540p preview (render.mjs --preview: chunked, resumable; --fresh starts over)
//   5. visual QA        empty / lifeless / frozen regions against the detail level (visual-qa.mjs)
//   6. phone copy       360p, small enough to send
// Output: <project>/../output/preview/<comp>[-<scene or range>]-{sheet.png, preview.mp4, preview.visual-qa.md, phone.mp4}
// A scene's time = its narration start/end + the timeline's lead-in (read from the makeTimeline call in --scene-map,
// or the composition folder's files when not given).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startJob } from "./jobs.mjs";
import { abs, die, ensureDir, parseArgs, run } from "../lib/lib.mjs";
import { toolPath } from "../lib/paths.mjs";

const a = parseArgs();
if (!a.project || !a.comp)
  die(
    "usage: preview.mjs --project <studio> --comp <id> [--id V01 --from <tts-out>] [--cues manifest.json] [--only sheet|video] [--scene <id> | --at 0:20-0:35] [--fresh]",
  );
const project = abs(a.project);
const comp = String(a.comp);
const only = a.only ? String(a.only) : null;
if (only && !["sheet", "video"].includes(only)) die("--only must be sheet or video");
const out = path.join(project, "..", "output", "preview");
ensureDir(out);
const node = (tool, args) => run("node", [toolPath(tool), ...args]);
const t0 = Date.now();
// live progress for the job panel (tools/render/jobs.mjs): render.mjs joins this entry and fills in chunks + ETA
const STEP_NAMES = { 1: "sync narration", 2: "sync assets", 3: "sheet", 4: "render", 5: "visual QA", 6: "phone copy" };
const job = startJob({
  name: `${comp}${a.scene ? ` ${a.scene}` : a.at ? " clip" : ""} preview`,
  project: path.basename(path.resolve(project, "..")),
  steps: 6,
});
const step = (n, what) => {
  console.log(`\n▶ ${n}/6 ${what}`);
  job.update({ step: STEP_NAMES[n], stepIndex: n, percent: null, detail: null, etaSec: null });
};

if (a.id && a.from) {
  step(1, "sync narration");
  node("sync-narration.mjs", ["--project", project, "--id", String(a.id), "--from", abs(a.from), ...(a.music ? ["--music", abs(a.music)] : [])]);
}
step(2, "sync assets");
node("sync-assets.mjs", ["--project", project, "--include", String(a.assets ?? "sfx,textures")]);

const cues = a.cues ? abs(a.cues) : a.id ? path.join(project, "src", "videos", String(a.id), "manifest.json") : null;

// the timeline's lead-in (video time = narration time + lead): from the makeTimeline call in --scene-map or next to
// the manifest. Used for scene clips and so the contact sheet's cue stills land on the right frames.
const lead = (() => {
  if (!cues || !fs.existsSync(cues)) return null;
  const mapFiles = a["scene-map"] ? [abs(a["scene-map"])] : fs.readdirSync(path.dirname(cues)).map((f) => path.join(path.dirname(cues), f));
  for (const f of mapFiles.filter((f) => /\.(tsx?|jsx?)$/.test(f))) {
    const hit = fs.readFileSync(f, "utf8").match(/makeTimeline\([\s\S]*?lead:\s*([\d.]+)/);
    if (hit) return Number(hit[1]);
  }
  return null;
})();

// a clip: one scene (from the manifest + the lead-in) or an explicit time range
let at = a.at ? String(a.at) : null;
let label = a.at ? `t${String(a.at).replace(/[:]/g, ".")}` : null;
if (a.scene) {
  if (!cues || !fs.existsSync(cues)) die("--scene needs the narration manifest (--cues or --id)");
  const m = JSON.parse(fs.readFileSync(cues, "utf8"));
  const sc = m.scenes?.[String(a.scene)];
  if (!sc) die(`no scene "${a.scene}" in ${cues} (scenes: ${Object.keys(m.scenes ?? {}).join(", ")})`);
  if (lead === null) console.log("  · no makeTimeline lead found: assuming 0 (pass --scene-map <file> to be exact)");
  at = `${(sc.start + (lead ?? 0)).toFixed(2)}-${(sc.end + (lead ?? 0)).toFixed(2)}`;
  label = String(a.scene);
  console.log(`  scene ${a.scene}: ${at} s of the video (lead ${lead ?? 0} s)`);
}
const base = label ? `${comp}-${label}` : comp;

const sheet = path.join(out, `${base}-sheet.png`);
if (only !== "video" && cues && fs.existsSync(cues)) {
  step(3, `contact sheet at the narration cues${a.scene ? ` (scene ${a.scene})` : ""}`);
  node("stills.mjs", [
    "--project",
    project,
    "--comp",
    comp,
    "--cues",
    cues,
    ...(lead !== null ? ["--lead", String(lead)] : []),
    ...(a.scene ? ["--scene", String(a.scene)] : []),
    "--max",
    "18",
    "--cols",
    "3",
    "--width",
    "640",
    "--sheet",
    sheet,
  ]);
} else console.log(`\n· 3/6 contact sheet skipped (${only === "video" ? "--only video" : "no manifest: pass --cues or --id"})`);

const video = path.join(out, `${base}-preview.mp4`);
const phone = path.join(out, `${base}-phone.mp4`);
if (only !== "sheet") {
  step(4, `render 540p preview${at ? ` (${at} s)` : ""}`);
  if (a.fresh) fs.rmSync(`${video}.parts`, { recursive: true, force: true });
  node("render.mjs", ["--project", project, "--comp", comp, "--out", video, "--preview", ...(at ? ["--at", at] : [])]);

  step(5, "visual QA");
  node("visual-qa.mjs", [video, "--level", String(a.level ?? 4)]);

  step(6, "phone copy");
  run("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-i",
    video,
    "-vf",
    "scale=640:-2",
    "-c:v",
    "libx264",
    "-crf",
    "27",
    "-preset",
    "veryfast",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    phone,
  ]);
} else console.log("\n· 4–6/6 video skipped (--only sheet)");

// keep the project's one-page session summary current
if (fs.existsSync(path.join(project, "..", "STATUS.md"))) node("context-pack.mjs", ["--project", path.join(project, "..")]);
const mb = (f) => (fs.existsSync(f) ? `${(fs.statSync(f).size / 1048576).toFixed(1)} MB` : "—");
const has = (f) => (fs.existsSync(f) ? f : "—");
console.log(`\n✔ preview ready in ${((Date.now() - t0) / 60000).toFixed(1)} min
  sheet   ${has(sheet)}
  video   ${only === "sheet" ? "—" : `${video} (${mb(video)})`}
  QA      ${only === "sheet" ? "—" : video.replace(/\.mp4$/, ".visual-qa.md")}
  phone   ${only === "sheet" ? "—" : `${phone} (${mb(phone)})`}`);
