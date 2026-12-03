#!/usr/bin/env node
// YouTube chapters (and a description skeleton) from a narrated video's manifest + script.
//
//   node chapters.mjs --manifest <studio>/src/videos/V01/manifest.json --script <project>/scripts/V01-x.md
//                     [--lead 1.5] [--min 10] [--out <project>/output/V01-chapters.txt]
//
// Scene titles come from the script's "## Scene N · Title (≈ time)" headings, matched in order to the
// "## scene: id" markers. YouTube rules: first chapter at 0:00, at least 3 chapters, each ≥ 10 s —
// shorter scenes are merged into the previous chapter (docs/guide/CRAFT.md §12).
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs } from "../lib/lib.mjs";

const a = parseArgs();
if (!a.manifest) die("usage: chapters.mjs --manifest <manifest.json> [--script <script.md>] [--lead 1.5] [--min 10] [--out file]");
const man = JSON.parse(fs.readFileSync(path.resolve(a.manifest), "utf8"));
const lead = Number(a.lead ?? 1.5);
const minLen = Number(a.min ?? 10);

/** scene id → human title, from the script (falls back to a prettified id). */
const titles = {};
if (a.script) {
  const md = fs.readFileSync(path.resolve(a.script), "utf8");
  let pending = null;
  for (const line of md.split(/\r?\n/)) {
    const h = line.match(/^##\s+Scene\s+\d+\s*[·:.-]\s*(.+?)\s*(\(≈.*\))?\s*$/);
    if (h) pending = h[1].trim();
    const s = line.match(/^##\s*scene:\s*(\S+)/);
    if (s && pending) {
      titles[s[1]] = pending;
      pending = null;
    }
  }
}
const pretty = (id) => id.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const stamp = (t) => {
  const s = Math.max(0, Math.floor(t));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

const ids = Object.keys(man.scenes);
let chapters = ids.map((id, k) => ({ id, title: titles[id] ?? pretty(id), t: k === 0 ? 0 : man.scenes[id].start + lead }));
const end = man.duration + lead;
// merge chapters shorter than minLen into the previous one
const merged = [];
for (const [k, c] of chapters.entries()) {
  const next = chapters[k + 1]?.t ?? end;
  if (merged.length && next - c.t < minLen) continue;
  merged.push(c);
}
chapters = merged;
chapters[0].t = 0;
if (chapters.length < 3) console.warn("⚠ fewer than 3 chapters: YouTube won't show them");

const lines = chapters.map((c) => `${stamp(c.t)} ${c.title}`);
const text = `${lines.join("\n")}\n`;
if (a.out) {
  fs.mkdirSync(path.dirname(path.resolve(a.out)), { recursive: true });
  fs.writeFileSync(path.resolve(a.out), text);
  console.log(`✔ ${chapters.length} chapters → ${path.resolve(a.out)}`);
}
console.log(text);
