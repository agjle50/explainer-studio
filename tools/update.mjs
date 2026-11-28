#!/usr/bin/env node
// Update this framework from its git remote, safely, and redo only the setup steps that the update needs.
// Runs locally: no Claude usage beyond reading its short summary.
//
//   node tools/update.mjs --check        how many updates are waiting (fetch only; doctor uses this)
//   node tools/update.mjs                pull (fast-forward only) → targeted setup → checks → what's new
//   node tools/update.mjs --projects     also typecheck + smoke-test every registered project afterwards
//
// Safety: refuses when the framework has uncommitted changes (commit or stash first, nothing is overwritten) or when
// the history diverged (no merges or rebases are done for you). Every step it runs is printed.
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs, projectRegistry, run } from "./lib.mjs";
import { ROOT } from "./remotion.mjs";

const a = parseArgs();
const git = (...args) => run("git", args, { capture: true, allowFail: true, cwd: ROOT });
const out = (r) => (r.stdout ?? "").trim();
if (git("rev-parse", "--is-inside-work-tree").status !== 0) die("this framework folder is not a git clone");
const upstream = out(git("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"));
if (!upstream) {
  if (a.check) {
    console.log(JSON.stringify({ remote: false }));
    process.exit(0);
  }
  die("no upstream branch: set one with  git branch -u origin/<branch>");
}

// fetch with a timeout so an offline machine never hangs a session
const fetched = run("git", ["fetch", "--quiet"], { capture: true, allowFail: true, cwd: ROOT, timeout: 15000 });
const behind = Number(out(git("rev-list", "--count", "HEAD..@{u}")) || 0);
const ahead = Number(out(git("rev-list", "--count", "@{u}..HEAD")) || 0);
const version = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
if (a.check) {
  console.log(JSON.stringify({ version, behind, ahead, offline: fetched.status !== 0 }));
  process.exit(0);
}
if (fetched.status !== 0) die("couldn't reach the remote (offline?)");
if (behind === 0) {
  console.log(`✔ up to date (v${version})${ahead ? ` · ${ahead} local commit(s) not pushed yet` : ""}`);
  process.exit(0);
}
if (out(git("status", "--porcelain"))) die("the framework has uncommitted changes: commit them (or git stash) first, then update");
if (ahead > 0) die(`your branch and ${upstream} have diverged (${ahead} local, ${behind} new): merge or rebase by hand, then re-run`);

const before = out(git("rev-parse", "HEAD"));
console.log(`▶ pulling ${behind} update(s) from ${upstream}`);
run("git", ["pull", "--ff-only", "--quiet"], { cwd: ROOT });
const after = out(git("rev-parse", "HEAD"));
const changed = out(git("diff", "--name-only", before, after))
  .split(/\r?\n/)
  .filter(Boolean);
const touched = (re) => changed.some((f) => re.test(f));

// redo only what the update needs (each step is idempotent)
const steps = [];
if (touched(/^audio\/requirements|^tools\/setup\.mjs$|^audio\/ambience\.py$/))
  steps.push(["setup (audio env, models, ambience)", ["node", [path.join(ROOT, "tools", "setup.mjs"), "--no-vendor"]]]);
else if (touched(/^skill\//)) steps.push(["skill", ["node", [path.join(ROOT, "tools", "setup.mjs"), "--skill"]]]);
if (touched(/^showcase\/studio\/package(-lock)?\.json$/)) steps.push(["showcase packages", ["npm", ["ci", "--prefix", path.join(ROOT, "showcase", "studio")]]]);
if (touched(/^vendor\.json$/)) steps.push(["vendor toolkits", ["node", [path.join(ROOT, "tools", "setup.mjs")]]]);
for (const [label, [cmd, args]] of steps) {
  console.log(`▶ ${label}`);
  run(cmd, args, { allowFail: true });
}
console.log("▶ framework check");
const ok = run("node", [path.join(ROOT, "tools", "check.mjs"), "--project", path.join(ROOT, "showcase", "studio")], { allowFail: true }).status === 0;

// projects: kit version changes mean their package.json must follow (check.mjs says exactly what)
const projects = projectRegistry.list();
if (touched(/^kit\/package\.json$/) && projects.length)
  console.log(`⚠ kit dependency versions changed: run  npm install  in each project (check.mjs lists the exact versions):\n  ${projects.join("\n  ")}`);
if (a.projects)
  for (const p of projects) {
    console.log(`▶ project ${p}`);
    run("node", [path.join(ROOT, "tools", "check.mjs"), "--project", p], { allowFail: true });
    run("node", [path.join(ROOT, "tools", "smoke.mjs"), "--project", p], { allowFail: true });
  }

// what's new: the changelog lines this update added
const log = out(git("diff", "--unified=0", before, after, "--", "docs/CHANGELOG.md"))
  .split(/\r?\n/)
  .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
  .map((l) => l.slice(1))
  .join("\n");
const newVersion = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
console.log(`\n${ok ? "✔" : "✖"} updated v${version} → v${newVersion} (${changed.length} files)${ok ? "" : ": framework check failed, see above"}`);
if (log) console.log(`\nWhat's new:\n${log}`);
process.exit(ok ? 0 : 1);
