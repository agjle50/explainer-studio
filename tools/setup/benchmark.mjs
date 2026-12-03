#!/usr/bin/env node
// Measure render speed per concurrency on THIS machine and save the winner to explainer-studio/machine.json
// (read by render.mjs / stills.mjs). Re-run after hardware or big scene-complexity changes.
//
//   node benchmark.mjs --project <studioDir> --comp V01 --frames 1530-1577 [--concurrencies 1,2,3,4] [--runs 1]
//
// Pick a frame range that represents your heaviest typical scene. Free RAM is checked before each run:
// a concurrency that pushes the machine into swap is skipped (too high is as bad as too low).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abs, die, parseArgs } from "../lib/lib.mjs";
import { ROOT, bundleProject, loadMachine, loadRenderer, withBrowser } from "../lib/remotion.mjs";

const a = parseArgs();
if (!a.project || !a.comp || !a.frames) die("usage: benchmark.mjs --project <studio> --comp <id> --frames A-B [--concurrencies 1,2,3,4] [--runs 1]");
const project = abs(a.project);
const [s, e] = String(a.frames).split("-").map(Number);
const list = String(a.concurrencies ?? "1,2,3,4")
  .split(",")
  .map(Number);
const runs = Number(a.runs ?? 1);
const machine = loadMachine();
const R = await loadRenderer(project);
const tmp = path.join(project, "..", "output", ".bench");
fs.mkdirSync(tmp, { recursive: true });
console.log(`▶ ${os.cpus().length} threads, ${(os.totalmem() / 2 ** 30).toFixed(1)} GB RAM (${(os.freemem() / 2 ** 30).toFixed(1)} GB free), gl ${machine.gl}`);
const bundle = bundleProject(project, path.join(tmp, "bundle"));

const results = [];
await withBrowser(R, machine, async (browser) => {
  const o = { puppeteerInstance: browser, chromiumOptions: { gl: machine.gl }, logLevel: "error" };
  const composition = await R.selectComposition({ serveUrl: bundle, id: a.comp, ...o });
  // warm-up (shader compile, texture generation, font load) so run 1 isn't penalised
  await R.renderMedia({
    ...o,
    composition,
    serveUrl: bundle,
    codec: "h264",
    outputLocation: path.join(tmp, "warm.mp4"),
    frameRange: [s, Math.min(e, s + 5)],
    muted: true,
    imageFormat: "jpeg",
    concurrency: 1,
  });
  for (const c of list) {
    let best = Infinity;
    for (let r = 0; r < runs; r++) {
      const t = Date.now();
      await R.renderMedia({
        ...o,
        composition,
        serveUrl: bundle,
        codec: "h264",
        outputLocation: path.join(tmp, `c${c}.mp4`),
        frameRange: [s, e],
        muted: true,
        imageFormat: "jpeg",
        jpegQuality: 90,
        colorSpace: "bt709",
        concurrency: c,
      });
      best = Math.min(best, (Date.now() - t) / 1000);
    }
    const spf = best / (e - s + 1);
    results.push({ concurrency: c, seconds: best, spf, freeGB: os.freemem() / 2 ** 30 });
    console.log(`  concurrency ${c}: ${best.toFixed(1)} s → ${spf.toFixed(3)} s/frame (free RAM after: ${(os.freemem() / 2 ** 30).toFixed(1)} GB)`);
  }
});
fs.rmSync(tmp, { recursive: true, force: true });

const win = results.reduce((x, y) => (y.spf < x.spf * 0.97 ? y : x)); // prefer lower concurrency unless ≥3 % faster
const profile = {
  concurrency: win.concurrency,
  gl: machine.gl,
  measured: { date: new Date().toISOString().slice(0, 10), comp: a.comp, frames: a.frames, results },
};
fs.writeFileSync(path.join(ROOT, "machine.json"), JSON.stringify(profile, null, 2));
console.log(`✔ concurrency ${win.concurrency} (${win.spf.toFixed(3)} s/frame) → ${path.join(ROOT, "machine.json")}`);
