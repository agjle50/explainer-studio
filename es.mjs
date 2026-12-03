#!/usr/bin/env node
// es: the one command for Explainer Studio. Every agent and every human uses this instead of remembering paths.
//
//   node es.mjs help                 commands by stage, one line each      (`es` once es.cmd / es is on PATH)
//   node es.mjs help <command>       that command's own usage
//   node es.mjs <command> [args…]    run it
//
// What es adds on top of the scripts it runs:
//   - project detection: inside a project folder, `--project` is filled in for commands that need it (the studio
//     folder or the project folder, whichever that command wants)
//   - brief output (default for long commands): only ✔ ✖ ⚠ ▶ ↻ ♪ lines and errors are shown, the full log goes to
//     ~/.explainer-studio/logs/<command>-<time>.log; on failure the last 20 lines are shown too.
//     `--verbose` (or ES_VERBOSE=1) shows everything; `--json` output always passes through untouched.
//   - Python voice tools run in the framework's audio venv automatically.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const T = (stage, name) => `tools/${stage}/${name}.mjs`;

// name: [stage, script, summary, project: "studio" | "dir" | null, output: "brief" | "full"]
// stage order = the order a video is made in
const STAGES = ["setup", "write", "voice", "build", "look", "render", "publish", "maintain", "motion-ad"];
const AD = (f) => `addons/motion-ad/scripts/${f}`;
export const COMMANDS = {
  doctor: ["setup", T("setup", "doctor"), "is this machine ready? (toolchain, disk, projects, updates)", null, "full"],
  setup: ["setup", T("setup", "setup"), "install / repair everything (audio venv, models, assets, skill, jobs pane); safe to re-run", null, "brief"],
  config: ["setup", T("setup", "config"), "where projects live; --register a project; --forget-missing", null, "full"],
  new: ["setup", T("setup", "new-project"), 'make a project: es new "Name" --packs networking [--non-commercial]', null, "brief"],
  update: ["setup", T("setup", "update"), "pull framework updates and redo only the setup they need", null, "brief"],
  resolve: ["setup", T("setup", "resolve"), "finish a merge/rebase: settles generated files, shows real conflicts", null, "full"],
  benchmark: ["setup", T("setup", "benchmark"), "measure render speed per concurrency, save machine.json", "studio", "brief"],
  "script-lint": ["write", T("write", "script-lint"), "check a script before voicing (hook, human voice, TTS risks)", null, "full"],
  facts: ["write", T("write", "fact-ledger"), "every number in the narration next to its source", null, "full"],
  "course-size": ["write", T("write", "course-size"), "size a text course: minutes per section at full depth", null, "full"],
  stubs: ["write", T("write", "scene-stubs"), "script → scene files with every cue wired", "studio", "brief"],
  "lint-scene": ["write", T("write", "lint-scene"), "check every cue phrase, scene id and bed against the narration (no render)", "studio", "full"],
  "voice-lab": [
    "voice",
    "audio/voice_lab.py",
    "design the voice with the user: es voice-lab knobs | phrases | engines | try | add | list | save",
    null,
    "full",
  ],
  voice: ["voice", "audio/tts.py", "voice a script: es voice scripts/V01.md --out audio/V01 --profile voice.json", null, "brief"],
  words: ["voice", "audio/words.py", "word timings + word-exact subtitles + voice check for a voiced folder", null, "brief"],
  revoice: ["voice", "audio/revoice.py", "re-voice only the sentences the recogniser misheard", null, "brief"],
  music: ["voice", "audio/music.py", "compose a music bed: --cue curiosity --seconds 1046 --out <dir>", null, "brief"],
  "sync-narration": ["voice", T("voice", "sync-narration"), "bring narration.wav + manifest into the project", "studio", "brief"],
  analyze: ["voice", "audio/analyze.py", "audio in numbers (librosa): es analyze beats|voice|sfx <file> [--fps 24]", null, "brief"],
  beats: ["voice", "audio/analyze.py", "a music bed's tempo, beats, downbeats and onsets as video frames: es beats music.wav [--fps 24]", null, "brief"],
  sfx: ["build", "audio/sfxkit.py", "make studio-grade sound effects: es sfx list | make <preset> | recipe | measure | look | pack", null, "brief"],
  "sync-assets": ["build", T("build", "sync-assets"), "copy shared SFX / textures / fonts into the project", "studio", "brief"],
  cues: ["build", T("build", "cues"), "a scene's sentences and frames, compactly (--words for word frames)", "studio", "full"],
  find: ["build", T("build", "find"), "a kit / pack component: file, props, one-line purpose", null, "full"],
  "kit-sheet": ["build", T("build", "kit-sheet"), "render the kit sheets (every flat piece on one image)", null, "brief"],
  "catalog-gen": ["build", T("build", "catalog-gen"), "regenerate docs/reference/API.md", null, "brief"],
  "fx-catalog": ["build", T("build", "fx-catalog"), "regenerate docs/reference/EFFECTS-CATALOG.md", null, "brief"],
  stills: ["look", T("look", "stills"), "frames / a contact sheet at the narration cues (--scene id)", "studio", "brief"],
  sheet: ["look", T("look", "contact-sheet"), "grid of evenly spaced frames from a rendered video", null, "brief"],
  animatic: ["look", T("look", "animatic"), "one still per sentence with the real voice (pacing check)", "studio", "brief"],
  review: ["look", T("look", "review"), "the user's timestamped notes → exactly those frames", null, "brief"],
  vqa: ["look", T("look", "visual-qa"), "empty / lifeless / frozen stretches in a rendered video", null, "brief"],
  qa: ["look", T("look", "qa"), "delivery checks on a finished video (codec, loudness, flashes)", null, "brief"],
  preview: ["render", T("render", "preview"), "voice-ready → phone-ready preview (+ sheet, QA, phone copy)", "studio", "brief"],
  render: ["render", T("render", "render"), "chunked, resumable render (--preview | --final, --scenes)", "studio", "brief"],
  queue: ["render", T("render", "queue"), "overnight queue that survives crashes and reboots", null, "full"],
  jobs: ["render", T("render", "jobs-watch"), "live progress bars of every running job (es jobs list: a snapshot)", null, "full"],
  publish: ["publish", T("publish", "publish"), "upload kit: description, chapters, credits, checklist", "dir", "brief"],
  chapters: ["publish", T("publish", "chapters"), "YouTube chapters from the manifest + script", null, "full"],
  next: ["maintain", T("maintain", "next"), "where the project stands and the exact next command", "dir", "full"],
  audit: [
    "maintain",
    T("maintain", "audit"),
    "the full health audit, every time: security, software, tests real, renders, performance, usage, updates",
    null,
    "full",
  ],
  check: ["maintain", T("maintain", "check"), "framework self-check (types, lint, tests, docs, format, pins)", "studio", "brief"],
  smoke: ["maintain", T("maintain", "smoke"), "render first/middle/last frame of every composition", "studio", "brief"],
  test: ["maintain", T("maintain", "test"), "unit tests (kit, tools, audio)", null, "brief"],
  "test-guard": ["maintain", T("maintain", "test-guard"), "are the tests real? (--mutate: break code on purpose, tests must fail)", null, "full"],
  "lint-docs": ["maintain", T("maintain", "lint-docs"), "every doc link and file reference resolves", null, "brief"],
  "lint-kit": ["maintain", T("maintain", "lint-kit"), "kit checks tsc can't do (hook deps, non-determinism)", null, "brief"],
  changes: ["maintain", T("maintain", "changes"), 'record a change: es changes add "Title" "what and why"', null, "full"],
  context: ["maintain", T("maintain", "context-pack"), "regenerate the project's CONTEXT.md (one-page start)", "dir", "brief"],
  // Manim (addons/manim: math and diagram animation in Python, LaTeX from TinyTeX; read its GUIDE.md)
  manim: [
    "build",
    "addons/manim/scripts/render.py",
    "render a Manim scene to a clip for the video: es manim scene.py Scene --out clip.mp4 [--alpha] [--cues manifest.json --scene id]",
    null,
    "brief",
  ],
  // motion ads (addons/motion-ad: short 8–20 s brand / app / product ads on their own HTML-canvas engine; read its GUIDE.md)
  "ad-check": ["motion-ad", AD("check.mjs"), "check an ad page without rendering: page contract, missing files, pinned libraries", null, "full"],
  "ad-new": ["motion-ad", AD("new.mjs"), 'start an ad folder: es ad-new "<folder>" --type 3d|2d|mixed (template + engine + storyboard)', null, "full"],
  "ad-stills": ["motion-ad", AD("render.mjs"), "stills from an ad page: es ad-stills index.html out 0.5 1.2 [--gpu]", null, "full"],
  "ad-render": ["motion-ad", AD("render.mjs"), 'render an ad: es ad-render index.html "Ad.mp4" [--res 1080|4k] [--fps 25] [--gpu]', null, "brief"],
  "ad-sheet": ["motion-ad", AD("contact_sheet.py"), "tile an ad's stills into one labelled review sheet: es ad-sheet out sheet.jpg", null, "full"],
  "ad-lint": [
    "motion-ad",
    AD("lint_motion.py"),
    "check an ad's motion: stillness, centre, cross dissolves, cuts, fades: es ad-lint index.html [--gpu]",
    null,
    "brief",
  ],
  "ad-mix": ["motion-ad", AD("mix.py"), "place sound effects on the ad's beats and check the sync", null, "brief"],
  "ad-sfx": ["motion-ad", AD("synth_sfx.py"), "build a small free sound kit: es ad-sfx sounds/", null, "brief"],
  "ad-key": ["motion-ad", AD("key.py"), "cut an illustration out of its background", null, "full"],
  "ad-split": ["motion-ad", AD("split.py"), "split an illustration into layers for puppet animation", null, "full"],
  "ad-grid": ["motion-ad", AD("grid.py"), "overlay a coordinate grid on an image to read positions off", null, "full"],
  "ad-compose": ["motion-ad", AD("compose_into_clip.py"), "run a transparent ad render on into real footage", null, "brief"],
};
export const ALIASES = {
  status: "next",
  help: "help",
  "new-project": "new",
  "scene-stubs": "stubs",
  "fact-ledger": "facts",
  "visual-qa": "vqa",
  "context-pack": "context",
};

