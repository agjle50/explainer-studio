#!/usr/bin/env node
// Where a project stands, in ~15 lines: the decided next step (STATUS.md "Current state"), running jobs, the newest
// outputs, the scene check, and the commands that fit, with this project's paths filled in. A new session runs this
// instead of reading STATUS.md, CONTEXT.md and logs.
//
//   es next            (inside a project folder; or --project "<project dir>")    es status is the same
//   options: --json
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { die, parseArgs } from "../lib/lib.mjs";
import { videosOf } from "../lib/cues.mjs";
import { list as jobList, line as jobLine, viewState } from "../render/jobs.mjs";
import { toolPath } from "../lib/paths.mjs";
import { modelLine } from "../lib/models.mjs";

const a = parseArgs();
if (!a.project) die('usage: es next [--project "<project dir>"]  (run it inside a project folder)');
const dir = path.resolve(a.project);
const studio = path.join(dir, "studio");
const name = path.basename(dir);
const out = [];

// 1. the decided next step: the last "**Next:**" bullet of STATUS.md's "Current state", and the newest dated note
const status = fs.existsSync(path.join(dir, "STATUS.md")) ? fs.readFileSync(path.join(dir, "STATUS.md"), "utf8") : "";
const current = (status.match(/## Current state[^\n]*\n([\s\S]*?)(?=\n## )/) ?? [, status])[1];
const bullets = current.split(/\n(?=- )/).map((b) => b.replace(/\s+/g, " ").trim());
const nextB = [...bullets].reverse().find((b) => /\*\*Next:?\*\*/.test(b));
const dated = [...bullets].reverse().find((b) => /\b20\d\d-\d\d-\d\d\b/.test(b) && b !== nextB);
const clip = (s, n = 260) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
out.push(`${name}`);
if (nextB) out.push(`  next: ${clip(nextB.replace(/^- \*\*Next:?\*\*:?\s*/, ""))}`);
if (nextB) out.push(modelLine(nextB));
if (dated) out.push(`  latest: ${clip(dated.replace(/^- /, ""), 220)}`);

// 2. jobs for this project
const jobs = jobList().filter((j) => j.project === name || j.project === path.basename(studio));
for (const j of jobs.slice(0, 3)) out.push(`  job ${viewState(j)}: ${jobLine(j)}`);

// 3. newest outputs (render parts and stills folders skipped)
const files = [];
const walk = (d, depth) => {
  if (depth > 2 || !fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (!e.name.endsWith(".parts")) walk(p, depth + 1);
    } else if (/\.(mp4|png|wav|mp3|srt|md)$/.test(e.name)) files.push({ p, t: fs.statSync(p).mtimeMs });
  }
};
walk(path.join(dir, "output"), 0);
const newest = files.sort((x, y) => y.t - x.t).slice(0, 3);
if (newest.length)
  out.push(`  newest output: ${newest.map((f) => `${path.relative(dir, f.p).replace(/\\/g, "/")} (${new Date(f.t).toISOString().slice(0, 10)})`).join(", ")}`);

// 4. the newest video: its scene check and the commands that fit it
const vids = fs.existsSync(studio) ? videosOf(studio) : [];
const v = vids[0];
if (v) {
  const lint = spawnSync(process.execPath, [toolPath("lint-scene"), "--project", studio, "--id", v.id, "--json"], { encoding: "utf8" });
  let lintLine = "scene check unavailable";
  try {
    const j = JSON.parse(lint.stdout);
    lintLine = j.problems.length ? `✖ ${j.problems.length} cue problem(s): es lint-scene` : `✔ ${j.cues} cues match the narration`;
  } catch {
    /* keep the fallback line */
  }
  const man = path.relative(dir, v.manifest).replace(/\\/g, "/");
  const preview = files.find((f) => new RegExp(`${v.id}-preview\\.mp4$`).test(f.p));
  out.push(`  video ${v.id}: ${Object.keys(v.sceneFiles).length} scenes · ${lintLine}`);
  out.push("  commands:");
  out.push(`    es cues · es lint-scene · es stills --comp ${v.id} --cues ${man} --scene <id> --sheet s.png --width 960`);
  out.push(`    es preview --comp ${v.id} --cues ${man}   (ask first: pictures, video or both)`);
  if (preview) out.push(`    es review --video ${path.relative(dir, preview.p).replace(/\\/g, "/")} --at "0:23, 1:05-1:08"   (the user's notes)`);
} else out.push("  no voiced video yet: write the script (es script-lint), then es voice …, es stubs, es sync-narration");

if (a.json) console.log(JSON.stringify({ project: name, next: nextB ?? null, latest: dated ?? null, jobs, newest, lines: out }));
else console.log(out.join("\n"));
