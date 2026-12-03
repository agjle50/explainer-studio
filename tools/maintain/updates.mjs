// What has a newer version than the framework uses (es audit's "updates" step). It only reports; nothing is updated
// here: an update is a change like any other (tested, audited, and the user agrees). Network: npm, PyPI, Hugging Face.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "../lib/lib.mjs";

const major = (v) =>
  Number(
    String(v ?? "")
      .replace(/^[^\d]*/, "")
      .split(".")[0],
  );

/** `npm outdated --json` → { count, major: [names whose newest version is a new major] }. */
export function parseNpmOutdated(json) {
  let o = {};
  try {
    o = JSON.parse(json || "{}");
  } catch {
    return { count: 0, major: [], error: true };
  }
  const names = Object.keys(o);
  return { count: names.length, major: names.filter((n) => major(o[n].latest) > major(o[n].current)) };
}

/** `pip list --outdated --format=json` → { count, names }. */
export function parsePipOutdated(json) {
  let l = [];
  try {
    l = JSON.parse(json || "[]");
  } catch {
    return { count: 0, names: [], error: true };
  }
  return { count: l.length, names: l.map((p) => `${p.name} ${p.version}→${p.latest_version}`) };
}

/** Pinned Hugging Face models in audio/engines/worker.py: [{ name, repo, revision }]. */
export function modelPins(src) {
  const out = [];
  const re = /^([A-Z0-9_]+) = \{\s*\n\s*"repo": "([^"]+)",\s*\n\s*"revision": "([0-9a-f]{40})"/gm;
  for (const m of src.matchAll(re)) out.push({ name: m[1], repo: m[2], revision: m[3] });
  return out;
}

export function npmOutdated(dir) {
  // npm exits 1 when something is outdated: the JSON is still on stdout
  return parseNpmOutdated(run("npm", ["outdated", "--json"], { cwd: dir, capture: true, allowFail: true }).stdout);
}

let uvBin;
/** uv, found like tools/setup/setup.mjs does: on PATH, else in Python's --user scripts folder. null when missing. */
export function findUv() {
  if (uvBin !== undefined) return uvBin;
  const ok = (b) => run(b, ["--version"], { capture: true, allowFail: true }).status === 0;
  uvBin = ok("uv") ? "uv" : null;
  if (!uvBin) {
    const r = run("python", ["-c", "import sysconfig,os;print(os.path.join(sysconfig.get_path('scripts',f'{os.name}_user'),'uv'))"], {
      capture: true,
      allowFail: true,
    });
    const b = (r.stdout ?? "").trim();
    uvBin = b && ok(b) ? b : null;
  }
  return uvBin;
}

/** Outdated packages of one venv. The venvs are built by uv and have no pip, so uv asks; a lookup that can't run is
 * an error (reported as "can't check"), never a silent "up to date". */
export function pipOutdated(py) {
  const uv = findUv();
  const r = uv
    ? run(uv, ["pip", "list", "--outdated", "--format", "json", "--python", py], { capture: true, allowFail: true })
    : run(py, ["-m", "pip", "list", "--outdated", "--format=json", "--disable-pip-version-check"], { capture: true, allowFail: true });
  if (r.status !== 0) return { count: 0, names: [], error: true };
  return parsePipOutdated(r.stdout);
}

export async function hfLatest(repo) {
  const r = await fetch(`https://huggingface.co/api/models/${repo}`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()).sha;
}

/** The newest release of a PyPI package (for the security exceptions' watch list). */
export async function pypiLatest(name) {
  const r = await fetch(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()).info.version;
}

/** The jobs panel add-on: the version in the repo vs the one Claude Code has installed (null when not installed). */
export function panelVersions(root) {
  const read = (f) => {
    try {
      return JSON.parse(fs.readFileSync(f, "utf8")).version;
    } catch {
      return null;
    }
  };
  const source = read(path.join(root, "addons", "claude-jobs-panel", ".claude-plugin", "plugin.json"));
  const cache = path.join(os.homedir(), ".claude", "plugins", "cache", "explainer-studio", "explainer-jobs");
  let installed = null;
  if (fs.existsSync(cache)) {
    const vs = fs.readdirSync(cache).filter((v) => /^\d+\.\d+\.\d+$/.test(v));
    vs.sort((x, y) =>
      x
        .split(".")
        .map(Number)
        .reduce((d, n, i) => d || n - Number(y.split(".")[i]), 0),
    );
    installed = vs.pop() ?? null;
  }
  return { source, installed };
}
