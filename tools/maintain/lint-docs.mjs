#!/usr/bin/env node
// Docs integrity (run by tools/maintain/check.mjs): every relative Markdown link and every `path/to/file.ext` reference to a
// framework file in the docs must exist — renamed or deleted files must not leave dead pointers behind.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SKIP = new Set(["node_modules", "vendor", ".venv", ".git", "output", ".test-build"]);
const docs = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith(".md")) docs.push(p);
  }
};
walk(ROOT);
const REF = /`((?:vendor\/[\w.-]+\/)?(?:tools|kit|audio|docs|packs|assets|skill|showcase)\/[\w./-]+\.(?:mjs|ts|tsx|py|md|json|txt|lock|cjs))`/g;
const broken = [];
let n = 0;
for (const f of docs) {
  const s = fs.readFileSync(f, "utf8");
  const rel = path.relative(ROOT, f);
  for (const m of s.matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)) {
    if (/^(https?:|mailto:)/.test(m[1])) continue;
    n++;
    if (!fs.existsSync(path.resolve(path.dirname(f), m[1]))) broken.push(`${rel}: link → ${m[1]}`);
  }
  // history (the changelog, unreleased change notes, audits) describes files as they were: links must resolve, plain
  // `path` mentions of since-moved or deleted files may stay as written
  if (/[\\/]docs[\\/]maintain[\\/](CHANGELOG\.md|changes[\\/]|audits[\\/])/.test(f)) continue;
  for (const m of s.matchAll(REF)) {
    n++;
    // vendor/ is cloned by setup (absent in CI): only check it when present
    if (m[1].startsWith("vendor/") && !fs.existsSync(path.join(ROOT, "vendor"))) continue;
    if (!m[1].includes("<") && !fs.existsSync(path.join(ROOT, m[1]))) broken.push(`${rel}: file → ${m[1]}`);
  }
}
for (const b of broken) console.log(`✖ ${b}`);
if (broken.length) process.exit(1);
console.log(`✔ docs: ${docs.length} files, ${n} links/file references, none broken`);
