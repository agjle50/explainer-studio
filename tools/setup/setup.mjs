#!/usr/bin/env node
// Bootstrap Explainer Studio on a fresh clone / machine. Idempotent: re-run any time.
//
//   node tools/setup/setup.mjs            audio venv + Kokoro models + vendor repos + install the skill
//   node tools/setup/setup.mjs --skill    only (re)install the Claude skill from skill/SKILL.md
//   node tools/setup/setup.mjs --blender  also set up Blender MCP (needs Blender installed)
//   node tools/setup/setup.mjs --no-vendor  skip cloning the ~1.3 GB of vendor repos
//   node tools/setup/setup.mjs --engine chatterbox   also install a TTS engine venv (chatterbox | qwen3tts | voxcpm)
//   node tools/setup/setup.mjs --no-path            skip putting `es` on PATH (es install does it any time)
//   node tools/setup/setup.mjs --motion-ad           also the motion-ad add-on venv (Pillow, numpy, scipy, OpenCV; locked)
//   node tools/setup/setup.mjs --jobs-pane           only (re)install the jobs pane (Claude Code plugin; --no-jobs-pane skips it)
//   node tools/setup/setup.mjs --manim               also the Manim add-on (locked venv, ~103 MB) + TinyTeX for LaTeX (74 MB, pinned)
//
// Needs: Node ≥ 20, git, ffmpeg on PATH, Python (any) for uv, internet.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { die, parseArgs, run } from "../lib/lib.mjs";
import { installJobsPane } from "./jobs-pane.mjs";

const a = parseArgs();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const win = process.platform === "win32";
const venvPy = (dir) => path.join(dir, win ? "Scripts/python.exe" : "bin/python");
const step = (s) => console.log(`\n▶ ${s}`);

const installSkill = () => {
  step("installing the Claude skill");
  const dst = path.join(os.homedir(), ".claude", "skills", "explainer-studio");
  fs.mkdirSync(dst, { recursive: true });
  // the skill source names the framework as {{STUDIO}}: write this clone's real location into the installed copy
  const src = fs.readFileSync(path.join(ROOT, "skill", "SKILL.md"), "utf8");
  fs.writeFileSync(path.join(dst, "SKILL.md"), src.replaceAll("{{STUDIO}}", ROOT.split(path.sep).join("/")));
  console.log(`  ✓ ${dst}${path.sep}SKILL.md`);
  // helper agents on cheaper models (docs/guide/MODELS.md): Claude Code finds them in ~/.claude/agents
  const agentsDir = path.join(os.homedir(), ".claude", "agents");
  fs.mkdirSync(agentsDir, { recursive: true });
  const agentFiles = fs.readdirSync(path.join(ROOT, "skill", "agents")).filter((f) => f.endsWith(".md"));
  for (const f of agentFiles) {
    const a = fs.readFileSync(path.join(ROOT, "skill", "agents", f), "utf8");
    fs.writeFileSync(path.join(agentsDir, f), a.replaceAll("{{STUDIO}}", ROOT.split(path.sep).join("/")));
  }
  console.log(`  ✓ ${agentFiles.length} helper agents in ${agentsDir} (${agentFiles.map((f) => f.replace(/\.md$/, "")).join(", ")})`);
};

if (a.skill) {
  installSkill();
  process.exit(0);
}
if (a["jobs-pane"]) {
  step("installing the jobs pane (Claude Code plugin)");
  process.exit(installJobsPane(ROOT) ? 0 : 1);
}

// --- prerequisites ---
step("checking prerequisites");
for (const [cmd, args] of [
  ["git", ["--version"]],
  ["ffmpeg", ["-version"]],
]) {
  const r = run(cmd, args, { capture: true, allowFail: true });
  if (r.status !== 0) die(`${cmd} not found on PATH`);
  console.log(`  ✓ ${(r.stdout || "").split(/\r?\n/)[0]}`);
}
let uv = "uv";
if (run("uv", ["--version"], { capture: true, allowFail: true }).status !== 0) {
  // not on PATH: use pip's --user scripts folder (install there only if it isn't already)
  const r = run("python", ["-c", "import sysconfig,os;print(os.path.join(sysconfig.get_path('scripts',f'{os.name}_user'),'uv'))"], { capture: true });
  uv = r.stdout.trim();
  if (run(uv, ["--version"], { capture: true, allowFail: true }).status !== 0) {
    console.log("  uv not found → installing with pip --user");
    run("python", ["-m", "pip", "install", "--user", "-q", "uv"]);
  }
  console.log(`  ✓ uv (${uv})`);
}

