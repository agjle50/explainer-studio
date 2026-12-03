#!/usr/bin/env node
// Are the tests real? (docs/maintain/PHILOSOPHY.md §5) Agents sometimes "fix" a failing test by weakening it. This
// guard makes that visible and fails the check:
//   1. scan: no .skip / .only / todo / xit, no test without an assertion, no unexplained skip
//   2. baseline: no test file lost tests since tools/tests/baseline.json (a drop needs --accept "reason", logged there)
//   3. --mutate: break the real code on purpose (tools/tests/mutations.json), one break at a time, and require the
//      tests to FAIL for each; every file is restored afterwards, also on a crash or Ctrl-C, and after a hard kill by the next run
//
//   node tools/maintain/test-guard.mjs                    scan + baseline (fast; es check runs this)
//   node tools/maintain/test-guard.mjs --mutate           + mutation check (es audit runs this)
//   node tools/maintain/test-guard.mjs --mutate --match <text>   only the bugs whose name contains <text> (checking new ones)
//   node tools/maintain/test-guard.mjs --accept "reason"  record the current counts as the new baseline
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../lib/remotion.mjs";
import { die, parseArgs } from "../lib/lib.mjs";
import { forget, recover, remember } from "./guard-journal.mjs";
import { jobNote } from "../render/jobs.mjs";

const a = parseArgs();
// a mutation run killed hard can leave a deliberate bug in a file: put it back first (every guard run, es check too)
const fixed = recover();
if (fixed) console.log(`⚠ restored ${path.relative(ROOT, fixed)}: a stopped mutation run had left a deliberate bug in it`);
const BASE = path.join(ROOT, "tools", "tests", "baseline.json");
const MUT = path.join(ROOT, "tools", "tests", "mutations.json");
const DIRS = [
  ["kit/tests", /\.test\.tsx?$/],
  ["tools/tests", /\.test\.mjs$/],
  ["audio/tests", /^test_.*\.py$/],
];
const files = DIRS.flatMap(([d, re]) =>
  fs.existsSync(path.join(ROOT, d))
    ? fs
        .readdirSync(path.join(ROOT, d))
        .filter((f) => re.test(f))
        .map((f) => `${d}/${f}`)
    : [],
);
const problems = [];
const counts = {};

