#!/usr/bin/env node
// Check an ad page WITHOUT rendering (seconds instead of a 4K render to find a missing file):
//   - the page contract render.mjs relies on: canvas #c, window.renderAt, window.TOTAL, window.ready (EVENTS for sound)
//   - every local file the page loads exists (src=, href=, url(), fetch/import/load('…')) inside the served folder
//   - remote scripts are pinned to an exact version (e.g. three@0.160.0), never "latest"
//   - beat times sit in one block near the top (GUIDE.md step 4: re-timing is a one-line change)
//
//   es ad-check [index.html]        (default: index.html in the current folder)   --json for agents
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const json = args.includes("--json");
const page = path.resolve(args.find((a) => !a.startsWith("--")) ?? "index.html");
if (!fs.existsSync(page)) {
  console.log(`✖ ${page} not found (es ad-new "<folder>" makes one)`);
  process.exit(1);
}
const root = path.dirname(page);
const html = fs.readFileSync(page, "utf8");
const localScripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:)?\/\//.test(u));
const code = [
  html,
  ...localScripts
    .map((s) => path.join(root, s))
    .filter((f) => fs.existsSync(f))
    .map((f) => fs.readFileSync(f, "utf8")),
].join("\n");
const problems = [];
const warnings = [];

if (!/<canvas[^>]*id=["']c["']/.test(html) && !/getElementById\(["']c["']\)|id\s*=\s*["']c["']/.test(code))
  problems.push('no canvas with id "c" (render.mjs reads frames from #c)');
for (const [name, rx] of [
  ["window.renderAt", /\brenderAt\s*=|function\s+renderAt\b/],
  ["window.TOTAL", /\bTOTAL\s*=/],
  ["window.ready", /\bready\s*=/],
])
  if (!rx.test(code)) problems.push(`${name} is never set (page contract)`);
if (!/\bEVENTS\s*=/.test(code)) warnings.push("window.EVENTS is not set: es ad-mix can't place sound on the beats");

// local files the page loads
const refs = new Set();
for (const rx of [/(?:src|href)="([^"#?]+)/g, /url\(\s*["']?([^"')#?]+)/g, /(?:fetch|import|load\w*|loadModel|Image\w*)\(\s*["'`]([^"'`$#?]+)["'`]/g])
  for (const m of code.matchAll(rx)) refs.add(m[1].trim());
for (const r of refs) {
  if (!r || /^(https?:|data:|blob:|\/\/|#|mailto:)/.test(r) || /\s/.test(r) || !/\.[a-z0-9]{2,5}$/i.test(r)) continue;
  const f = path.resolve(root, r.replace(/^\//, ""));
  if (f !== root && !f.startsWith(root + path.sep)) warnings.push(`${r} is outside the ad folder: render with --root <parent>`);
  else if (!fs.existsSync(f)) problems.push(`missing file: ${r}`);
}
// remote scripts must be pinned
for (const m of code.matchAll(/["'`](https?:\/\/[^"'`\s]+)["'`]/g)) {
  const u = m[1];
  if (/(cdn|unpkg|jsdelivr|esm\.sh|skypack)/.test(u) && !/@\d+\.\d+\.\d+/.test(u))
    problems.push(`unpinned remote library: ${u} (pin an exact version, e.g. three@0.160.0)`);
}
// beat block near the top
const firstBeat = code.search(/\b(BEATS|BEAT|SHOTS|T|TIMES|beats|shots)\s*=\s*[{[]/);
if (firstBeat < 0) warnings.push("no beat-time block (const BEATS = { … }) found: keep every beat time in one place at the top");

if (json) console.log(JSON.stringify({ page, problems, warnings }));
else {
  for (const p of problems) console.log(`✖ ${p}`);
  for (const w of warnings) console.log(`⚠ ${w}`);
  console.log(`${problems.length ? "✖" : "✔"} ${path.basename(page)}: ${problems.length} problem(s), ${warnings.length} warning(s)`);
}
process.exit(problems.length ? 1 : 0);