// --- audio environment ---
const audioVenv = path.join(ROOT, "audio", ".venv");
step("audio environment (Kokoro TTS, SFX, music, librosa)");
if (!fs.existsSync(venvPy(audioVenv))) run(uv, ["venv", "--python", "3.12", audioVenv]);
// requirements.lock = exact versions known to work together (uv pip freeze); requirements.txt = loose intent
const audioReq = fs.existsSync(path.join(ROOT, "audio", "requirements.lock")) ? "requirements.lock" : "requirements.txt";
run(uv, [
  "pip",
  "install",
  "--python",
  venvPy(audioVenv),
  "-q",
  ...(audioReq.endsWith(".lock") ? ["--no-deps"] : []),
  "-r",
  path.join(ROOT, "audio", audioReq),
]);
run(uv, ["pip", "install", "--python", venvPy(audioVenv), "-q", "-r", path.join(ROOT, "audio", "requirements-dev.txt")]);
console.log("  ✓ audio/.venv ready");

const models = path.join(ROOT, "audio", "models");
fs.mkdirSync(models, { recursive: true });
const REL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0";
// SHA-256 pinned: a corrupted or swapped download is refused (docs/maintain/ENGINEERING.md §9)
// streaming hash: the Parakeet encoder alone is 650 MB — never read whole files into memory
const sha256 = (f) => {
  const h = crypto.createHash("sha256");
  const fd = fs.openSync(f, "r");
  const buf = Buffer.allocUnsafe(1 << 22);
  try {
    for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0; ) h.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  return h.digest("hex");
};
for (const [file, size, sum] of [
  ["kokoro-v1.0.onnx", 325532387, "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5"],
  ["voices-v1.0.bin", 28214398, "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"],
]) {
  const f = path.join(models, file);
  if (fs.existsSync(f) && fs.statSync(f).size === size && sha256(f) === sum) {
    console.log(`  ✓ ${file} present (sha256 ok)`);
    continue;
  }
  console.log(`  ↓ ${file} (${(size / 1e6).toFixed(0)} MB)`);
  run("curl", ["-sSL", "--fail", "--proto", "=https", "--tlsv1.2", "-o", f, `${REL}/${file}`]);
  if (fs.statSync(f).size !== size || sha256(f) !== sum) {
    fs.rmSync(f, { force: true });
    die(`${file}: size/sha256 mismatch — download refused`);
  }
}

// Parakeet TDT 0.6B v2 int8 (sherpa-onnx): word timings + voice check (audio/words.py). Per-file SHA-256 pinned.
const PK = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8";
const PK_SHA = {
  "encoder.int8.onnx": "92a10bd9c23936ea0566c29f963bc57c2a5df4261b6a8921c39abea66557ca8b",
  "decoder.int8.onnx": "4d097bae3bac5c96018d5293ba39f1b657296102b142affda40378f38b020f41",
  "joiner.int8.onnx": "77a29f3e5ac7d37074e0af465391b80f314015d5b97f0f90c6c7767f1d56f428",
  "tokens.txt": "ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d",
};
const pkDir = path.join(models, PK);
const pkOk = () => Object.entries(PK_SHA).every(([f, sum]) => fs.existsSync(path.join(pkDir, f)) && sha256(path.join(pkDir, f)) === sum);
if (pkOk()) console.log(`  ✓ ${PK} present (sha256 ok)`);
else {
  console.log(`  ↓ ${PK} (~630 MB)`);
  const tar = path.join(models, `${PK}.tar.bz2`);
  run("curl", [
    "-sSL",
    "--fail",
    "--proto",
    "=https",
    "--tlsv1.2",
    "-o",
    tar,
    `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${PK}.tar.bz2`,
  ]);
  run("tar", ["-xjf", tar, "-C", models]);
  fs.rmSync(tar, { force: true });
  if (!pkOk()) {
    fs.rmSync(pkDir, { recursive: true, force: true });
    die(`${PK}: sha256 mismatch — download refused`);
  }
}