// ---- 1. scan --------------------------------------------------------------------------------------------------
for (const rel of files) {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const py = rel.endsWith(".py");
  if (py) {
    // a test's body is every line indented deeper than its `def` (nested helper functions included)
    const lines = src.split(/\r?\n/);
    const tests = [];
    lines.forEach((l, i) => {
      const m = l.match(/^(\s*)def (test_\w+)\(self[^)]*\):/);
      if (!m) return;
      let j = i + 1;
      while (j < lines.length && (!lines[j].trim() || lines[j].match(/^\s*/)[0].length > m[1].length)) j++;
      tests.push([null, m[2], lines.slice(i + 1, j).join("\n")]);
    });
    counts[rel] = tests.length;
    for (const [, name, body] of tests) if (!/self\.(assert|fail)|\bassert\b|raises/.test(body)) problems.push(`${rel}: ${name} has no assertion`);
    for (const m of src.matchAll(/@unittest\.(skip\w*)\(([^\n]*)/g))
      if (!/skipUnless|skipIf/.test(m[1])) problems.push(`${rel}: unconditional @unittest.${m[1]}`);
    for (const m of src.matchAll(/self\.skipTest\(/g)) problems.push(`${rel}: skipTest() at ${src.slice(0, m.index).split("\n").length}`);
    continue;
  }
  for (const m of src.matchAll(/\b(it|test|describe)\.(skip|only|todo)\(|\b(xit|xdescribe|xtest)\(|\{\s*(skip|only|todo)\s*:/g))
    problems.push(`${rel}:${src.slice(0, m.index).split("\n").length} ${m[0].trim()} (skipped or focused test)`);
  // helpers that assert count as assertions (near, assertCovers, ...)
  const helpers = [...src.matchAll(/(?:const|function)\s+(\w+)\s*=?\s*(?:\([^)]*\)|\w+)\s*(?:=>)?[^\n]*\n?[^\n]*assert/g)].map((m) => m[1]);
  const assertRe = new RegExp(`\\bassert\\b|\\bexpect\\(|\\b(${helpers.join("|") || "\\b_none_\\b"})\\(`);
  const tests = [...src.matchAll(/\b(?:it|test)\(\s*(["'`])(.+?)\1/g)];
  counts[rel] = tests.length;
  tests.forEach((m, i) => {
    const body = src.slice(m.index, i + 1 < tests.length ? tests[i + 1].index : src.length);
    if (!assertRe.test(body)) problems.push(`${rel}: "${m[2]}" has no assertion`);
  });
}

// ---- 2. baseline ----------------------------------------------------------------------------------------------
const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, "utf8")) : { counts: {}, log: [] };
if (a.accept !== undefined) {
  if (typeof a.accept !== "string" || a.accept.trim().length < 10) {
    console.log('✖ --accept needs a real reason, e.g. --accept "removed the v1 audio planner; its tests moved to render-plan"');
    process.exit(1);
  }
  const drops = Object.entries(base.counts)
    .filter(([f, n]) => (counts[f] ?? 0) < n)
    .map(([f, n]) => `${f} ${n}→${counts[f] ?? 0}`);
  base.log.push({ date: new Date().toISOString().slice(0, 10), reason: a.accept.trim(), drops });
  base.counts = counts;
  fs.writeFileSync(BASE, `${JSON.stringify(base, null, 2)}\n`);
  console.log(`✔ baseline recorded (${Object.values(counts).reduce((x, y) => x + y, 0)} tests)${drops.length ? `; drops logged: ${drops.join(", ")}` : ""}`);
  process.exit(0);
}
for (const [f, n] of Object.entries(base.counts)) {
  if (!(f in counts)) problems.push(`${f}: test file removed (it had ${n} tests)`);
  else if (counts[f] < n) problems.push(`${f}: ${n} → ${counts[f]} tests (fewer than the baseline)`);
}
const grown = Object.entries(counts).filter(([f, n]) => n > (base.counts[f] ?? 0));
if (grown.length && !problems.length) {
  // more tests is always fine: raise the baseline so they can't silently disappear later
  base.counts = { ...base.counts, ...Object.fromEntries(grown) };
  fs.writeFileSync(BASE, `${JSON.stringify(base, null, 2)}\n`);
}
const total = Object.values(counts).reduce((x, y) => x + y, 0);
if (problems.length) {
  for (const p of problems) console.log(`✖ ${p}`);
  console.log(`✖ tests not real or weakened (${problems.length}). Fix the test, never weaken it; a deliberate drop: test-guard --accept "reason"`);
  process.exit(1);
}
console.log(`✔ tests are real: ${total} tests in ${files.length} files, none skipped or empty, none lost since the baseline`);

// ---- 3. mutations ---------------------------------------------------------------------------------------------
if (!a.mutate) process.exit(0);
const muts = JSON.parse(fs.readFileSync(MUT, "utf8")).mutations.filter((m) => !a.match || m.name.includes(a.match));
if (!muts.length) die(`no deliberate bug named like "${a.match}"`);
const venvPy = path.join(ROOT, "audio", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
// a py bug runs only its own test modules (audio/tests/test_x.py → tests.test_x); without `tests`, the whole suite
const pyArgs = (m) =>
  m.tests?.length ? ["-m", "unittest", ...m.tests.map((t) => `tests.${path.basename(t, ".py")}`)] : ["-m", "unittest", "discover", "-s", "tests"];
const runTests = (m) => {
  if (m.run === "py")
    return spawnSync(fs.existsSync(venvPy) ? venvPy : "python", pyArgs(m), {
      cwd: path.join(ROOT, "audio"),
      encoding: "utf8",
      timeout: 300000,
    });
  if (m.run === "kit")
    return spawnSync(process.execPath, [path.join(ROOT, "tools/maintain/test.mjs"), "--only", "kit"], { cwd: ROOT, encoding: "utf8", timeout: 600000 });
  if (m.run === "all") return spawnSync(process.execPath, [path.join(ROOT, "tools/maintain/test.mjs")], { cwd: ROOT, encoding: "utf8", timeout: 600000 });
  return spawnSync(process.execPath, ["--test", ...m.tests], { cwd: ROOT, encoding: "utf8", timeout: 300000 });
};
const restore = new Map();
const putBack = () => {
  for (const [f, s] of restore) fs.writeFileSync(f, s);
  restore.clear();
  forget();
};
process.on("SIGINT", () => {
  putBack();
  process.exit(130);
});
// Before any bug: every test target must PASS on the real code. A target that already fails (or doesn't even parse)
// would make every bug look "caught".
const targets = new Map();
for (const m of muts) targets.set(JSON.stringify([m.run, m.run === "kit" || m.run === "all" ? [] : (m.tests ?? [])]), m);
for (const m of targets.values()) {
  const r = runTests(m);
  if (r.status !== 0) {
    const what = m.run === "kit" || m.run === "all" ? m.run : (m.tests ?? ["audio/tests"]).join(", ");
    console.log(`✖ the tests fail with no bug in place (${what}): fix them first, or every deliberate bug looks caught`);
    console.log(`  ${((r.stdout ?? "") + (r.stderr ?? "")).trim().split(/\r?\n/).slice(-4).join("\n  ")}`);
    process.exit(1);
  }
}
let missed = 0;
const note = jobNote(); // under es audit: "deliberate bug 12 of 47", so the long step never looks stalled
for (const [i, m] of muts.entries()) {
  note(`deliberate bug ${i + 1} of ${muts.length}: ${m.name}`);
  const file = path.join(ROOT, m.file);
  const orig = fs.readFileSync(file, "utf8");
  if (orig.split(m.from).length !== 2) {
    console.log(`✖ mutation "${m.name}": its pattern is no longer in ${m.file} exactly once (update tools/tests/mutations.json)`);
    missed++;
    continue;
  }
  restore.set(file, orig);
  remember(file, orig); // before the break: survives a hard kill (guard-journal.mjs)
  try {
    fs.writeFileSync(file, orig.replace(m.from, m.to));
    const r = runTests(m);
    if (r.status === 0) {
      missed++;
      console.log(`✖ MISSED  ${m.name} (${m.file}): the tests still pass with this bug`);
    }
  } finally {
    putBack();
  }
}
if (missed) {
  console.log(`✖ ${missed} of ${muts.length} deliberate bugs not caught: the tests have holes`);
  process.exit(1);
}
console.log(`✔ all ${muts.length} deliberate bugs caught by the tests`);
