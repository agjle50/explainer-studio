#!/usr/bin/env node
// Changelog fragments: every change writes its own small file in docs/maintain/changes/, so two people's changes never
// collide in CHANGELOG.md. At release time the maintainer folds them into one dated, versioned CHANGELOG section.
//
//   node tools/maintain/changes.mjs add "Short title" "What changed and why, for a reader of the changelog."
//   node tools/maintain/changes.mjs list                     fragments waiting for the next release
//   node tools/maintain/changes.mjs release <minor|patch|major|x.y.z>   (maintainer only) fold fragments → CHANGELOG + VERSION
//
// Contributors never edit VERSION or the top of CHANGELOG.md by hand; only `release` does.
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";

const a = parseArgs();
const [cmd, ...rest] = a._;
const DIR = path.join(ROOT, "docs", "maintain", "changes");
const LOG = path.join(ROOT, "docs", "maintain", "CHANGELOG.md");
const VERSION = path.join(ROOT, "VERSION");
const today = () => new Date().toISOString().slice(0, 10);
const fragments = () =>
  fs.existsSync(DIR)
    ? fs
        .readdirSync(DIR)
        .filter((f) => f.endsWith(".md") && f !== "README.md")
        .sort()
    : [];

if (cmd === "add") {
  const [title, body = ""] = rest;
  if (!title) die('usage: changes.mjs add "Short title" "What changed and why"');
  fs.mkdirSync(DIR, { recursive: true });
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  // date + slug + a short random suffix: two people adding the same title the same day still get two files
  const file = path.join(DIR, `${today()}-${slug}-${Math.random().toString(36).slice(2, 6)}.md`);
  fs.writeFileSync(file, `- **${title}**${body ? `: ${body}` : ""}\n`);
  console.log(`✔ ${path.relative(ROOT, file)}`);
} else if (cmd === "list") {
  const fs_ = fragments();
  console.log(fs_.length ? fs_.map((f) => fs.readFileSync(path.join(DIR, f), "utf8").trim()).join("\n") : "(no fragments: nothing waiting for a release)");
} else if (cmd === "release") {
  const kind = rest[0] ?? "minor";
  const cur = fs.readFileSync(VERSION, "utf8").trim();
  const [M, m, p] = cur.split(".").map(Number);
  const next = /^\d+\.\d+\.\d+$/.test(kind)
    ? kind
    : kind === "major"
      ? `${M + 1}.0.0`
      : kind === "patch"
        ? `${M}.${m}.${p + 1}`
        : kind === "minor"
          ? `${M}.${m + 1}.0`
          : null;
  if (!next) die("release kind must be major | minor | patch | x.y.z");
  const items = fragments();
  if (!items.length) die("no fragments to release (node tools/maintain/changes.mjs add …)");
  const body = items.map((f) => fs.readFileSync(path.join(DIR, f), "utf8").trim()).join("\n");
  const log = fs.readFileSync(LOG, "utf8");
  const head = log.indexOf("\n## ");
  const section = `## v${next} · ${today()}\n${body}\n`;
  fs.writeFileSync(LOG, head < 0 ? `${log.trimEnd()}\n\n${section}` : `${log.slice(0, head + 1)}${section}\n${log.slice(head + 1)}`);
  fs.writeFileSync(VERSION, `${next}\n`);
  for (const f of items) fs.rmSync(path.join(DIR, f));
  console.log(`✔ v${cur} → v${next}: ${items.length} change(s) folded into docs/maintain/CHANGELOG.md. Commit, then: git tag -a v${next} -m "v${next}"`);
} else die("usage: changes.mjs add | list | release <major|minor|patch|x.y.z>");
