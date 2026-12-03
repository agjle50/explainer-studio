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
  setup: ["setup", T("setup", "setup"), "install / repair everything (audio venv, models, assets, skill); safe to re-run", null, "brief"],
  config: ["setup", T("setup", "config"), "where projects live; --register a project; --forget-missing", null, "full"],
  new: ["setup", T("setup", "new-project"), 'make a project: es new "Name" --packs networking', null, "brief"],
  update: ["setup", T("setup", "update"), "pull framework updates and redo only the setup they need", null, "brief"],
  resolve: ["setup", T("setup", "resolve"), "finish a merge/rebase: settles generated files, shows real conflicts", null, "full"],
  benchmark: ["setup", T("setup", "benchmark"), "measure render speed per concurrency, save machine.json", "studio", "brief"],
  "script-lint": ["write", T("write", "script-lint"), "check a script before voicing (hook, human voice, TTS risks)", null, "full"],
  facts: ["write", T("write", "fact-ledger"), "every number in the narration next to its source", null, "full"],
  "course-size": ["write", T("write", "course-size"), "size a text course: minutes per section at full depth", null, "full"],
  stubs: ["write", T("write", "scene-stubs"), "script → scene files with every cue wired", "studio", "brief"],
  "lint-scene": ["write", T("write", "lint-scene"), "check every cue phrase, scene id and bed against the narration (no render)", "studio", "full"],
  voice: ["voice", "audio/tts.py", "voice a script: es voice scripts/V01.md --out audio/V01 --profile voice.json", null, "brief"],
  words: ["voice", "audio/words.py", "word timings + word-exact subtitles + voice check for a voiced folder", null, "brief"],
  revoice: ["voice", "audio/revoice.py", "re-voice only the sentences the recogniser misheard", null, "brief"],
  music: ["voice", "audio/music.py", "compose a music bed: --cue curiosity --seconds 1046 --out <dir>", null, "brief"],
  "sync-narration": ["voice", T("voice", "sync-narration"), "bring narration.wav + manifest into the project", "studio", "brief"],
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
  jobs: ["render", T("render", "jobs"), "progress of running / recent long jobs", null, "full"],
  publish: ["publish", T("publish", "publish"), "upload kit: description, chapters, credits, checklist", "dir", "brief"],
  chapters: ["publish", T("publish", "chapters"), "YouTube chapters from the manifest + script", null, "full"],
  next: ["maintain", T("maintain", "next"), "where the project stands and the exact next command", "dir", "full"],
  audit: ["maintain", T("maintain", "audit"), "the whole health audit in one command (--smoke: + renders)", null, "full"],
  check: ["maintain", T("maintain", "check"), "framework self-check (types, lint, tests, docs, format, pins)", "studio", "brief"],
  smoke: ["maintain", T("maintain", "smoke"), "render first/middle/last frame of every composition", "studio", "brief"],
  test: ["maintain", T("maintain", "test"), "unit tests (kit, tools, audio)", null, "brief"],
  "lint-docs": ["maintain", T("maintain", "lint-docs"), "every doc link and file reference resolves", null, "brief"],
  "lint-kit": ["maintain", T("maintain", "lint-kit"), "kit checks tsc can't do (hook deps, non-determinism)", null, "brief"],
  changes: ["maintain", T("maintain", "changes"), 'record a change: es changes add "Title" "what and why"', null, "full"],
  context: ["maintain", T("maintain", "context-pack"), "regenerate the project's CONTEXT.md (one-page start)", "dir", "brief"],
  // motion ads (addons/motion-ad: short 8–20 s brand / app / product ads on their own HTML-canvas engine; read its GUIDE.md)
  "ad-check": ["motion-ad", AD("check.mjs"), "check an ad page without rendering: page contract, missing files, pinned libraries", null, "full"],
  "ad-new": ["motion-ad", AD("new.mjs"), 'start an ad folder: es ad-new "<folder>" --type 3d|2d (template + engine + storyboard)', null, "full"],
  "ad-stills": ["motion-ad", AD("render.mjs"), "stills from an ad page: es ad-stills index.html out 0.5 1.2 [--gpu]", null, "full"],
  "ad-render": ["motion-ad", AD("render.mjs"), 'render an ad: es ad-render index.html "Ad - 4K.mp4" --fps 25 --scale 2 [--gpu]', null, "brief"],
  "ad-sheet": ["motion-ad", AD("contact_sheet.py"), "tile an ad's stills into one labelled review sheet: es ad-sheet out sheet.jpg", null, "full"],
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

async function runCommand(name, args) {
  const c = COMMANDS[name];
  const verbose = args.includes("--verbose") || process.env.ES_VERBOSE === "1";
  args = args.filter((x) => x !== "--verbose");
  if (c[3] && !args.includes("--project")) {
    const p = findProject();
    if (p) args = ["--project", c[3] === "studio" ? p.studio : p.dir, ...args];
  }
  if (name === "ad-stills" && args[0] !== "stills") args = ["stills", ...args];
  if (name === "ad-render" && args[0] !== "video") args = ["video", ...args];
  const file = path.join(ROOT, c[1]);
  const [cmd, argv] = file.endsWith(".py") ? [python(file), ["-I", file, ...args]] : [process.execPath, [file, ...args]];
  const brief = c[4] === "brief" && !verbose && !args.includes("--json");
  if (!brief) {
    const p = spawn(cmd, argv, { stdio: "inherit" });
    return new Promise((res) => p.on("exit", (code) => res(code ?? 1)));
  }
  const logDir = path.join(os.homedir(), ".explainer-studio", "logs");
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, `${name}-${new Date().toISOString().replace(/[:.]/g, "-")}.log`);
  pruneOldest(logDir, 50);
  const log = fs.createWriteStream(logFile);
  const tail = [];
  const p = spawn(cmd, argv, { stdio: ["inherit", "pipe", "pipe"] });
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd = "help", ...rest] = process.argv.slice(2);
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
