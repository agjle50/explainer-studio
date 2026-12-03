#!/usr/bin/env node
// Render selected frames as PNGs, optionally tiled into one review sheet. One bundle + one browser per call.
//
//   node stills.mjs --project <studioDir> --comp V01 --frames 10,240,900 --sheet review.png [--cols 2] [--width 960]
//   node stills.mjs --project <studioDir> --comps A:30,B:60,C:90 --sheet styles.png        (several comps, one sheet)
//   node stills.mjs --project <studioDir> --comp Gallery --frames 0,1,2 --out-dir previews --names Laptop,Router,Plug
//   --scale 0.5 for quick looks · --keep keeps the single PNGs next to the sheet
//   node stills.mjs --project <studioDir> --comp V01 --cues <manifest.json> [--lead 0.8] [--at 0.6] [--max 24] [--scene id] --sheet s.png
//     frames picked from the narration: one per sentence, `at` of the way through it (0..1), evenly thinned to --max;
//     --lead = the timeline's lead-in seconds (makeTimeline lead), --fps (24)
//
// Use this to LOOK at work before rendering a whole video (Claude reviews frames, not motion).
import fs from "node:fs";
import path from "node:path";
import { abs, die, ensureDir, parseArgs, run } from "../lib/lib.mjs";
import { bundleProject, loadMachine, loadRenderer, withBrowser } from "../lib/remotion.mjs";

const a = parseArgs();
if (!a.project || !((a.comp && (a.frames || a.cues)) || a.comps))
  die(
    "usage: stills.mjs --project <dir> (--comp <id> (--frames 1,2,3 | --cues manifest.json) | --comps A:10,B:20) (--sheet out.png | --out-dir dir [--names a,b,c]) [--scale 0.5]",
  );
const project = abs(a.project);
if (a.cues) {
  // one frame per sentence, from the voice manifest (no hand-picked frame numbers)
  const m = JSON.parse(fs.readFileSync(abs(a.cues), "utf8"));
  const fps = Number(a.fps ?? 24);
  const lead = Number(a.lead ?? 0.8);
  const at = Number(a.at ?? 0.6);
  let fr = m.sentences.filter((s) => !a.scene || s.scene === a.scene).map((s) => Math.round((lead + s.start + at * (s.end - s.start)) * fps));
  const max = Number(a.max ?? 24);
  if (fr.length > max) fr = Array.from({ length: max }, (_, i) => fr[Math.round((i * (fr.length - 1)) / (max - 1))]);
  a.frames = fr.join(",");
  console.log(`▶ ${fr.length} cue frames from ${path.basename(String(a.cues))}${a.scene ? ` (scene ${a.scene})` : ""}`);
}
/** [comp, frame] pairs */
const jobs = a.comps
  ? String(a.comps)
      .split(",")
      .map((x) => {
        const [c, f] = x.trim().split(":");
        return [c, Number(f ?? 0)];
      })
  : String(a.frames)
      .split(",")
      .map((f) => [a.comp, Number(f.trim())]);
const names = a.names ? String(a.names).split(",") : null;
const outDir = a["out-dir"] ? path.resolve(project, a["out-dir"]) : path.join(project, "..", "output", "stills");
ensureDir(outDir);

const t0 = Date.now();
const machine = loadMachine();
const R = await loadRenderer(project);
const bundleDir = path.join(project, "..", "output", ".stills-bundle");
bundleProject(project, bundleDir);

const files = await withBrowser(R, machine, async (browser) => {
  const comps = new Map();
  const out = [];
  for (const [i, [id, frame]] of jobs.entries()) {
    if (!comps.has(id))
      comps.set(id, await R.selectComposition({ serveUrl: bundleDir, id, puppeteerInstance: browser, chromiumOptions: { gl: machine.gl }, logLevel: "error" }));
    const composition = comps.get(id);
    if (frame >= composition.durationInFrames) die(`${id} has ${composition.durationInFrames} frames; frame ${frame} is out of range`);
    const file = path.join(outDir, `${names?.[i] ?? `${id}-f${frame}`}.png`);
    await R.renderStill({
      composition,
      serveUrl: bundleDir,
      output: file,
      frame,
      imageFormat: "png",
      scale: Number(a.scale ?? 1),
      puppeteerInstance: browser,
      chromiumOptions: { gl: machine.gl },
      logLevel: "error",
    });
    console.log(`  ✓ ${file}`);
    out.push(file);
  }
  return out;
});
// the bundle stays in output/.stills-bundle: the next run reuses it when nothing changed (bundleProject fingerprint)

if (a.sheet) {
  const cols = Number(a.cols ?? 2);
  const w = Number(a.width ?? 960);
  const rows = Math.ceil(files.length / cols);
  const sheet = path.resolve(project, a.sheet);
  ensureDir(path.dirname(sheet));
  const inputs = files.flatMap((f) => ["-i", f]);
  const scaled = files.map((_, i) => `[${i}]scale=${w}:-1[s${i}]`).join(";");
  const layout = files
    .map(
      (_, i) =>
        `${i % cols === 0 ? "0" : Array.from({ length: i % cols }, () => "w0").join("+")}_${Math.floor(i / cols) === 0 ? "0" : Array.from({ length: Math.floor(i / cols) }, () => "h0").join("+")}`,
    )
    .join("|");
  const filter =
    files.length === 1 ? `[0]scale=${w}:-1` : `${scaled};${files.map((_, i) => `[s${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout}:fill=black`;
  run("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", filter, "-frames:v", "1", sheet]);
  console.log(`✔ sheet ${sheet} (${cols}×${rows})`);
  if (!a.keep) files.forEach((f) => fs.rmSync(f, { force: true }));
}
console.log(`  ${((Date.now() - t0) / 1000).toFixed(0)} s total`);
