#!/usr/bin/env node
// Animatic: one still per narration sentence, held for exactly as long as that sentence + its pause,
// with the real voice underneath (docs/guide/CRAFT.md §4). Review pacing, framing and "does the picture match
// the words" in minutes, before paying for a full animation render.
//
//   node animatic.mjs --project <studio> --comp V01 --manifest src/videos/V01/manifest.json \
//                     --narration public/narration/V01.wav [--lead 1.5] [--at 0.4] [--every 12] [--scale 0.33] \
//                     [--steps] [--out ../output/V01-animatic.mp4]
//
// How: ONE renderFrames call renders exactly the needed frames (one per sentence, at its `--at` point:
// 0 = first word, 1 = last word, 0.4 = while the key words are said) with pages reused — a renderStill per
// sentence re-initialised WebGL every time (~13 s each on V01). Muted (the narration is added at the end).
// --steps [--every 12]: instead, hold every Nth frame for N frames (a stepped preview that shows more motion).
import fs from "node:fs";
import path from "node:path";
import { abs, die, ensureDir, parseArgs, run } from "../lib/lib.mjs";
import { bundleProject, loadMachine, loadRenderer, progressPrinter, withBrowser } from "../lib/remotion.mjs";

const a = parseArgs();
if (!a.project || !a.comp || !a.manifest || !a.narration)
  die("usage: animatic.mjs --project <studio> --comp <id> --manifest <manifest.json> --narration <wav> [--lead 1.5] [--at 0.4] [--scale 0.33] [--out file]");
const project = abs(a.project);
const man = JSON.parse(fs.readFileSync(path.resolve(project, a.manifest), "utf8"));
const narration = path.resolve(project, a.narration);
const lead = Number(a.lead ?? 1.5);
const at = Number(a.at ?? 0.4);
const scale = Number(a.scale ?? 0.33);
const every = Math.max(1, Math.round(Number(a.every ?? 12))); // --steps only
const out = path.resolve(project, a.out ?? `../output/${a.comp}-animatic.mp4`);
const work = `${out}.parts`;
ensureDir(work);
const t0 = Date.now();

const machine = loadMachine();
const R = await loadRenderer(project);
console.log("▶ bundling once");
const bundle = bundleProject(project, path.join(work, "bundle"));

const shots = await withBrowser(R, machine, async (browser) => {
  const o = { puppeteerInstance: browser, chromiumOptions: { gl: machine.gl }, logLevel: "error" };
  const composition = await R.selectComposition({ serveUrl: bundle, id: a.comp, ...o });
  const fps = composition.fps;
  const total = composition.durationInFrames;
  const S = man.sentences;
  // which frames we need: one per sentence (at its --at point), or every Nth frame with --steps
  const plan = a.steps
    ? Array.from({ length: Math.ceil(total / every) }, (_, k) => ({ frame: k * every, dur: Math.min(every, total - k * every) / fps }))
    : S.map((s, i) => {
        const from = i === 0 ? 0 : s.start + lead;
        const to = i + 1 < S.length ? S[i + 1].start + lead : total / fps;
        return { frame: Math.min(total - 1, Math.round((s.start + lead + at * (s.end - s.start)) * fps)), dur: to - from };
      });
  const frames = [...new Set(plan.map((p) => p.frame))].sort((x, y) => x - y);
  const seqDir = path.join(work, "frames");
  const have = () =>
    fs.existsSync(seqDir)
      ? fs
          .readdirSync(seqDir)
          .filter((f) => f.endsWith(".jpeg"))
          .sort()
      : [];
  const listFile0 = path.join(work, "frames.json");
  const same = fs.existsSync(listFile0) && fs.readFileSync(listFile0, "utf8") === JSON.stringify(frames);
  if (!same || have().length !== frames.length) {
    fs.rmSync(seqDir, { recursive: true, force: true });
    ensureDir(seqDir);
    const print = progressPrinter("frames");
    // ONE renderFrames call over an explicit frame list: pages (WebGL, shaders, textures) are reused across
    // frames. Muted: the animatic brings its own narration track.
    await R.renderFrames({
      ...o,
      composition,
      serveUrl: bundle,
      outputDir: seqDir,
      frames,
      muted: true,
      imageFormat: "jpeg",
      jpegQuality: 85,
      scale,
      concurrency: machine.concurrency,
      inputProps: {},
      onStart: () => {},
      onFrameUpdate: (n) => print({ renderedFrames: n, encodedFrames: n, progress: n / frames.length }),
    });
    fs.writeFileSync(listFile0, JSON.stringify(frames));
  }
  const files = have().map((f) => path.join(seqDir, f)); // sorted file k ↔ sorted frame k (count verified)
  if (files.length !== frames.length) throw new Error(`expected ${frames.length} frames, got ${files.length}`);
  const fileOf = new Map(frames.map((f, k) => [f, files[k]]));
  return { fps, list: plan.map((p) => ({ file: fileOf.get(p.frame), dur: p.dur })) };
});

// concat demuxer: each still with its duration (the last entry repeated, as ffmpeg requires)
const listFile = path.join(work, "stills.txt");
const esc = (f) => f.replace(/\\/g, "/").replace(/'/g, "'\\''");
fs.writeFileSync(
  listFile,
  [...shots.list.flatMap((s) => [`file '${esc(s.file)}'`, `duration ${s.dur.toFixed(3)}`]), `file '${esc(shots.list.at(-1).file)}'`].join("\n"),
);
console.log("▶ assembling");
const delay = Math.round(lead * 1000);
run("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-f",
  "concat",
  "-safe",
  "0",
  "-i",
  listFile,
  "-i",
  narration,
  "-filter_complex",
  `[0:v]fps=${shots.fps},format=yuv420p[v];[1:a]adelay=${delay}|${delay}[a]`,
  "-map",
  "[v]",
  "-map",
  "[a]",
  "-c:v",
  "libx264",
  "-preset",
  "veryfast",
  "-crf",
  "26",
  "-colorspace",
  "bt709",
  "-color_primaries",
  "bt709",
  "-color_trc",
  "bt709",
  "-c:a",
  "aac",
  "-b:a",
  "128k",
  "-shortest",
  "-movflags",
  "+faststart",
  out,
]);
console.log(
  `✔ ${out}  (${shots.list.length} ${a.steps ? "steps" : "sentence stills"}, ${((Date.now() - t0) / 60000).toFixed(1)} min). Delete ${path.basename(work)} when done reviewing.`,
);
