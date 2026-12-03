#!/usr/bin/env node
// Health check for a machine running Explainer Studio, used by the first-run onboarding (docs/guide/ONBOARDING.md).
// Checks every prerequisite, says what's missing and the exact command that installs it. Read-only by default.
//
//   node tools/setup/doctor.mjs                 human-readable report
//   node tools/setup/doctor.mjs --json          compact machine-readable summary (read at session start); --full for every check
//   node tools/setup/doctor.mjs --install       run the install commands for what's missing (Claude asks the user first)
//   node tools/setup/doctor.mjs --onboarded     mark onboarding done (~/.explainer-studio/onboarded.json)
//   node tools/setup/doctor.mjs --offline       skip the update check (no network)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs, run, projectRegistry } from "../lib/lib.mjs";
import { readConfig } from "./config.mjs";
import { ROOT } from "../lib/remotion.mjs";
import { toolPath } from "../lib/paths.mjs";

const a = parseArgs();
const STATE = path.join(os.homedir(), ".explainer-studio");
const ONBOARD = path.join(STATE, "onboarded.json");
if (a.onboarded) {
  fs.mkdirSync(STATE, { recursive: true });
  fs.writeFileSync(ONBOARD, JSON.stringify({ at: new Date().toISOString(), studio: ROOT }, null, 2));
  console.log(`✔ onboarding marked done (${ONBOARD})`);
  process.exit(0);
}

const win = process.platform === "win32";
const mac = process.platform === "darwin";
const pkg = (wingetId, brew, apt) =>
  win ? `winget install --id ${wingetId} -e --accept-source-agreements` : mac ? `brew install ${brew}` : `sudo apt-get install -y ${apt}`;
const version = (cmd, args = ["--version"]) => {
  const r = run(cmd, args, { capture: true, allowFail: true });
  return r.status === 0 ? (r.stdout || r.stderr || "").split(/\r?\n/)[0].trim() : null;
};

const checks = [];
const add = (name, ok, detail, fix, need = "required") => checks.push({ name, ok: !!ok, detail, fix: ok ? undefined : fix, need });

// toolchain
const nodeMajor = Number(process.versions.node.split(".")[0]);
add("Node.js ≥ 20", nodeMajor >= 20, `v${process.versions.node}`, pkg("OpenJS.NodeJS.LTS", "node", "nodejs"));
const git = version("git");
add("git", git, git ?? "not found", pkg("Git.Git", "git", "git"));
const ff = version("ffmpeg", ["-version"]);
add("ffmpeg", ff, ff ?? "not found", pkg("Gyan.FFmpeg", "ffmpeg", "ffmpeg"));
const py = version("python") ?? version("python3");
add("Python (for the audio tools)", py, py ?? "not found", pkg("Python.Python.3.12", "python@3.12", "python3 python3-venv"));

// machine
const freeGB = (() => {
  try {
    const s = fs.statfsSync(ROOT);
    return (s.bavail * s.bsize) / 1e9;
  } catch {
    return null;
  }
})();
add(
  "free disk ≥ 15 GB (models, renders)",
  freeGB === null || freeGB >= 15,
  freeGB === null ? "unknown" : `${freeGB.toFixed(0)} GB free`,
  "free up disk space",
  "recommended",
);
const ramGB = os.totalmem() / 1e9;
add("RAM ≥ 8 GB", ramGB >= 7.5, `${ramGB.toFixed(0)} GB`, "renders and voicing will be slow; use lower concurrency (tools/setup/benchmark.mjs)", "recommended");
add("CPU cores", true, `${os.cpus().length} logical cores`);

// framework state
const venvPy = win ? path.join(ROOT, "audio", ".venv", "Scripts", "python.exe") : path.join(ROOT, "audio", ".venv", "bin", "python");
add("audio environment (audio/.venv)", fs.existsSync(venvPy), fs.existsSync(venvPy) ? "ready" : "missing", "node tools/setup/setup.mjs --no-vendor");
add(
  "voice models (Kokoro + word timing)",
  fs.existsSync(path.join(ROOT, "audio", "models", "kokoro-v1.0.onnx")),
  "audio/models",
  "node tools/setup/setup.mjs --no-vendor",
);
add(
  "ambience beds",
  fs.existsSync(path.join(ROOT, "assets", "sfx", "ambience", "underwater.wav")),
  "assets/sfx/ambience",
  "node tools/setup/setup.mjs --no-vendor",
);
add(
  "showcase studio packages",
  fs.existsSync(path.join(ROOT, "showcase", "studio", "node_modules", "remotion")),
  "showcase/studio/node_modules",
  "npm ci --prefix showcase/studio",
);
const chatterbox = fs.existsSync(path.join(ROOT, "audio", "engines", "chatterbox", ".venv"));
add(
  "natural voice engine (Chatterbox, optional, ~4 GB)",
  chatterbox,
  chatterbox ? "installed" : "not installed (Kokoro voice works without it)",
  "node tools/setup/setup.mjs --engine chatterbox",
  "optional",
);
const skill = path.join(os.homedir(), ".claude", "skills", "explainer-studio", "SKILL.md");
add("Claude skill installed", fs.existsSync(skill), skill, "node tools/setup/setup.mjs --skill");
add(
  "render profile (machine.json)",
  fs.existsSync(path.join(ROOT, "machine.json")),
  "tools/setup/benchmark.mjs writes it",
  "node tools/setup/benchmark.mjs --project showcase/studio --comp Hello --frames 0-47",
  "recommended",
);
const projectsDir = readConfig().projectsDir;
add(
  "projects folder chosen",
  projectsDir && fs.existsSync(projectsDir),
  projectsDir ?? "not chosen",
  "ask the user (inside the framework or a folder outside it), then node tools/setup/config.mjs --projects inside | <folder>",
  "recommended",
);

