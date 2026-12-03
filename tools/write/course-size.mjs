#!/usr/bin/env node
// Size a text course before planning videos: words per "## " section of every Markdown note, and the minutes that
// section takes at maximum depth (docs/guide/NARRATION.md §2b), so topics can be grouped into 10–30 min videos.
//
//   node tools/write/course-size.mjs <notes-dir> [--per-min 130] [--out sizes.md]
//
// --per-min: source words narrated per finished minute at maximum depth. 130 was measured on Networking V1, where
// note 00's first sections plus the new ★ material came to about 45 min. Expect ±25%. New (★) topics that aren't in
// the notes must be estimated by hand. Skips code blocks and "Try it / Common mistake / Check yourself" sections.
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs } from "../lib/lib.mjs";

const a = parseArgs();
const dir = a._[0];
if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) die("usage: course-size.mjs <notes-dir> [--per-min 130] [--out sizes.md]");
const PER_MIN = Number(a["per-min"] ?? 130);
const SKIP = /try it|common mistake|check yourself|more checks/i;
const words = (t) => (t.replace(/```[\s\S]*?```/g, " ").match(/[A-Za-z0-9']+/g) ?? []).length;

const rows = [];
for (const f of fs
  .readdirSync(dir)
  .filter((n) => n.endsWith(".md"))
  .sort()) {
  const parts = fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n").split(/^## /m).slice(1);
  for (const p of parts) {
    const title = p.split("\n", 1)[0].trim();
    if (SKIP.test(title)) continue;
    rows.push({ note: f.replace(/\.md$/, ""), title, words: words(p.slice(title.length)) });
  }
}
if (!rows.length) die(`${dir}: no "## " sections found in any .md file`);

const min = (w) => w / PER_MIN;
const byNote = new Map();
for (const r of rows) byNote.set(r.note, (byNote.get(r.note) ?? 0) + r.words);
const total = rows.reduce((x, r) => x + r.words, 0);
const md = [
  `# Course size — ${path.basename(path.resolve(dir))}`,
  "",
  `${rows.length} sections · ${total.toLocaleString("en")} words · ≈ ${(min(total) / 60).toFixed(1)} h at maximum depth (${PER_MIN} words/min, ±25%; ★ topics not included)`,
  "",
  "| note | words | ≈ min |",
  "|---|---|---|",
  ...[...byNote].map(([n, w]) => `| ${n} | ${w} | ${min(w).toFixed(0)} |`),
  "",
  "| note | section | words | ≈ min |",
  "|---|---|---|---|",
  ...rows.map((r) => `| ${r.note.slice(0, 2)} | ${r.title.replace(/\|/g, "/")} | ${r.words} | ${min(r.words).toFixed(1)} |`),
  "",
].join("\n");
if (a.out) fs.writeFileSync(path.resolve(a.out), md);
else console.log(md);
console.log(`≈ ${(min(total) / 60).toFixed(1)} h across ${byNote.size} notes${a.out ? ` → ${a.out}` : ""}`);