/** The project around `dir`: { dir, studio } (a folder with studio/remotion.config.ts, or a studio folder itself). */
export function findProject(dir = process.cwd()) {
  for (let d = path.resolve(dir); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, "studio", "remotion.config.ts"))) return { dir: d, studio: path.join(d, "studio") };
    if (fs.existsSync(path.join(d, "remotion.config.ts")) && fs.existsSync(path.join(d, "package.json"))) return { dir: path.dirname(d), studio: d };
    if (path.dirname(d) === d) return null;
  }
}

/** Keep only the newest `keep` files in a folder (logs and reports never grow without bound). */
export function pruneOldest(dir, keep) {
  try {
    const files = fs
      .readdirSync(dir)
      .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const { f } of files.slice(keep)) fs.rmSync(path.join(dir, f), { force: true });
  } catch {
    /* best effort */
  }
}

/** Brief mode keeps a top-level status line (✔ ✖ ⚠ ▶ ↻ ♪ in column 0; indented sub-steps are dropped) or an error. */
export const keepLine = (l) => /^[✔✖⚠▶↻♪]/.test(l) || /\b(error|failed|refusing)\b/i.test(l);

/** tools/README.md, generated from COMMANDS (es help --md; es check verifies it matches) */
export function helpMarkdown() {
  const head = `# tools/ · the scripts behind \`es\`

Generated by \`node es.mjs help --md\` from the command list in \`es.mjs\`; don't edit by hand.
Run any of them as \`es <command>\` (or \`node es.mjs <command>\`); \`es help <command>\` shows its usage.
Folders follow the order a video is made in. \`lib/\` is shared code with no command; \`tests/\` and \`fixtures/\` are
the tools' own tests. The \`tools/<name>.mjs\` files at the top are forwarders from v1 paths (removed in v3).
`;
  const body = STAGES.map(
    (st) =>
      `\n## ${st}\n\n| command | script | what it does |\n|---|---|---|\n${Object.entries(COMMANDS)
        .filter(([, c]) => c[0] === st)
        .map(([n, c]) => `| \`es ${n}\` | \`${c[1]}\` | ${c[2].replace(/\|/g, "\\|")} |`)
        .join("\n")}\n`,
  ).join("");
  return head + body;
}

function help(cmd) {
  if (cmd === "--md") return process.stdout.write(helpMarkdown());
  if (cmd) {
    if (STAGES.includes(cmd)) {
      console.log(cmd.toUpperCase());
      for (const [n, c2] of Object.entries(COMMANDS)) if (c2[0] === cmd) console.log(`  ${n.padEnd(15)} ${c2[2]}`);
      return;
    }
    const name = ALIASES[cmd] ?? cmd;
    const c = COMMANDS[name];
    if (!c) {
      const near = suggest(cmd);
      return console.log(`✖ no command "${cmd}".${near.length ? ` Did you mean: ${near.join(", ")}?` : ""}`);
    }
    const file = path.join(ROOT, c[1]);
    const head = fs.existsSync(file)
      ? fs
          .readFileSync(file, "utf8")
          .split(/\r?\n/)
          .filter((l, i) => i < 40 && (l.startsWith("//") || l.startsWith("#") || l.startsWith('"""')))
          .map((l) => l.replace(/^(\/\/|#!?)\s?/, ""))
          .filter((l) => !l.startsWith("/usr/bin/env"))
          .join("\n")
      : "";
    console.log(
      `es ${name} — ${c[2]}\nscript: ${c[1]}${c[3] ? `  (--project filled in from the current folder: the ${c[3] === "studio" ? "studio" : "project"} folder)` : ""}\n\n${head}`,
    );
    return;
  }
  console.log(
    "Explainer Studio · es <command> [args]\n  es help <command | stage>   usage of one command, or one stage's commands\n  --verbose  full output · --json  for scripts · es --version · es install (adds es to PATH)\n",
  );
  for (const st of STAGES) {
    console.log(st.toUpperCase());
    for (const [n, c] of Object.entries(COMMANDS)) if (c[0] === st) console.log(`  ${n.padEnd(15)} ${c[2]}`);
  }
}

/** The venv for a Python script: an add-on's own (addons/<name>/.venv) or the audio venv. */
function python(file = "") {
  const rel = path.relative(ROOT, file).split(path.sep);
  const base = rel[0] === "addons" ? path.join(ROOT, "addons", rel[1]) : path.join(ROOT, "audio");
  const venv = path.join(base, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  return fs.existsSync(venv) ? venv : process.platform === "win32" ? "python" : "python3";
}

// Every command that runs longer than BAR_AFTER_MS gets a progress bar (es jobs, the Claude pane). The command's tool
// joins the same job through EXPLAINER_JOB: tools that report progress (render, preview, voice, ad render, audit)
// fill it with real numbers; for the rest es shows "working" and the time so far. Quick commands never show up.
const BAR_AFTER_MS = 1500;
const NO_BAR = new Set(["jobs"]); // the live view itself
const since = (ms) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};
function trackCommand(name) {
  if (NO_BAR.has(name) || process.env.EXPLAINER_JOB) return { env: process.env, end: async () => {} }; // nested: the outer job shows it
  const id = `es-${name}-${Date.now().toString(36)}`;
  const t0 = Date.now();
  let mod = null;
  let handle = null;
  let ticker = null;
  const load = async () => (mod ??= await import("./tools/render/jobs.mjs"));
  const timer = setTimeout(async () => {
    try {
      const m = await load();
      if (m.jobExists(id)) return; // the tool made its own entry and reports real progress
      const p = findProject();
      handle = m.startJob({ id, name: `es ${name}`, project: p ? path.basename(p.dir) : undefined });
      handle.update({ step: name, detail: `working · ${since(Date.now() - t0)}` });
      ticker = setInterval(() => {
        const e = m.readJob(id);
        // once the tool reports its own progress, leave the entry to it
        if (!e || e.percent != null || e.step !== name) return clearInterval(ticker);
        handle.update({ detail: `working · ${since(Date.now() - t0)}` });
      }, 1000);
      ticker.unref();
    } catch {
      /* progress is best effort */
    }
  }, BAR_AFTER_MS);
  timer.unref();
  return {
    env: { ...process.env, EXPLAINER_JOB: id, EXPLAINER_JOB_PID: String(process.pid) },
    end: async (code) => {
      clearTimeout(timer);
      clearInterval(ticker);
      try {
        const m = await load();
        if (handle) code === 0 ? handle.done(`took ${since(Date.now() - t0)}`) : handle.fail(`exited with ${code}`);
        else m.finishJob(id, code === 0, code === 0 ? undefined : `exited with ${code}`);
      } catch {
        /* best effort */
      }
    },
  };
}

async function runCommand(name, args) {
  const track = trackCommand(name);
  const code = await runTool(name, args, track.env);
  await track.end(code);
  return code;
}

async function runTool(name, args, env) {
  const c = COMMANDS[name];
  const verbose = args.includes("--verbose") || process.env.ES_VERBOSE === "1";
  args = args.filter((x) => x !== "--verbose");
  if (c[3] && !args.includes("--project")) {
    const p = findProject();
    if (p) args = ["--project", c[3] === "studio" ? p.studio : p.dir, ...args];
  }
  if (name === "ad-stills" && args[0] !== "stills") args = ["stills", ...args];
  if (name === "ad-render" && args[0] !== "video") args = ["video", ...args];
  if (name === "beats") args = ["beats", ...args];
  // es jobs = the live view; es jobs list | clear | --json = the snapshot tool
  const file = path.join(ROOT, name === "jobs" && (["list", "clear"].includes(args[0]) || args.includes("--json")) ? T("render", "jobs") : c[1]);
  const [cmd, argv] = file.endsWith(".py") ? [python(file), ["-I", file, ...args]] : [process.execPath, [file, ...args]];
  const brief = c[4] === "brief" && !verbose && !args.includes("--json");
  if (!brief) {
    const p = spawn(cmd, argv, { stdio: "inherit", env });
    return new Promise((res) => p.on("exit", (code) => res(code ?? 1)));
  }
  const logDir = path.join(os.homedir(), ".explainer-studio", "logs");
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, `${name}-${new Date().toISOString().replace(/[:.]/g, "-")}.log`);
  pruneOldest(logDir, 50);
  const log = fs.createWriteStream(logFile);
  const tail = [];
  const p = spawn(cmd, argv, { stdio: ["inherit", "pipe", "pipe"], env });
  let buf = "";
  const onData = (d) => {
    log.write(d);
    buf += d.toString("utf8");
    const parts = buf.split(/\r?\n|\r/);
    buf = parts.pop();
    for (const l of parts) {
      if (!l.trim()) continue;
      tail.push(l);
      if (tail.length > 20) tail.shift();
      if (keepLine(l)) console.log(l);
    }
  };
  p.stdout.on("data", onData);
  p.stderr.on("data", onData);
  const code = await new Promise((res) => p.on("exit", (c2) => res(c2 ?? 1)));
  if (buf.trim() && keepLine(buf)) console.log(buf);
  log.end();
  if (code !== 0) console.log(`✖ es ${name} exited with ${code}; last lines:\n${tail.map((l) => `  ${l}`).join("\n")}\n  full log: ${logFile}`);
  else console.log(`  (full log: ${logFile})`);
  return code;
}

const BIN = path.join(os.homedir(), ".explainer-studio", "bin");
const onPath = () => (process.env.PATH ?? "").split(path.delimiter).some((d) => d && path.resolve(d) === path.resolve(BIN));

/** Put `es` on the user's PATH: a tiny launcher in ~/.explainer-studio/bin, and that folder added to PATH once
 * (Windows: the user's own Path variable; macOS / Linux: one line in the shell profiles). `es uninstall` undoes both. */
function install() {
  fs.mkdirSync(BIN, { recursive: true });
  if (process.platform === "win32") fs.writeFileSync(path.join(BIN, "es.cmd"), `@echo off\r\nnode "${path.join(ROOT, "es.mjs")}" %*\r\n`);
  // a sh launcher too, for Git Bash on Windows and for macOS/Linux (forward slashes work in every shell)
  fs.writeFileSync(path.join(BIN, "es"), `#!/bin/sh\nexec node "${path.join(ROOT, "es.mjs").replace(/\\/g, "/")}" "$@"\n`);
  fs.chmodSync(path.join(BIN, "es"), 0o755);
  console.log(`✔ launchers: ${path.join(BIN, "es")}${process.platform === "win32" ? " (Git Bash) + es.cmd (PowerShell, cmd)" : ""}`);
  if (process.platform === "win32") {
    // the folder goes through an environment variable, never into the command text (no quoting or injection issues)
    const ps = `$b=$env:ES_BIN; $p=[Environment]::GetEnvironmentVariable('Path','User'); if(-not $p){$p=''}
      if(($p -split ';') -notcontains $b){ [Environment]::SetEnvironmentVariable('Path', (($p.TrimEnd(';'), $b) -join ';').TrimStart(';'), 'User'); 'added' } else { 'present' }`;
    const r = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { encoding: "utf8", env: { ...process.env, ES_BIN: BIN } });
    const res = (r.stdout ?? "").trim();
    if (r.status !== 0) console.log(`✖ couldn't update your PATH (${(r.stderr ?? "").trim().split("\n")[0]}); add ${BIN} by hand`);
    else console.log(res === "added" ? `✔ added ${BIN} to your PATH: open a new terminal, then type  es help` : `✔ already on your PATH`);
  } else {
    const line = `export PATH="$HOME/.explainer-studio/bin:$PATH"  # Explainer Studio (es)`;
    const profiles = [".zshrc", ".bashrc", ".profile"].map((f) => path.join(os.homedir(), f)).filter((f, i) => i === 2 || fs.existsSync(f));
    for (const f of profiles) {
      const cur = fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "";
      if (!cur.includes(".explainer-studio/bin")) fs.appendFileSync(f, `${cur && !cur.endsWith("\n") ? "\n" : ""}${line}\n`);
    }
    console.log(
      onPath() ? "✔ already on your PATH" : `✔ added to ${profiles.map((f) => path.basename(f)).join(", ")}: open a new terminal, then type  es help`,
    );
  }
}

