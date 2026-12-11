#!/usr/bin/env node
// Run the framework's unit tests.
//   TypeScript (kit/tests/*.test.ts): bundled with the project's esbuild (resolving react/remotion/three from
//   that project), then run with node:test. Node tools (tools/tests/*.test.mjs): node:test directly.
//   Python (audio/tests/test_*.py): unittest in the audio venv.
//
//   node tools/maintain/test.mjs [--project <studio>]   (default: showcase/studio)
//   --only kit|tools|py                                one suite (test-guard --mutate uses it to stay fast)
//   The suites and each Python test module run side by side (ES_JOBS=<n> caps how many at once).
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { cores, die, parseArgs, pooled, spawnBuffered, userState } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";

const a = parseArgs();
const only = a.only ?? null;
if (only && !["kit", "tools", "py"].includes(only)) die(`--only takes kit, tools or py (got ${only})`);
const want = (s) => !only || only === s;
const project = path.resolve(a.project ?? path.join(ROOT, "showcase", "studio"));
const req = createRequire(path.join(project, "package.json"));
let esbuild;
try {
  esbuild = req("esbuild");
} catch {
  die(`esbuild not found in ${project}/node_modules (it ships with Remotion; run npm install there)`);
}
const out = path.join(ROOT, ".test-build");
fs.rmSync(out, { recursive: true, force: true });
const tests = want("kit") ? fs.readdirSync(path.join(ROOT, "kit", "tests")).filter((f) => f.endsWith(".test.ts")) : [];
if (tests.length)
  await esbuild.build({
    entryPoints: tests.map((f) => path.join(ROOT, "kit", "tests", f)),
    outdir: out,
    bundle: true,
    platform: "node",
    format: "esm",
    outExtension: { ".js": ".mjs" },
    jsx: "automatic",
    nodePaths: [path.join(project, "node_modules")],
    logLevel: "warning",
    // node built-ins stay external; everything else is bundled from the project
    external: ["node:*"],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  });
// The suites (and each Python test module) are separate processes: run them side by side, then print each one's
// output whole, in a fixed order, so the log reads as if they had run one after another. Same tests, same checks.
const jobs = []; // [label, thunk]
if (tests.length)
  jobs.push(["kit", () => spawnBuffered(process.execPath, ["--test", "--test-reporter=spec", ...fs.readdirSync(out).map((f) => path.join(out, f))])]);

const nodeDir = path.join(ROOT, "tools", "tests");
const nodeTests =
  want("tools") && fs.existsSync(nodeDir)
    ? fs
        .readdirSync(nodeDir)
        .filter((f) => f.endsWith(".test.mjs"))
        .map((f) => path.join(nodeDir, f))
    : [];
if (nodeTests.length) jobs.push(["tools", () => spawnBuffered(process.execPath, ["--test", "--test-reporter=spec", ...nodeTests])]);

const py = path.join(ROOT, "audio", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const pyPath = fs.existsSync(py) ? py : (process.env.PYTHON ?? "python");
const pyDir = path.join(ROOT, "audio", "tests");
if (want("py"))
  for (const f of fs
    .readdirSync(pyDir)
    .filter((f) => /^test_.*\.py$/.test(f))
    .sort())
    jobs.push([`py ${f}`, () => spawnBuffered(pyPath, ["-m", "unittest", "-v", `tests.${f.slice(0, -3)}`], { cwd: path.join(ROOT, "audio") })]);

// start the slowest first (times from the last run, ~/.explainer-studio/cache/test-times.json), so the longest module
// isn't the one left running alone at the end; printing stays in the fixed order above
const timesFile = path.join(userState(), "cache", "test-times.json");
let times = {};
try {
  times = JSON.parse(fs.readFileSync(timesFile, "utf8"));
} catch {
  /* first run: the order above */
}
const order = jobs.map((_, i) => i).sort((x, y) => (times[jobs[y][0]] ?? 0) - (times[jobs[x][0]] ?? 0));
const timed = (i) => async () => {
  const t0 = Date.now();
  const r = await jobs[i][1]();
  times[jobs[i][0]] = (Date.now() - t0) / 1000;
  return r;
};
const ran = await pooled(
  order.map((i) => timed(i)),
  // each Python test process holds numpy/scipy/librosa (≈ 300 MB): never more at once than free memory takes,
  // or the machine pages and everything slows down
  Math.max(2, Math.min(cores(), Math.floor(os.freemem() / 300e6))),
);
const results = [];
order.forEach((i, k) => (results[i] = ran[k]));
try {
  fs.mkdirSync(path.dirname(timesFile), { recursive: true });
  fs.writeFileSync(timesFile, JSON.stringify(times, null, 2));
} catch {
  /* only an ordering hint */
}
fs.rmSync(out, { recursive: true, force: true });
let failed = false;
results.forEach((r, i) => {
  process.stdout.write(r.out);
  if (r.status !== 0) {
    failed = true;
    console.error(`✖ ${jobs[i][0]} failed`);
  }
});
if (failed) die("tests failed");
console.log(only ? `✔ ${only} tests pass` : "✔ all tests pass");
