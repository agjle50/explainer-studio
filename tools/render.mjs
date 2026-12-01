#!/usr/bin/env node
// Chunked, resumable render of a long composition (Remotion Node API: one bundle, one browser).
//
//   node render.mjs --project <studioDir> --comp V01 --out ../output/V01.mp4 --final
//   node render.mjs --project <studioDir> --comp V01 --out ../output/V01-preview.mp4 --preview
//
// Presets (any single option below overrides its preset value):
//   --final     CRF 16, x264 "slow", JPEG frames q95, loudness −14 LUFS two-pass   (deliverable)
//   --preview   scale 0.5 (540p), CRF 23, x264 "veryfast", JPEG q80, no loudnorm   (review copy)
//   (neither)   CRF 16, x264 "medium", JPEG q90
// Options: --chunk 1440  --crf N  --x264-preset P  --jpeg-quality Q  --scale S  --concurrency N
//          --loudnorm -14 (LUFS)  --no-audio  --keep-bundle (reuse <out>.parts/bundle: only if code is unchanged)
//          --frames A-B  render only that range (e.g. to re-check one scene); --at 0:20-0:35 the same in video time
//          --qa          run tools/qa.mjs on the result (always on with --final)
//          --scenes <manifest.json> --scene-map <scenes.ts | composition file> [--lead 0.8] [--outro 2.5] [--crossfade 10]
//                        scene-aware cache: chunks cut at scene boundaries, each fingerprinted with only the code
//                        that can change its pixels (tools/scene-deps.mjs) → editing one scene re-renders just that
//                        scene (+ the next scene's cross-fade). lead/outro default to the values in --scene-map's
//                        makeTimeline call when found there.
//
// 1. Renders muted video chunks of N frames into <out>.parts/ (skips chunks already rendered + valid)
// 2. Renders the audio track in chunks of the same size (skips chunks already rendered + valid) and joins them
//    losslessly; with loudnorm: two-pass linear normalisation, verified
// 3. Joins video chunks losslessly (concat demuxer), muxes AAC 48 kHz, tags BT.709, +faststart
// A crash or reboot only loses the chunk in progress, video OR audio: re-run the same command to resume.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { abs, die, ensureDir, ffprobeFrames, parseArgs, run } from "./lib.mjs";
import { ROOT, baseRenderOptions, bundleProject, loadMachine, loadRenderer, progressPrinter, withBrowser } from "./remotion.mjs";
import { scenePlan } from "./scene-deps.mjs";
import { audioChunkPlan, audioChunkSeconds, audioDurationMatches, audioFingerprint, audioIsStale } from "./audio-chunks.mjs";
import { startJob } from "./jobs.mjs";

const a = parseArgs();
if (!a.project || !a.comp || !a.out)
  die(
    "usage: render.mjs --project <studioDir> --comp <id> --out <file.mp4> [--final | --preview] [--chunk 1440] [--crf 16] [--scale 0.5] [--loudnorm -14] [--no-audio]",
  );

const PRESET = a.final
  ? { crf: 16, x264: "slow", jpeg: 95, scale: 1, loudnorm: -14 }
  : a.preview
    ? { crf: 23, x264: "veryfast", jpeg: 80, scale: 0.5, loudnorm: null }
    : { crf: 16, x264: "medium", jpeg: 90, scale: 1, loudnorm: null };
const opt = {
  crf: Number(a.crf ?? PRESET.crf),
  x264: String(a["x264-preset"] ?? PRESET.x264),
  jpeg: Number(a["jpeg-quality"] ?? PRESET.jpeg),
  scale: Number(a.scale ?? PRESET.scale),
  loudnorm: a.loudnorm !== undefined ? Number(a.loudnorm) : PRESET.loudnorm,
  chunk: Number(a.chunk ?? 1440), // 1 min @ 24 fps: each extra chunk costs ~2.7 s of page warm-up (measured), resume loses ≤ 1 chunk
};

const project = abs(a.project);
const out = path.resolve(project, a.out);
const parts = `${out}.parts`;
ensureDir(parts);
const machine = loadMachine();
const concurrency = Number(a.concurrency ?? machine.concurrency);
console.log(`▶ machine: concurrency ${concurrency}, gl ${machine.gl}  (${machine._source ?? "machine.json"})`);
console.log(
  `▶ settings: CRF ${opt.crf}, x264 ${opt.x264}, JPEG q${opt.jpeg}, scale ${opt.scale}${opt.loudnorm != null ? `, loudnorm ${opt.loudnorm} LUFS` : ""}`,
);