function uninstall() {
  fs.rmSync(path.join(BIN, "es.cmd"), { force: true });
  fs.rmSync(path.join(BIN, "es"), { force: true });
  if (process.platform === "win32") {
    const ps = `$b=$env:ES_BIN; $p=[Environment]::GetEnvironmentVariable('Path','User'); if($p){ [Environment]::SetEnvironmentVariable('Path', (($p -split ';') | Where-Object { $_ -and $_ -ne $b }) -join ';', 'User') }`;
    spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], { env: { ...process.env, ES_BIN: BIN } });
  } else
    for (const f of [".zshrc", ".bashrc", ".profile"].map((x) => path.join(os.homedir(), x)).filter((x) => fs.existsSync(x)))
      fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/^export PATH="\$HOME\/\.explainer-studio\/bin:\$PATH".*\n?/m, ""));
  console.log("✔ es removed from your PATH (the framework itself is untouched)");
}

/** Closest command names to a typo (edit distance ≤ 2, or a shared prefix). */
export function suggest(cmd) {
  const d = (a, b) => {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  };
  return [...Object.keys(COMMANDS), ...Object.keys(ALIASES)]
    .map((n) => ({ n, s: n.startsWith(cmd) || cmd.startsWith(n) ? 0 : d(cmd, n) }))
    .filter((x) => x.s <= 2)
    .sort((x, y) => x.s - y.s)
    .slice(0, 3)
    .map((x) => x.n);
}

