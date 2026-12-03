#!/usr/bin/env node
// Finish a merge or rebase of the framework: resolves the conflicts that have one right answer, and lays out the
// real ones clearly. Run it whenever git stops with conflicts (after `git merge`, `git pull`, `git rebase`, or
// `node tools/setup/update.mjs --rebase`).
//
//   node tools/setup/resolve.mjs              resolve what's mechanical, report what isn't, run the checks when clean
//   node tools/setup/resolve.mjs --no-check   skip the framework check at the end
//
// Mechanical (done for you):  generated files → regenerated (never hand-merged) · VERSION → the higher version ·
//   docs/maintain/CHANGELOG.md, docs/maintain/changes/* → both sides' lines kept · assets/sfx/lib/sources.json → both sides' entries.
// Real conflicts (code, docs): shown side by side. Resolve them by intent, not by picking a side blindly; when the two
// changes disagree about how something should look or work, ask the user (rule: never assume). Then run this again.
import fs from "node:fs";
import path from "node:path";
import { GENERATED, die, parseArgs, run } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";
import { toolPath } from "../lib/paths.mjs";

const a = parseArgs();
const git = (...args) => run("git", args, { capture: true, allowFail: true, cwd: ROOT });
const out = (r) => (r.stdout ?? "").trim();
if (git("rev-parse", "--is-inside-work-tree").status !== 0) die("not a git clone");
const gitDir = path.resolve(ROOT, out(git("rev-parse", "--git-dir")));
const state =
  fs.existsSync(path.join(gitDir, "rebase-merge")) || fs.existsSync(path.join(gitDir, "rebase-apply"))
    ? "rebase"
    : fs.existsSync(path.join(gitDir, "MERGE_HEAD"))
      ? "merge"
      : null;
const conflicted = out(git("diff", "--name-only", "--diff-filter=U"))
  .split(/\r?\n/)
  .filter(Boolean);
if (!state && !conflicted.length) {
  console.log("✔ no merge or rebase in progress, nothing to resolve");
  process.exit(0);
}
console.log(`▶ ${state ?? "conflicts"} in progress · ${conflicted.length} conflicted file(s)`);

const side = (n, f) => {
  const r = git("show", `:${n}:${f}`);
  return r.status === 0 ? r.stdout : null;
};
const semver = (v) => (v ?? "0.0.0").trim().split(".").map(Number);
const higher = (x, y) => {
  const [p, q] = [semver(x), semver(y)];
  for (let i = 0; i < 3; i++) if (p[i] !== q[i]) return p[i] > q[i] ? x : y;
  return x;
};
/** keep both sides of every conflict block (ours first), dropping duplicate lines; for append-only text */
const unionText = (text) =>
  text.replace(/^<{7}[^\n]*\n([\s\S]*?)^={7}\n([\s\S]*?)^>{7}[^\n]*\n/gm, (_, oursRaw, theirs) => {
    const ours = oursRaw.replace(/^\|{7}[^\n]*\n[\s\S]*$/m, ""); // diff3 / zdiff3 style: drop the base section
    const seen = new Set(ours.split("\n"));
    return (
      ours +
      theirs
        .split("\n")
        .filter((l) => l && !seen.has(l))
        .map((l) => `${l}\n`)
        .join("")
    );
  });

const regen = new Set();
const real = [];
for (const f of conflicted) {
  const abs = path.join(ROOT, f);
  const group = GENERATED.find((g) => g.files.includes(f));
  if (group) {
    git("checkout", "--ours", "--", f); // either side: it's rebuilt below
    regen.add(group);
  } else if (f === "VERSION") {
    fs.writeFileSync(abs, `${higher(side(2, f), side(3, f)).trim()}\n`);
  } else if (f === "docs/maintain/CHANGELOG.md" || f.startsWith("docs/maintain/changes/")) {
    fs.writeFileSync(abs, unionText(fs.readFileSync(abs, "utf8")));
  } else if (f === "assets/sfx/lib/sources.json") {
    const merged = { ...JSON.parse(side(2, f) ?? "{}"), ...JSON.parse(side(3, f) ?? "{}") };
    // sorted top-level keys (a key array as JSON.stringify's 2nd argument would filter nested keys too)
    const sorted = Object.fromEntries(
      Object.keys(merged)
        .sort()
        .map((k) => [k, merged[k]]),
    );
    fs.writeFileSync(abs, JSON.stringify(sorted, null, 1));
  } else {
    real.push(f);
    continue;
  }
  git("add", "--", f);
  console.log(`  ✓ ${f}${group ? " (will regenerate)" : ""}`);
}

const venvPy = path.join(ROOT, "audio", ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
for (const g of regen) {
  const [cmd, args] = g.cmd;
  const exe = cmd === "python" ? venvPy : cmd;
  console.log(`▶ regenerating ${g.files.join(", ")}`);
  const r = run(
    exe,
    args.map((x) => (x.includes("/") ? path.join(ROOT, x) : x)),
    { allowFail: true, cwd: ROOT },
  );
  if (r.status !== 0) real.push(`${g.files[0]} (regeneration failed: run ${cmd} ${args.join(" ")} by hand)`);
  else git("add", "--", ...g.files);
}

if (real.length) {
  console.log(`\n✖ ${real.length} real conflict(s) to resolve by hand:`);
  for (const f of real) {
    console.log(`\n── ${f}`);
    const p = path.join(ROOT, f.split(" (")[0]);
    if (!fs.existsSync(p)) continue;
    // each conflict block with both sides' text (capped), so the decision can be made from what each change meant
    const lines = fs.readFileSync(p, "utf8").split("\n");
    let shown = 0;
    let inBlock = false;
    lines.forEach((l, i) => {
      if (/^<{7}/.test(l)) inBlock = true;
      if (inBlock && shown < 60) {
        const tag = /^<{7}/.test(l) ? "▼ one side" : /^\|{7}/.test(l) ? "▼ common base" : /^={7}/.test(l) ? "▼ other side" : /^>{7}/.test(l) ? "▲ end" : "";
        console.log(`  ${String(i + 1).padStart(5)}  ${tag || l.slice(0, 110)}`);
        shown++;
      }
      if (/^>{7}/.test(l)) inBlock = false;
    });
    if (shown >= 60) console.log("        … (more blocks: open the file)");
  }
  console.log(`\nFix each block (keep what both changes meant; ask the user when they disagree), \`git add\` the file,
then run node tools/setup/resolve.mjs again.`);
  process.exit(1);
}

if (!a["no-check"]) {
  console.log("\n▶ framework check");
  const ok = run("node", [toolPath("check.mjs"), "--project", path.join(ROOT, "showcase", "studio")], { allowFail: true }).status === 0;
  if (!ok) die("conflicts are resolved but the framework check fails: fix that before continuing");
}
console.log(
  `\n✔ all conflicts resolved. Next: ${state === "rebase" ? "git rebase --continue" : state === "merge" ? "git commit --no-edit" : "commit the result"}`,
);
