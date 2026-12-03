#!/usr/bin/env node
// Framework self-check. Run after changing the kit, packs, audio tools or tools.
//
//   node tools/maintain/check.mjs --project "<project>/studio" [--still <comp>]
//
// 1. TypeScript: typechecks kit + every pack through the project (it maps @kit/@pack paths)
// 2. Python: compiles every audio/*.py and audio/engines/*.py
// 3. Node tools: syntax-checks every tools/*.mjs
// 4. JSON: parses vendor.json, audio/pronunciations.json and checks regexes compile (no stray backspaces)
// 5. Unit tests (tools/maintain/test.mjs), formatting (prettier --check), kit/script lint, engine imports; --no-tests / --no-engines to skip
// 6. Optional smoke still of a composition
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { die, parseArgs, run } from "../lib/lib.mjs";
import { toolPath } from "../lib/paths.mjs";
import { jobNote } from "../render/jobs.mjs";

const a = parseArgs();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const results = [];
const note = jobNote(); // under es audit: which check is running, so the step never looks stalled
const step = (name, fn) => {
  note(`check: ${name}`);
  try {
    fn();
    results.push(["✔", name]);
  } catch (e) {
    results.push(["✖", `${name}: ${String(e.message).split("\n")[0]}`]);
  }
};

if (a.project) step("typecheck kit + packs (via project)", () => run("npx", ["tsc", "--noEmit"], { cwd: path.resolve(a.project) }));
else results.push(["–", "typecheck skipped (pass --project <studio>)"]);