// --- generated assets (deterministic, so they aren't stored in git) ---
step("ambience beds (audio/ambience.py)");
const beds = path.join(ROOT, "assets", "sfx", "ambience");
const BEDS = ["ocean-surface", "underwater", "city-night", "server-room", "wind", "space", "room-tone"];
if (BEDS.every((b) => fs.existsSync(path.join(beds, `${b}.wav`)))) console.log("  ✓ all beds present");
else run(venvPy(audioVenv), [path.join(ROOT, "audio", "ambience.py")]);

step("motion sound pack (audio/sfxkit.py pack motion)");
const motionPack = path.join(ROOT, "assets", "sfx", "lib", "motion-whoosh");
if (fs.existsSync(motionPack) && fs.readdirSync(motionPack).length) console.log("  ✓ motion pack present");
else run(venvPy(audioVenv), [path.join(ROOT, "audio", "sfxkit.py"), "pack", "motion"]);

// --- vendor repos ---
if (!a["no-vendor"]) {
  step("vendor toolkits (shallow clones, read-only references)");
  const vendor = JSON.parse(fs.readFileSync(path.join(ROOT, "vendor.json"), "utf8"));
  fs.mkdirSync(path.join(ROOT, "vendor"), { recursive: true });
  for (const v of vendor) {
    const dir = path.join(ROOT, "vendor", v.name);
    if (fs.existsSync(dir)) {
      const head = run("git", ["-C", dir, "rev-parse", "HEAD"], { capture: true, allowFail: true }).stdout?.trim();
      if (v.commit && head !== v.commit)
        console.log(`  ⚠ ${v.name} is at ${head?.slice(0, 8)}, pinned ${v.commit.slice(0, 8)} (delete vendor/${v.name} and re-run to reset)`);
      else console.log(`  ✓ ${v.name}${v.commit ? ` @ ${v.commit.slice(0, 8)}` : ""}`);
      continue;
    }
    console.log(`  ↓ ${v.name}${v.commit ? ` @ ${v.commit.slice(0, 8)}` : ""}`);
    if (v.commit) {
      // pinned: fetch exactly the recorded commit (reproducible), shallow
      run("git", ["init", "-q", dir]);
      run("git", ["-C", dir, "remote", "add", "origin", v.repo]);
      run("git", ["-C", dir, "fetch", "-q", "--depth", "1", "origin", v.commit]);
      run("git", ["-C", dir, "checkout", "-q", "FETCH_HEAD"]);
    } else run("git", ["clone", "-q", "--depth", "1", v.repo, dir]);
  }
}

// --- optional: the motion-ad add-on (short brand / app ads on their own engine; addons/motion-ad/GUIDE.md) ---
if (a["motion-ad"]) {
  console.log("▶ motion-ad add-on venv");
  const mvenv = path.join(ROOT, "addons", "motion-ad", ".venv");
  if (!fs.existsSync(venvPy(mvenv))) run(uv, ["venv", "--python", "3.12", mvenv]);
  run(uv, ["pip", "install", "--python", venvPy(mvenv), "-q", "--no-deps", "-r", path.join(ROOT, "addons", "motion-ad", "requirements.lock")]);
  console.log("  ✓ addons/motion-ad/.venv ready (needs Google Chrome; set CHROME=<path> if it isn't found)");
}

