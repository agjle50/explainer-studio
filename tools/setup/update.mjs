#!/usr/bin/env node
// Update this framework from its git remote, safely, and redo only the setup steps that the update needs.
// Runs locally: no Claude usage beyond reading its short summary.
//
//   node tools/setup/update.mjs --check        how many updates are waiting (fetch only; doctor uses this)
//   node tools/setup/update.mjs                pull (fast-forward only) → targeted setup → checks → what's new
//   node tools/setup/update.mjs --projects     also typecheck + smoke-test every registered project afterwards
//   node tools/setup/update.mjs --rebase       when your local commits and the remote diverged: replay yours on top of the
//                                        new ones; tools/setup/resolve.mjs handles generated files, VERSION, changelog; it
//                                        stops on a real conflict and tells you how to continue or undo
//
// Safety: refuses when the framework has uncommitted changes (commit or stash first, nothing is overwritten); never
// merges or rebases unless you pass --rebase. Every step it runs is printed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { die, parseArgs, projectRegistry, run } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";
import { toolPath } from "../lib/paths.mjs";

const a = parseArgs();
export const UPDATE_CACHE = path.join(os.homedir(), ".explainer-studio", "update-check.json");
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
  const res = { version, behind, ahead, offline: fetched.status !== 0, checked: new Date().toISOString() };
  // es reads this cache to print its once-a-day "update available" line without waiting on the network
  try {
    if (!res.offline) fs.writeFileSync(UPDATE_CACHE, JSON.stringify(res));
  } catch {
    /* best effort */
  }
  console.log(JSON.stringify(res));
  process.exit(0);
}
if (fetched.status !== 0) die("couldn't reach the remote (offline?)");
if (behind === 0) {
  try {
    fs.writeFileSync(UPDATE_CACHE, JSON.stringify({ version, behind: 0, ahead, offline: false, checked: new Date().toISOString() }));
  } catch {
    /* best effort */
  }
  console.log(`✔ up to date (v${version})${ahead ? ` · ${ahead} local commit(s) not pushed yet` : ""}`);
  process.exit(0);
}
if (out(git("status", "--porcelain"))) die("the framework has uncommitted changes: commit them (or git stash) first, then update");
if (ahead > 0 && !a.rebase)
  die(
    `your branch and ${upstream} have diverged (${ahead} local, ${behind} new). To put your local commits on top of the new ones: node tools/setup/update.mjs --rebase`,
  );

const before = out(git("rev-parse", "HEAD"));
if (ahead > 0) {
  // only when asked: replay the local commits on top of the remote's, resolving what's mechanical at each stop
  console.log(`▶ rebasing ${ahead} local commit(s) onto ${behind} new one(s) from ${upstream} (undo any time: git rebase --abort)`);
  let r = git("rebase", "@{u}");
  while (r.status !== 0) {
    const res = run("node", [toolPath("resolve.mjs"), "--no-check"], { allowFail: true, cwd: ROOT });
    if (res.status !== 0)
      die(
        "the rebase stopped on a real conflict (shown above). Resolve it, `git add` the file, run node tools/setup/resolve.mjs, then git rebase --continue. Or undo everything: git rebase --abort",
      );
    r = run("git", ["-c", "core.editor=true", "rebase", "--continue"], { capture: true, allowFail: true, cwd: ROOT });
  }
} else {
  console.log(`▶ pulling ${behind} update(s) from ${upstream}`);
  run("git", ["pull", "--ff-only", "--quiet"], { cwd: ROOT });
}
const after = out(git("rev-parse", "HEAD"));
const changed = out(git("diff", "--name-only", before, after))
  .split(/\r?\n/)
  .filter(Boolean);
const touched = (re) => changed.some((f) => re.test(f));

// redo only what the update needs (each step is idempotent)
const steps = [];
if (touched(/^audio\/requirements|^tools\/setup\.mjs$|^audio\/ambience\.py$/))
  steps.push(["setup (audio env, models, ambience)", ["node", [toolPath("setup.mjs"), "--no-vendor"]]]);
else if (touched(/^skill\//)) steps.push(["skill", ["node", [toolPath("setup.mjs"), "--skill"]]]);
// the motion sound pack is generated, not stored: regenerate it when its synthesiser or presets changed
if (touched(/^audio\/sfxkit\.py$|^audio\/sfx_presets\.py$/))
  steps.push([
    "motion sound pack",
    [
      path.join(ROOT, "audio", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python"),
      [path.join(ROOT, "audio", "sfxkit.py"), "pack", "motion"],
    ],
  ]);
if (touched(/^showcase\/studio\/package(-lock)?\.json$/)) steps.push(["showcase packages", ["npm", ["ci", "--prefix", path.join(ROOT, "showcase", "studio")]]]);
// the jobs pane: Claude Code runs an installed copy, so refresh it when its folder changed (and Claude Code is here)
if (touched(/^addons\/claude-jobs-panel\/|^\.claude-plugin\//)) {
  const has = run("claude", ["plugin", "list"], { capture: true, allowFail: true, timeout: 30000 });
  if (has.status === 0 && /explainer-jobs@explainer-studio/.test(has.stdout ?? "")) {
    steps.push(["jobs pane source", ["claude", ["plugin", "marketplace", "update", "explainer-studio"]]]);
    steps.push(["jobs pane (Claude Code plugin; restart Claude Code to load it)", ["claude", ["plugin", "update", "explainer-jobs@explainer-studio"]]]);
  }
}
if (touched(/^vendor\.json$/)) steps.push(["vendor toolkits", ["node", [toolPath("setup.mjs")]]]);
for (const [label, [cmd, args]] of steps) {
  console.log(`▶ ${label}`);
  run(cmd, args, { allowFail: true });
}
console.log("▶ framework check");
const ok = run("node", [toolPath("check.mjs"), "--project", path.join(ROOT, "showcase", "studio")], { allowFail: true }).status === 0;

// projects: kit version changes mean their package.json must follow (check.mjs says exactly what)
const projects = projectRegistry.list();
if (touched(/^kit\/package\.json$/) && projects.length)
  console.log(`⚠ kit dependency versions changed: run  npm install  in each project (check.mjs lists the exact versions):\n  ${projects.join("\n  ")}`);
if (a.projects)
  for (const p of projects) {
    console.log(`▶ project ${p}`);
    run("node", [toolPath("check.mjs"), "--project", p], { allowFail: true });
    run("node", [toolPath("smoke.mjs"), "--project", p], { allowFail: true });
  }

// what's new: the changelog lines and change fragments this update added
const log = out(git("diff", "--unified=0", before, after, "--", "docs/maintain/CHANGELOG.md", "docs/maintain/changes"))
  .split(/\r?\n/)
  .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
  .map((l) => l.slice(1))
  .join("\n");
const newVersion = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
// up to date now: clear the waiting count so es stops showing its "update available" line
try {
  fs.writeFileSync(UPDATE_CACHE, JSON.stringify({ version: newVersion, behind: 0, ahead: 0, offline: false, checked: new Date().toISOString() }));
} catch {
  /* best effort */
}
console.log(`\n${ok ? "✔" : "✖"} updated v${version} → v${newVersion} (${changed.length} files)${ok ? "" : ": framework check failed, see above"}`);
if (log) console.log(`\nWhat's new:\n${log}`);
process.exit(ok ? 0 : 1);
