#!/usr/bin/env node
// Kit-specific static checks that tsc/eslint don't cover (run by tools/maintain/check.mjs).
//   1. Unstable hook deps: a destructured prop with an inline default (`= []`, `= {}`, `= (x) => …`) used WHOLE in a
//      useMemo/useEffect/useDisposable dependency list is a new value every render → the hook re-runs every frame.
//      (This rebuilt the whole MapCity every frame before the 2026-11-26 audit.) Use a module constant instead.
//   2. Non-determinism: Math.random / Date.now / performance.now / timers in render code break chunked renders.
//   3. useMemo that creates a THREE texture/geometry/material and has deps: every recompute leaks the old GPU object
//      (Laptop / Phone screens before the 2026-11-26 audit) → use useDisposable.
// Vendored canvas code (styles/stick/draw.ts) has no hooks and is skipped.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SKIP = new Set([path.join("kit", "src", "styles", "stick", "draw.ts")]);
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(e.name) && !SKIP.has(path.relative(ROOT, p))) files.push(p);
  }
};
walk(path.join(ROOT, "kit", "src"));
for (const pack of fs.readdirSync(path.join(ROOT, "packs")))
  if (fs.existsSync(path.join(ROOT, "packs", pack, "src"))) walk(path.join(ROOT, "packs", pack, "src"));

const problems = [];
for (const f of files) {
  const s = fs.readFileSync(f, "utf8");
  const rel = path.relative(ROOT, f);
  const defs = [...s.matchAll(/[{,]\s*(\w+)\s*=\s*(\[|\{|\(\s*\w*\s*(?::[^)]*)?\)\s*=>)/g)].map((m) => m[1]);
  const deps = [...s.matchAll(/,\s*\[([^[\]]*)\]\s*,?\s*\)/g)].map((m) => m[1]).join(" ");
  for (const d of new Set(defs))
    if (new RegExp(`(^|[^.\w])${d}(?![\w.[])`).test(deps)) problems.push(`${rel}: prop "${d}" has an inline default and is a hook dependency`);
  // 3. useMemo that builds a GPU resource with changing deps: each recompute leaks the previous one → useDisposable
  for (let at = s.indexOf("useMemo("); at !== -1; at = s.indexOf("useMemo(", at + 8)) {
    let depth = 0;
    let end = -1;
    for (let k = at + 7; k < s.length; k++) {
      if (s[k] === "(") depth++;
      else if (s[k] === ")" && --depth === 0) {
        end = k;
        break;
      }
    }
    if (end < 0) continue;
    const body = s.slice(at, end);
    const memoDeps = (body.match(/,\s*\[([^[\]]*)\]\s*,?\s*$/) ?? [])[1];
    if (memoDeps?.trim() && /new THREE\.\w*(Texture|Geometry|Material)\b/.test(body))
      problems.push(
        `${rel}:${s.slice(0, at).split("\n").length}: useMemo creates a THREE texture/geometry/material with deps [${memoDeps.trim()}] — use useDisposable`,
      );
  }
  s.split(/\r?\n/).forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return;
    if (/\b(Math\.random|Date\.now|performance\.now|setTimeout|setInterval)\s*\(/.test(line))
      problems.push(`${rel}:${i + 1}: non-deterministic call in render code`);
  });
}
for (const p of problems) console.log(`✖ ${p}`);
if (problems.length) process.exit(1);
console.log(`✔ kit lint: ${files.length} files — no unstable hook deps, no non-determinism, no leaking GPU memos`);