// --- Manim add-on: its own venv from the lock + TinyTeX (LaTeX for MathTex), pinned ---
if (a.manim) {
  step("Manim add-on (venv + TinyTeX)");
  const mdir = path.join(ROOT, "addons", "manim");
  const mvenv = path.join(mdir, ".venv");
  if (!fs.existsSync(venvPy(mvenv))) run(uv, ["venv", "--python", "3.12", mvenv]);
  run(uv, ["pip", "install", "--python", venvPy(mvenv), "-q", "--no-deps", "-r", path.join(mdir, "requirements.lock")]);
  const tools = path.join(os.homedir(), ".explainer-studio", "tools");
  const texBin = path.join(tools, "TinyTeX", "bin", win ? "windows" : "x86_64-linux");
  if (!win) console.log("  ⚠ TinyTeX here is pinned for Windows; on other systems install TinyTeX yourself (https://yihui.org/tinytex/)");
  else if (!fs.existsSync(path.join(texBin, "latex.exe"))) {
    const [file, size, sum] = ["TinyTeX-1-windows-v2026.12.exe", 73721274, "2fe98de937fbc12b3a39094b19165dfa4f8b03aced4d2152ecc35ccb4a7e4656"];
    const dl = path.join(os.homedir(), ".explainer-studio", "downloads", "tinytex-v2026.12");
    fs.mkdirSync(dl, { recursive: true });
    const f = path.join(dl, file);
    if (!(fs.existsSync(f) && fs.statSync(f).size === size && sha256(f) === sum)) {
      console.log(`  ↓ ${file} (${(size / 1e6).toFixed(0)} MB)`);
      run("curl", [
        "-sSL",
        "--fail",
        "--proto",
        "=https",
        "--tlsv1.2",
        "-o",
        f,
        `https://github.com/rstudio/tinytex-releases/releases/download/v2026.12/${file}`,
      ]);
      if (fs.statSync(f).size !== size || sha256(f) !== sum) {
        fs.rmSync(f, { force: true });
        die(`${file}: size/sha256 mismatch — download refused`);
      }
    }
    fs.mkdirSync(tools, { recursive: true });
    run(f, [`-o${tools}`, "-y"]); // TinyTeX's own self-extractor (what its install script runs), checked above
  }
  if (win) {
    // the LaTeX packages Manim's templates need, from CTAN (~5 MB); tlmgr skips the ones already there
    const pkgs = [
      "standalone",
      "preview",
      "doublestroke",
      "dvisvgm",
      "babel-english",
      "relsize",
      "rsfs",
      "wasysym",
      "wasy",
      "everysel",
      "ragged2e",
      "setspace",
      "physics",
    ];
    run(path.join(texBin, "tlmgr.bat"), ["install", ...pkgs], { allowFail: true });
  }
  console.log("  ✓ addons/manim ready: es manim scene.py Scene --out clip.mp4 (guide: addons/manim/GUIDE.md)");
}

// --- optional TTS engines (each in its own venv: torch versions clash) ---
const ENGINES = { chatterbox: "3.11", qwen3tts: "3.12", voxcpm: "3.12" };
for (const eng of String(a.engine ?? "")
  .split(",")
  .filter(Boolean)) {
  if (!ENGINES[eng]) die(`unknown engine ${eng} (${Object.keys(ENGINES).join(", ")})`);
  step(`TTS engine: ${eng}`);
  const evenv = path.join(ROOT, "audio", "engines", eng, ".venv");
  const lock = path.join(ROOT, "audio", "engines", eng, "requirements.lock");
  if (!fs.existsSync(lock)) die(`no ${lock} — install by hand (audio/engines/README.md) and freeze it`);
  if (!fs.existsSync(venvPy(evenv))) run(uv, ["venv", "--python", ENGINES[eng], evenv]);
  // --no-deps: the lock is a complete freeze. Without it uv re-resolves package metadata and would put back
  // chatterbox-tts's gradio web UI (removed on purpose, see SECURITY.md).
  run(uv, ["pip", "install", "--python", venvPy(evenv), "-q", "--no-deps", "-r", lock]);
  console.log(`  ✓ ${eng} ready (models download on first use, ~1–3 GB)`);
}

// --- Blender MCP (optional) ---
if (a.blender) {
  step("Blender MCP");
  const bvenv = path.join(ROOT, "blender-mcp", ".venv");
  if (!fs.existsSync(venvPy(bvenv))) run(uv, ["venv", "--seed", "--python", "3.12", bvenv]);
  // pip, not uvx: uv's temp build dirs hit an os error 32 file lock on pywin32 here (see LESSONS)
  run(venvPy(bvenv), ["-m", "pip", "install", "-q", "mcp-for-blender"]);
  const exe = path.join(bvenv, win ? "Scripts/mcp-for-blender.exe" : "bin/mcp-for-blender");
  console.log(`  ✓ server: ${exe}`);
  console.log("  Next (manual, see docs/maintain/LESSONS.md → Blender): install-addon with BLENDERMCP_ADDONS_DIR, enable it, then");
  console.log(`    claude mcp add blender -s user -- "${exe}"`);
}

installSkill();
// live progress bars beside the chat in Claude Code, for every render, voicing and audit
if (!a["no-jobs-pane"]) {
  step("installing the jobs pane (Claude Code plugin)");
  installJobsPane(ROOT);
}
// the one command on PATH (es install: a launcher in ~/.explainer-studio/bin + that folder on the user's PATH)
if (!a["no-path"]) run("node", [path.join(ROOT, "es.mjs"), "install"], { allowFail: true });
console.log("\n✔ Explainer Studio is set up. Open a new terminal and type  es help   (docs: README.md, AGENTS.md)");