/**
 * Once a day: say when the framework has updates waiting. Reads the cache tools/setup/update.mjs --check writes, so
 * no command ever waits on the network; a stale cache (>24 h) is refreshed by a detached background check for the
 * next run. The notice prints at most once a day. ES_NO_UPDATE_CHECK=1 turns it off (CI, scripts).
 */
export function updateNotice(now = Date.now()) {
  if (process.env.ES_NO_UPDATE_CHECK === "1" || process.env.CI) return null;
  const dir = path.join(os.homedir(), ".explainer-studio");
  const cacheFile = path.join(dir, "update-check.json");
  const shownFile = path.join(dir, "update-notified");
  const DAY = 24 * 60 * 60 * 1000;
  let cache = null;
  try {
    cache = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
  } catch {
    /* never checked */
  }
  if (!cache || now - Date.parse(cache.checked) > DAY) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify({ ...(cache ?? {}), checked: new Date(now).toISOString() })); // one check a day, even offline
      spawn(process.execPath, [path.join(ROOT, T("setup", "update")), "--check"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    } catch {
      /* best effort */
    }
  }
  if (!cache?.behind) return null;
  try {
    if (now - fs.statSync(shownFile).mtimeMs < DAY) return null;
  } catch {
    /* not shown yet */
  }
  try {
    fs.writeFileSync(shownFile, "");
  } catch {
    /* best effort */
  }
  return `↑ Explainer Studio has ${cache.behind} update(s) waiting (you have v${cache.version}): run  es update  (agents: tell the user, don't update on your own)`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd = "help", ...rest] = process.argv.slice(2);
  if (!["update", "--version", "-v", "version"].includes(cmd) && !rest.includes("--json")) {
    const note = updateNotice();
    if (note) console.log(note);
  }
  if (cmd === "help" || cmd === "--help" || cmd === "-h") help(rest[0]);
  else if (cmd === "--version" || cmd === "-v" || cmd === "version")
    console.log(`Explainer Studio ${fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim()} · ${ROOT}`);
  else if (cmd === "install") install();
  else if (cmd === "uninstall") uninstall();
  else {
    const name = ALIASES[cmd] ?? cmd;
    if (!COMMANDS[name]) {
      const near = suggest(cmd);
      console.log(`✖ es has no command "${cmd}".${near.length ? ` Did you mean: ${near.map((n) => `es ${n}`).join(", ")}?` : ""}  (es help lists them all)`);
      process.exit(1);
    }
    process.exit(await runCommand(name, rest));
  }
}
