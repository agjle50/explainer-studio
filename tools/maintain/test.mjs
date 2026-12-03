#!/usr/bin/env node
// Run the framework's unit tests.
//   TypeScript (kit/tests/*.test.ts): bundled with the project's esbuild (resolving react/remotion/three from
//   that project), then run with node:test. Node tools (tools/tests/*.test.mjs): node:test directly.
//   Python (audio/tests/test_*.py): unittest in the audio venv.
//
//   node tools/maintain/test.mjs [--project <studio>]   (default: showcase/studio)
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { die, parseArgs, run } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";

const a = parseArgs();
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
const tests = fs.readdirSync(path.join(ROOT, "kit", "tests")).filter((f) => f.endsWith(".test.ts"));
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
let failed = false;
const ts = run("node", ["--test", "--test-reporter=spec", ...fs.readdirSync(out).map((f) => path.join(out, f))], { allowFail: true });
failed ||= ts.status !== 0;
fs.rmSync(out, { recursive: true, force: true });

const nodeDir = path.join(ROOT, "tools", "tests");
const nodeTests = fs.existsSync(nodeDir)
  ? fs
      .readdirSync(nodeDir)
      .filter((f) => f.endsWith(".test.mjs"))
      .map((f) => path.join(nodeDir, f))
  : [];
if (nodeTests.length) {
  const nt = run("node", ["--test", "--test-reporter=spec", ...nodeTests], { allowFail: true });
  failed ||= nt.status !== 0;
}

const py = path.join(ROOT, "audio", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const pyPath = fs.existsSync(py) ? py : (process.env.PYTHON ?? "python");
const pt = run(pyPath, ["-m", "unittest", "discover", "-s", path.join(ROOT, "audio", "tests"), "-v"], { allowFail: true, cwd: path.join(ROOT, "audio") });
failed ||= pt.status !== 0;
if (failed) die("tests failed");
console.log("✔ all tests pass");