// live progress for the job panel (tools/jobs.mjs); under preview/queue this joins their entry
const job = startJob({ name: `${a.comp} render`, project: path.basename(path.resolve(project, "..")) });
job.update({ step: "render", detail: "bundling", percent: 0 });
const R = await loadRenderer(project);
console.log("▶ bundling once");
const bundle = bundleProject(project, path.join(parts, "bundle"), { reuse: !!a["keep-bundle"] });
const wantAudio = !a["no-audio"];
const wav = path.join(parts, "audio.wav");
const t0 = Date.now();
const list = [];

await withBrowser(R, machine, async (browser) => {
  const base = baseRenderOptions(machine, browser);
  const composition = await R.selectComposition({
    serveUrl: bundle,
    id: a.comp,
    puppeteerInstance: browser,
    chromiumOptions: base.chromiumOptions,
    logLevel: "error",
  });
  const c = composition;
  console.log(`  ${a.comp}: ${c.durationInFrames} frames @ ${c.fps} fps (${(c.durationInFrames / c.fps / 60).toFixed(1)} min), ${c.width}x${c.height}`);

  // --at "0:20-0:35" (seconds, m:ss or h:mm:ss; video time) is converted with the composition's own fps
  const toSec = (s) =>
    String(s)
      .trim()
      .split(":")
      .reduce((acc, x) => acc * 60 + Number(x), 0);
  const atRange = a.at
    ? String(a.at)
        .split("-")
        .map((t) => Math.round(toSec(t) * c.fps))
    : null;
  const [F0, F1] = atRange
    ? [Math.max(0, atRange[0]), Math.min(c.durationInFrames - 1, atRange[1])]
    : a.frames
      ? String(a.frames).split("-").map(Number)
      : [0, c.durationInFrames - 1];
  // throw (not die) inside the callback so withBrowser's finally still closes Chrome
  if (!(F0 >= 0 && F1 < c.durationInFrames && F0 <= F1)) throw new Error(`--frames must be within 0-${c.durationInFrames - 1}`);

  // Resume only what THIS exact render produced: same code (bundle hash), range, chunking and quality.
  // Otherwise an edited scene or a --preview→--final switch would silently reuse stale chunks.
  const code = crypto.createHash("sha1");
  for (const f of fs
    .readdirSync(bundle)
    .filter((x) => x.endsWith(".js"))
    .sort())
    code.update(fs.readFileSync(path.join(bundle, f)));
  const codeHash = code.digest("hex");
  const fingerprint = JSON.stringify({
    comp: a.comp,
    F0,
    F1,
    chunk: opt.chunk,
    crf: opt.crf,
    x264: opt.x264,
    jpeg: opt.jpeg,
    scale: opt.scale,
    code: codeHash,
  });
  // the chunk plan: fixed-size chunks + one fingerprint for everything (default), or scene-aware chunks that each
  // carry their own fingerprint (--scenes), so unchanged scenes are reused after an edit
  let plan;
  if (a.scenes) {
    if (!a["scene-map"]) throw new Error("--scenes needs --scene-map <scenes.ts | composition file>");
    const mapFile = path.resolve(project, a["scene-map"]);
    // lead/outro come from the makeTimeline(...) call: in the map file itself, or in a sibling file (scene-stubs puts
    // the mapping in scenes.ts and the timeline in <id>.tsx)
    const dir = path.dirname(mapFile);
    const mapSrc =
      [mapFile, ...fs.readdirSync(dir).map((f) => path.join(dir, f))]
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => fs.readFileSync(f, "utf8"))
        .find((s) => s.includes("makeTimeline(")) ?? fs.readFileSync(mapFile, "utf8");
    const num = (k, d) => Number(a[k] ?? (mapSrc.match(new RegExp(`${k}:\\s*([\\d.]+)`)) ?? [])[1] ?? d);
    const settings = { comp: a.comp, crf: opt.crf, x264: opt.x264, jpeg: opt.jpeg, scale: opt.scale };
    const lead = num("lead", 1.5);
    const outro = num("outro", 4);
    const manifestFile = path.resolve(project, a.scenes);
    // exact boundaries only if the timing we read reproduces the composition's real length frame for frame
    const man = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
    const exact = Math.round((man.duration + lead) * c.fps) + Math.round(outro * c.fps) === c.durationInFrames;
    if (!exact) console.log("  ⚠ scene timing not confirmed by the composition length: counting scenes within 2 s as visible (re-renders more)");
    const r = scenePlan({
      root: ROOT,
      project,
      manifestFile,
      mapFile,
      fps: c.fps,
      lead,
      outro,
      crossfade: Number(a.crossfade ?? 10),
      F0,
      F1,
      maxChunk: opt.chunk,
      settings,
      exact,
    });
    plan = r.plan.map((p, i) => ({ ...p, name: `scene-${String(i).padStart(4, "0")}` }));
    console.log(`  scene cache: ${r.sceneIds.length} scenes → ${plan.length} chunks`);
  } else {
    const fpFile = path.join(parts, "fingerprint.json");
    if (fs.existsSync(fpFile) && fs.readFileSync(fpFile, "utf8") !== fingerprint) {
      console.log("  ↻ code or settings changed since the last run: discarding old chunks");
      for (const f of fs.readdirSync(parts)) if (/^(chunk-\d+\.mp4|list\.txt)$/.test(f)) fs.rmSync(path.join(parts, f), { force: true });
    }
    fs.writeFileSync(fpFile, fingerprint);
    plan = [];
    for (let s = F0, i = 0; s <= F1; s += opt.chunk, i++) plan.push({ s, e: Math.min(F1, s + opt.chunk - 1), name: `chunk-${String(i).padStart(4, "0")}` });
  }
  let changed = 0;
  const totalFrames = plan.reduce((n, p) => n + p.e - p.s + 1, 0);
  let doneFrames = 0; // all frames ready so far, cached chunks included
  let runFrames = 0; // frames rendered in this run (the ETA's rate)
  const tRender = Date.now();
  const report = (i, inChunk) => {
    const left = totalFrames - doneFrames - inChunk;
    const rate = (runFrames + inChunk) / Math.max(1, Date.now() - tRender);
    job.update({
      step: "render",
      percent: (100 * (doneFrames + inChunk)) / totalFrames,
      detail: `chunk ${i + 1}/${plan.length}`,
      etaSec: runFrames + inChunk > 0 ? left / rate / 1000 : null,
    });
  };
  for (const [i, { s, e, name, fp }] of plan.entries()) {
    const file = path.join(parts, `${name}.mp4`);
    const fpSide = path.join(parts, `${name}.fp`);
    list.push(file);
    const expected = e - s + 1;
    if (fs.existsSync(file) && ffprobeFrames(file) === expected && (!fp || (fs.existsSync(fpSide) && fs.readFileSync(fpSide, "utf8") === fp))) {
      console.log(`  ✓ ${name} (${s}-${e}) already rendered${fp ? ", unchanged" : ""}`);
      doneFrames += expected;
      report(i, 0);
      continue;
    }
    changed++;
    console.log(`  ▶ chunk ${i}: frames ${s}-${e}`);
    const tc = Date.now();
    await R.renderMedia({
      ...base,
      composition,
      serveUrl: bundle,
      codec: "h264",
      outputLocation: file,
      frameRange: [s, e],
      muted: true,
      crf: opt.crf,
      x264Preset: opt.x264,
      jpegQuality: opt.jpeg,
      scale: opt.scale,
      concurrency,
      onProgress: ((print) => (p) => {
        print(p);
        report(i, Math.min(expected, p.renderedFrames ?? 0));
      })(progressPrinter(`chunk ${i}`)),
    });
    const got = ffprobeFrames(file);
    if (got !== expected) throw new Error(`chunk ${i} has ${got} frames, expected ${expected}`);
    if (fp) fs.writeFileSync(fpSide, fp);
    doneFrames += expected;
    runFrames += expected;
    const sec = (Date.now() - tc) / 1000;
    console.log(`    done in ${sec.toFixed(0)} s (${(sec / expected).toFixed(2)} s/frame)`);
  }

  // Audio: chunked and resumable exactly like the video. One fingerprint (code, range, fps, chunk size) decides
  // whether the chunks are still valid, and a chunk is renamed into place only after it rendered completely, so a
  // crash never leaves a half-written WAV that a later run would trust.
  if (wantAudio) {
    const sampleRate = c.defaultSampleRate ?? 48000;
    const audioFpFile = path.join(parts, "audio.fingerprint.json");
    const audioFp = audioFingerprint({ comp: a.comp, F0, F1, fps: c.fps, chunk: opt.chunk, sampleRate, code: codeHash });
    const audioWavs = () => fs.readdirSync(parts).filter((f) => /^audio.*\.wav$/.test(f));
    // scene mode: SFX live in scene code, so any re-rendered scene means the audio is rendered again too
    const cachedFp = fs.existsSync(audioFpFile) ? fs.readFileSync(audioFpFile, "utf8") : null;
    const stale = audioIsStale({ sceneMode: Boolean(a.scenes), changedScenes: changed, cachedFingerprint: cachedFp, fingerprint: audioFp });
    if (stale) {
      if (audioWavs().length) console.log("  ↻ audio stale (code, range or scenes changed): discarding old audio chunks");
      for (const f of audioWavs()) fs.rmSync(path.join(parts, f), { force: true });
    }
    fs.writeFileSync(audioFpFile, audioFp);

    const audioPlan = audioChunkPlan(F0, F1, opt.chunk);
    const totalAudio = audioPlan.reduce((n, p) => n + p.e - p.s + 1, 0);
    const expectedSec = (p) => audioChunkSeconds(p, c.fps);
    const audioFile = (p) => path.join(parts, `${p.name}.wav`);
    const cached = (p) => fs.existsSync(audioFile(p)) && audioDurationMatches(wavSeconds(audioFile(p)), expectedSec(p));
    let aDone = 0; // frames ready so far, cached chunks included
    let aRun = 0; // frames rendered in this run (the ETA's rate)
    const aStart = Date.now();
    const aReport = (i, inChunk) => {
      const left = totalAudio - aDone - inChunk;
      const rate = (aRun + inChunk) / Math.max(1, Date.now() - aStart);
      job.update({
        step: "audio",
        percent: (100 * (aDone + inChunk)) / totalAudio,
        detail: `audio chunk ${i + 1}/${audioPlan.length}`,
        etaSec: aRun + inChunk > 0 ? left / rate / 1000 : null,
      });
    };
    for (const [i, p] of audioPlan.entries()) {
      const expected = expectedSec(p);
      const frames = p.e - p.s + 1;
      if (cached(p)) {
        aDone += frames;
        aReport(i, 0);
        continue;
      }
      console.log(`  ▶ audio chunk ${i}: frames ${p.s}-${p.e}`);
      const tc = Date.now();
      const tmp = path.join(parts, `${p.name}.part.wav`);
      await R.renderMedia({
        ...base,
        composition,
        serveUrl: bundle,
        codec: "wav",
        outputLocation: tmp,
        enforceAudioTrack: true,
        overwrite: true,
        concurrency,
        frameRange: [p.s, p.e],
        onProgress: ((print) => (prog) => {
          print(prog);
          aReport(i, Math.min(frames, prog.renderedFrames ?? 0));
        })(progressPrinter(`audio chunk ${i}`)),
      });
      const got = wavSeconds(tmp);
      if (!audioDurationMatches(got, expected))
        throw new Error(`audio chunk ${i} is ${Number.isFinite(got) ? `${got.toFixed(2)} s` : "unreadable"}, expected ${expected.toFixed(2)} s`);
      fs.renameSync(tmp, audioFile(p));
      aDone += frames;
      aRun += frames;
      console.log(`    done in ${((Date.now() - tc) / 1000).toFixed(0)} s`);
    }

    // Re-join when a chunk was (re)rendered or the joined WAV is missing/short (an interrupted join is not trusted);
    // when everything is cached, audio.wav keeps its mtime so a completed loudnorm pass is not repeated.
    const totalSec = totalAudio / c.fps;
    if (aRun > 0 || !fs.existsSync(wav) || !audioDurationMatches(wavSeconds(wav), totalSec)) {
      console.log("▶ joining audio chunks");
      job.update({ step: "audio", percent: 100, detail: "joining audio", etaSec: null });
      const audioList = path.join(parts, "audio-list.txt");
      fs.writeFileSync(audioList, audioPlan.map((p) => `file '${audioFile(p).replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"));
      const joined = path.join(parts, "audio-joined.wav");
      run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", audioList, "-c", "copy", joined]);
      fs.renameSync(joined, wav);
    }
  }
});

const listFile = path.join(parts, "list.txt");
fs.writeFileSync(listFile, list.map((f) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"));

let audioIn = wav;
if (wantAudio && opt.loudnorm != null) audioIn = loudnormTwoPass(wav, path.join(parts, `audio-${opt.loudnorm}lufs.wav`), opt.loudnorm);

console.log("▶ joining");
job.update({ step: "render", percent: 100, detail: "joining", etaSec: null });
const args = ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", listFile];
if (wantAudio) args.push("-i", audioIn, "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "384k", "-ar", "48000", "-shortest");
args.push("-c:v", "copy", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart", out);
run("ffmpeg", args);
console.log(`✔ ${out}  (${((Date.now() - t0) / 60000).toFixed(1)} min this run). Delete ${path.basename(parts)} when happy.`);
job.update({ detail: null });
if (a.final || a.qa) {
  console.log("▶ QA (tools/qa.mjs)");
  job.update({ step: "QA", percent: null, detail: null });
  const qa = run("node", [path.join(ROOT, "tools", "qa.mjs"), out, ...(opt.loudnorm != null ? ["--lufs", String(opt.loudnorm)] : [])], { allowFail: true });
  if (qa.status !== 0) console.log("✖ QA found hard-rule failures — see the .qa.md next to the video");
}

/** Duration of the first audio stream in a WAV (NaN if unreadable or truncated). */
function wavSeconds(file) {
  const r = run("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=duration", "-of", "default=nw=1:nk=1", file], {
    capture: true,
    allowFail: true,
  });
  return r.status === 0 ? Number(String(r.stdout ?? "").trim()) : NaN;
}

/**
 * Mastering to a loudness target (docs/ENGINEERING.md §7), always ONE linear gain — never loudnorm's dynamic
 * mode (an AGC that can pump between sentences).
 *  1. Measure (EBU R128 integrated loudness + true peak).
 *  2. If the gain fits under the true-peak ceiling: loudnorm linear=true (one gain).
 *     Else: gain + a 4×-oversampled peak limiter at the ceiling (only the rare peaks are touched).
 *  3. Re-measure the result and report it; warn if it misses the target by > 0.5 LU or the ceiling.
 */
function loudnormTwoPass(src, dst, target, tp = -1.0, lra = 11) {
  if (fs.existsSync(dst) && fs.statSync(dst).mtimeMs > fs.statSync(src).mtimeMs) return dst;
  console.log(`▶ loudness: ${target} LUFS, true peak ≤ ${tp} dBTP`);
  const report = (args) => {
    const r = run("ffmpeg", ["-hide_banner", "-nostats", ...args], { capture: true });
    const j = (r.stderr ?? "").match(/\{[\s\S]*?\}/g);
    if (!j) die("loudnorm printed no report");
    return JSON.parse(j[j.length - 1]);
  };
  const measure = (file) => report(["-i", file, "-af", `loudnorm=I=${target}:TP=${tp}:LRA=${lra}:print_format=json`, "-f", "null", "-"]);
  const m = measure(src);
  const gain = target - Number(m.input_i);
  const fits = Number(m.input_tp) + gain <= tp;
  let af;
  if (fits) {
    af = `loudnorm=I=${target}:TP=${tp}:LRA=${lra}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  } else {
    // limiter ceiling a little under the target so inter-sample peaks stay below it after resampling
    const lim = Math.pow(10, (tp - 0.3) / 20).toFixed(4);
    af = `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=${lim}:attack=1:release=60:level=false,aresample=48000`;
  }
  run("ffmpeg", ["-v", "error", "-y", "-i", src, "-af", af, "-ar", "48000", "-c:a", "pcm_s24le", dst]);
  const r = measure(dst);
  console.log(
    `  ${m.input_i} LUFS / ${m.input_tp} dBTP → ${r.input_i} LUFS / ${r.input_tp} dBTP (${fits ? "one linear gain" : `gain ${gain.toFixed(1)} dB + oversampled peak limiter`})`,
  );
  if (Math.abs(Number(r.input_i) - target) > 0.5 || Number(r.input_tp) > tp + 0.1)
    console.log(`  ⚠ result misses ${target} LUFS / ${tp} dBTP — check the mix (music/SFX peaks)`);
  return dst;
}