const reg = projectRegistry.raw();
const gone = reg.filter((p) => !fs.existsSync(p));
add(
  "registered projects reachable",
  reg.length > 0 && gone.length === 0,
  reg.length ? `${reg.length - gone.length}/${reg.length} reachable${gone.length ? `; moved or deleted: ${gone.join(", ")}` : ""}` : "none registered",
  'node tools/setup/config.mjs --register "<project>/studio" (check.mjs / smoke.mjs / update.mjs test every registered project)',
  "recommended",
);

// framework version + updates waiting on the remote (one quick fetch; silent when offline or there's no remote)
const fwVersion = fs.existsSync(path.join(ROOT, "VERSION")) ? fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim() : "?";
const updates = (() => {
  if (a.offline) return 0;
  const r = run("node", [toolPath("update.mjs"), "--check"], { capture: true, allowFail: true, timeout: 20000 });
  try {
    return JSON.parse((r.stdout ?? "").trim().split(/\r?\n/).pop()).behind ?? 0;
  } catch {
    return 0;
  }
})();
const onboarded = fs.existsSync(ONBOARD);
const missing = checks.filter((c) => !c.ok);
const report = {
  studio: ROOT,
  projectsDir: projectsDir ?? null,
  version: fwVersion,
  updates,
  platform: `${process.platform} ${os.release()}`,
  onboarded,
  ok: !missing.some((c) => c.need === "required"),
  checks,
};

if (a.json) {
  // compact by default (read at every session start): only what Claude acts on; --full adds every check
  const { checks: all, ...head } = report;
  console.log(JSON.stringify(a.full ? report : { ...head, missing: all.filter((c) => !c.ok).map(({ name, fix, need }) => ({ name, fix, need })) }));
} else {
  console.log(`Explainer Studio doctor · ${report.platform}\n`);
  for (const c of checks) console.log(`  ${c.ok ? "✓" : c.need === "required" ? "✖" : "·"} ${c.name}: ${c.detail}${c.fix ? `\n      fix: ${c.fix}` : ""}`);
  console.log(`\n${report.ok ? "✔ ready" : "✖ missing required pieces (see fix lines)"} · v${fwVersion} · onboarding ${onboarded ? "done" : "not done yet"}`);
  if (updates) console.log(`↑ ${updates} framework update(s) available: node tools/setup/update.mjs`);
}

if (a.install) {
  // system packages first, then the framework's own setup (it needs them)
  const sys = missing.filter((c) => c.fix && /^(winget|brew|sudo apt)/.test(c.fix));
  // quiet on purpose: an agent reads this output, and installers print thousands of progress lines. One line per
  // step; on failure the last lines, and the setup's full log is kept (es brief output).
  const quiet = (label, cmd, args) => {
    console.log(`\n▶ ${label}`);
    const r = run(cmd, args, { capture: true, allowFail: true });
    if (r.status === 0) return console.log(`  ✓ done`);
    const tail = `${r.stdout ?? ""}${r.stderr ?? ""}`
      .replace(/\r/g, "\n")
      .split("\n")
      .filter((l) => l.trim())
      .slice(-12);
    console.log(`  ✖ exited with ${r.status}\n${tail.map((l) => `    ${l}`).join("\n")}`);
  };
  for (const c of sys) {
    const [cmd, ...args] = c.fix.split(" ");
    quiet(c.fix, cmd, args);
  }
  if (missing.some((c) => c.fix?.startsWith("node tools/setup/setup.mjs --no-vendor")))
    run("node", [path.join(ROOT, "es.mjs"), "setup", "--no-vendor"], { allowFail: true }); // brief: ✔ ✖ ⚠ ▶ lines, full log saved
  if (missing.some((c) => c.fix?.startsWith("npm ci")))
    quiet("showcase packages (npm ci)", "npm", ["ci", "--prefix", path.join(ROOT, "showcase", "studio"), "--no-audit", "--no-fund"]);
  console.log("\nRe-run node tools/setup/doctor.mjs to confirm (a new terminal may be needed for PATH changes).");
}
process.exit(report.ok ? 0 : 1);
