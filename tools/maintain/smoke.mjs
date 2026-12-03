#!/usr/bin/env node
// Smoke-test a studio: render the first, middle and last frame of EVERY composition (small scale, one browser), and
// report any composition that throws, times out or logs a page error. Catches runtime bugs anywhere in the kit or a
// project without opening the Studio or reading code. Free: it runs locally, Claude only reads the one-line result.
//
//   node tools/maintain/smoke.mjs --project <studioDir> [--scale 0.25] [--only <substring>] [--frames first,mid,last]
//
// Exit 1 if anything failed. Leaves no browser running (withBrowser always closes it).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abs, die, parseArgs } from "../lib/lib.mjs";
import { allBlack } from "../lib/frames.mjs";
import { jobNote } from "../render/jobs.mjs";
import { bundleProject, loadMachine, loadRenderer, withBrowser } from "../lib/remotion.mjs";

const a = parseArgs();
if (!a.project) die("usage: smoke.mjs --project <studioDir> [--scale 0.25] [--only <substring>]");
const project = abs(a.project);
const scale = Number(a.scale ?? 0.25);
const which = String(a.frames ?? "first,mid,last").split(",");
const t0 = Date.now();
const machine = loadMachine();
const R = await loadRenderer(project);
const bundleDir = path.join(project, "..", "output", ".smoke-bundle");
bundleProject(project, bundleDir);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "smoke-"));
const note = jobNote(); // under es audit: "smoke: <composition>", so the long step never looks stalled

const results = await withBrowser(R, machine, async (browser) => {
  const comps = await R.getCompositions(bundleDir, { puppeteerInstance: browser, chromiumOptions: { gl: machine.gl }, logLevel: "error" });
  const out = [];
  for (const c of comps.filter((x) => !a.only || x.id.includes(String(a.only)))) {
    const frames = [...new Set(which.map((w) => (w === "first" ? 0 : w === "mid" ? Math.floor(c.durationInFrames / 2) : c.durationInFrames - 1)))];
    const errors = [];
    note(`smoke: ${c.id}`);
    const s0 = Date.now();
    for (const frame of frames) {
      try {
        await R.renderStill({
          composition: c,
          serveUrl: bundleDir,
          output: path.join(tmp, `${c.id}-${frame}.png`),
          frame,
          scale,
          imageFormat: "png",
          puppeteerInstance: browser,
          chromiumOptions: { gl: machine.gl },
          timeoutInMilliseconds: 60000,
          logLevel: "error",
          onBrowserLog: (l) => {
            if (l.type === "error" && !/favicon|DevTools/i.test(l.text)) errors.push(`f${frame} console: ${l.text.slice(0, 160)}`);
          },
        });
      } catch (e) {
        errors.push(
          `f${frame}: ${String(e.message ?? e)
            .split("\n")[0]
            .slice(0, 200)}`,
        );
      }
    }
    if (!errors.length) {
      // a composition whose every sampled frame is black drew nothing (render errors never show that)
      if (allBlack(frames.map((f) => path.join(tmp, `${c.id}-${f}.png`)))) errors.push(`every sampled frame is black (frames ${frames.join(", ")})`);
    }
    const ms = Date.now() - s0;
    out.push({ id: c.id, frames, ms, errors });
    console.log(`  ${errors.length ? "✖" : "✓"} ${c.id} (${frames.join(", ")}) ${ms} ms${errors.length ? `\n      ${errors.join("\n      ")}` : ""}`);
  }
  return out;
});
fs.rmSync(tmp, { recursive: true, force: true });
const bad = results.filter((r) => r.errors.length);
const slow = [...results].sort((x, y) => y.ms - x.ms).slice(0, 3);
console.log(`\n${bad.length ? "✖" : "✔"} smoke: ${results.length - bad.length}/${results.length} compositions OK · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(`  slowest: ${slow.map((r) => `${r.id} ${(r.ms / r.frames.length / 1000).toFixed(1)} s/frame`).join(" · ")}`);
process.exit(bad.length ? 1 : 0);
