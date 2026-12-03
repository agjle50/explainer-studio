#!/usr/bin/env node
// Find a kit / pack piece in a few lines instead of reading the catalogs: where it is, what it's for, its props.
//
//   es find SwitchField          exact export: file:line, its purpose, its props (from the source)
//   es find "light pool"         words: every export whose name or purpose matches, best first (≤ 15)
//   options: --all (no limit) · --json
//
// Reads docs/reference/API.md (generated from the source by es catalog-gen) and the source file for props.
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs } from "../lib/lib.mjs";
import { ROOT } from "../lib/paths.mjs";

const a = parseArgs();
const q = (a._ ?? []).join(" ").trim();
if (!q) die("usage: es find <name or words> [--all] [--json]");

// API.md: "## `file`" headers, then "| `name` | kind | purpose |" rows
const api = fs.readFileSync(path.join(ROOT, "docs", "reference", "API.md"), "utf8");
const entries = [];
let file = null;
for (const l of api.split(/\r?\n/)) {
  const h = l.match(/^## `([^`]+)`/);
  if (h) file = h[1];
  const r = l.match(/^\| `([^`]+)` \| (\w+) \| (.*) \|$/);
  if (r && file) entries.push({ name: r[1], kind: r[2], what: r[3].trim(), file });
}

/** Props of `export const Name: React.FC<{ … }>` (or a named props type), condensed to one line. */
function propsOf(e) {
  const f = path.join(ROOT, e.file);
  if (!fs.existsSync(f)) return { line: 0, props: null };
  const src = fs.readFileSync(f, "utf8");
  const at = src.search(new RegExp(String.raw`export (?:const|function) ${e.name}\b`));
  if (at < 0) return { line: 0, props: null };
  const line = src.slice(0, at).split("\n").length;
  const open = src.indexOf("<{", at);
  const stop = src.indexOf("\n}", at);
  if (open < 0 || (stop >= 0 && open > stop) || open - at > 200) return { line, props: null };
  let depth = 0;
  let end = open + 1;
  for (; end < src.length; end++) {
    if (src[end] === "{") depth++;
    else if (src[end] === "}" && --depth === 0) break;
  }
  const body = src
    .slice(open + 2, end)
    .replace(/\/\*\*?[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return { line, props: body };
}

const lc = q.toLowerCase();
const squashed = lc.replace(/[\s_-]+/g, "");
const words = lc.split(/\s+/);
const score = (e) => {
  const n = e.name.toLowerCase();
  if (n === lc || n === squashed) return 100;
  if (n.startsWith(lc)) return 80;
  if (n.includes(lc)) return 60;
  const hay = `${n} ${e.what.toLowerCase()} ${e.file.toLowerCase()}`;
  const hits = words.filter((w) => hay.includes(w)).length;
  return hits === words.length ? 40 + hits : 0;
};
const hits = entries
  .map((e) => ({ ...e, s: score(e) }))
  .filter((e) => e.s > 0)
  .sort((x, y) => y.s - x.s || x.name.localeCompare(y.name));
const shown = a.all ? hits : hits.slice(0, 15);
const detailed = shown.filter((e) => e.s >= 60).slice(0, 3);
const withProps = shown.map((e) => (detailed.includes(e) ? { ...e, ...propsOf(e) } : e));

if (a.json) console.log(JSON.stringify(withProps));
else if (!hits.length) console.log(`nothing matches "${q}" (try fewer words, or es find --all <word>)`);
else {
  for (const e of withProps) {
    console.log(`${e.name}  (${e.kind})  ${e.file}${e.line ? `:${e.line}` : ""}`);
    if (e.what && e.what !== "—") console.log(`  ${e.what.length > 200 ? `${e.what.slice(0, 197)}…` : e.what}`);
    if (e.props) console.log(`  props: ${e.props.length > 600 ? `${e.props.slice(0, 597)}…` : e.props}`);
  }
  if (hits.length > shown.length) console.log(`… ${hits.length - shown.length} more (--all)`);
}