const venvPy = path.join(ROOT, "audio", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const py = fs.existsSync(venvPy) ? venvPy : (process.env.PYTHON ?? "python"); // CI has no audio venv
const pyFiles = [
  ...fs
    .readdirSync(path.join(ROOT, "audio"))
    .filter((f) => f.endsWith(".py"))
    .map((f) => path.join(ROOT, "audio", f)),
];
const eng = path.join(ROOT, "audio", "engines");
if (fs.existsSync(eng))
  pyFiles.push(
    ...fs
      .readdirSync(eng)
      .filter((f) => f.endsWith(".py"))
      .map((f) => path.join(eng, f)),
  );
step(`python compiles (${pyFiles.length} files)`, () => run(py, ["-m", "py_compile", ...pyFiles]));

const mjs = [
  "",
  ...fs
    .readdirSync(path.join(ROOT, "tools"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "fixtures")
    .map((d) => d.name),
].flatMap((d) =>
  fs
    .readdirSync(path.join(ROOT, "tools", d))
    .filter((f) => f.endsWith(".mjs"))
    .map((f) => path.join(d, f)),
);
mjs.push("../es.mjs");
step(`node tools parse (${mjs.length} files)`, () => mjs.forEach((f) => run("node", ["--check", path.join(ROOT, "tools", f)])));

step("docs integrity (links + file references)", () => run("node", [toolPath("lint-docs.mjs")], { capture: true }));
step("API index up to date (docs/reference/API.md, generated)", () => run("node", [toolPath("catalog-gen.mjs"), "--check"], { capture: true }));
step("kit lint (unstable hook deps, non-determinism)", () => run("node", [toolPath("lint-kit.mjs")], { capture: true }));

step("script linter on the template (docs/reference/templates/script-template.md)", () =>
  run("node", [toolPath("script-lint.mjs"), path.join(ROOT, "docs", "reference", "templates", "script-template.md")], { capture: true }),
);
// the human-voice rules must keep firing: every planted pattern in the fixture has to be flagged
step("script linter catches planted AI-writing patterns (tools/fixtures/slop-script.md)", () => {
  const out = run("node", [toolPath("script-lint.mjs"), path.join(ROOT, "tools", "fixtures", "slop-script.md")], { capture: true }).stdout;
  const want = [
    "§2 ",
    "§3 ",
    "§4 ",
    "§5 ",
    "§9 ",
    "§12 ",
    "§13 ",
    "§15 ",
    "§16 ",
    "§17 ",
    "§18 ",
    "§22 ",
    "§23 ",
    "§25 ",
    "three sentences in a row",
    "serves/stands as",
  ];
  const missing = want.filter((w) => !out.includes(w));
  if (missing.length) throw new Error(`script-lint no longer flags: ${missing.join(", ")}`);
});

// Python lint: undefined names, syntax errors, likely bugs (py_compile can't see these)
const ruffVenv = path.join(ROOT, "audio", ".venv", process.platform === "win32" ? "Scripts/ruff.exe" : "bin/ruff");
const ruff = fs.existsSync(ruffVenv) ? ruffVenv : "ruff";
step("python lint (ruff F/E9/B)", () =>
  run(ruff, ["check", "--quiet", "--select", "F,E9,B", "--ignore", "B008,B905,B007", "--line-length", "200", "--exclude", "audio/engines/*/.venv", "audio"], {
    cwd: ROOT,
    capture: true,
  }),
);

// TTS engine smoke test: an engine venv can break without any code change (e.g. a dependency upgrade removed
// pkg_resources and Chatterbox's watermarker silently became None). Import through the worker, no synthesis.
const cbPy = path.join(ROOT, "audio", "engines", "chatterbox", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
if (fs.existsSync(cbPy) && !a["no-engines"])
  step("chatterbox engine imports (worker shim + watermarker)", () =>
    run(
      cbPy,
      [
        "-W",
        "ignore",
        "-c",
        "import sys;sys.path.insert(0,sys.argv[1]);import worker;worker._pkg_resources_shim();import perth;assert perth.PerthImplicitWatermarker,'watermarker import failed';import chatterbox.tts",
        path.join(ROOT, "audio", "engines"),
      ],
      { capture: true },
    ),
  );

step("vendor.json parses", () => JSON.parse(fs.readFileSync(path.join(ROOT, "vendor.json"), "utf8")));
step("pronunciations: valid regexes, no backspace chars", () => {
  const raw = fs.readFileSync(path.join(ROOT, "audio", "pronunciations.json"), "utf8");
  const rules = JSON.parse(raw);
  for (const [pat] of rules) {
    if (pat.includes("\b")) throw new Error(`backspace char in ${JSON.stringify(pat)} — use \\\\b`);
  }
  run(py, [
    "-c",
    "import json,re,sys;[re.compile(p) for p,_ in json.load(open(sys.argv[1],encoding='utf8'))]",
    path.join(ROOT, "audio", "pronunciations.json"),
  ]);
});

// the project uses the versions the kit is tested with (kit/package.json)
if (a.project) {
  step("project versions match kit/package.json", () => {
    const kit = JSON.parse(fs.readFileSync(path.join(ROOT, "kit", "package.json"), "utf8"));
    const bad = [];
    const num = (v) => v.split(/[.-]/).slice(0, 3).map(Number);
    for (const [name, want] of Object.entries(kit.peerDependencies)) {
      const f = path.join(path.resolve(a.project), "node_modules", ...name.split("/"), "package.json");
      if (!fs.existsSync(f)) {
        bad.push(`${name} missing`);
        continue;
      }
      const got = JSON.parse(fs.readFileSync(f, "utf8")).version;
      const [g, w] = [num(got), num(want.replace(/^\^/, ""))];
      const ok = want.startsWith("^") ? g[0] === w[0] && (g[1] > w[1] || (g[1] === w[1] && g[2] >= w[2])) : got === want;
      if (!ok) bad.push(`${name} ${got} (kit: ${want})`);
    }
    // non-commercial-only packages (lygia): optional, but when installed it must be the tested version
    for (const [name, want] of Object.entries(kit.nonCommercialPeers ?? {})) {
      const f = path.join(path.resolve(a.project), "node_modules", ...name.split("/"), "package.json");
      if (!fs.existsSync(f)) continue;
      const got = JSON.parse(fs.readFileSync(f, "utf8")).version;
      if (got !== want) bad.push(`${name} ${got} (kit: ${want})`);
    }
    // the kit's security pins must be in the project's package.json (npm applies them on install)
    const pkg = JSON.parse(fs.readFileSync(path.join(path.resolve(a.project), "package.json"), "utf8"));
    for (const [name, want] of Object.entries(kit.overrides ?? {}))
      if (pkg.overrides?.[name] !== want)
        bad.push(`override ${name} ${pkg.overrides?.[name] ?? "missing"} (kit: ${want}; tools/setup/new-project.mjs adds it)`);
    if (bad.length) throw new Error(bad.join(", "));
  });
}

// unit tests (TS via the project's esbuild + node:test, Python via unittest)
if (!a["no-tests"])
  step("tests are real (no skips, no empty tests, none lost: test-guard)", () => run("node", [toolPath("test-guard.mjs")], { capture: true }));
step("unit tests (kit + audio)", () => run("node", [toolPath("test.mjs"), ...(a.project ? ["--project", path.resolve(a.project)] : [])], { capture: true }));

// formatting (Prettier from the project, else the showcase's pinned one, so a framework-only check formats too)
{
  const bin = (d) => path.join(d, "node_modules", ".bin", process.platform === "win32" ? "prettier.cmd" : "prettier");
  const prettier = [a.project && bin(path.resolve(a.project)), bin(path.join(ROOT, "showcase", "studio"))].find((p) => p && fs.existsSync(p));
  if (fs.existsSync(prettier))
    step("formatting (prettier --check)", () =>
      run(
        prettier,
        ["--check", "--log-level", "warn", "kit/**/*.{ts,tsx}", "packs/**/*.{ts,tsx}", "tools/**/*.mjs", "es.mjs", "showcase/studio/src/**/*.{ts,tsx}"],
        {
          cwd: ROOT,
          capture: true,
        },
      ),
    );
}

if (a.project && a.still) {
  const out = path.join(ROOT, ".check-still.png");
  step(`smoke still: ${a.still}`, () => run("npx", ["remotion", "still", a.still, out, "--frame=0", "--log=error"], { cwd: path.resolve(a.project) }));
  fs.rmSync(out, { force: true });
}

for (const [s, m] of results) console.log(`${s} ${m}`);
if (results.some(([s]) => s === "✖")) die("framework check failed");
console.log("✔ framework OK");
