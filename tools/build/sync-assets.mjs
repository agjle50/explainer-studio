#!/usr/bin/env node
// Copy shared framework assets into a project's public/kit/ so Remotion can serve them with
// staticFile("kit/…"). Re-run after the library changes. Only what the project needs: every bundle
// copies public/ again, so 38 MB of unused music/HDRIs slows every render (audit 2026-11-26b, P4).
//
//   node sync-assets.mjs --project <studioDir>                 SFX only (default)
//   node sync-assets.mjs --project <studioDir> --include sfx,hdri,music,fonts
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abs, die, parseArgs } from "../lib/lib.mjs";

const a = parseArgs();
if (!a.project) die("usage: sync-assets.mjs --project <studioDir>");
const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "assets");
const dst = path.join(abs(a.project), "public", "kit");
let n = 0;
const copy = (s, d) => {
  fs.mkdirSync(d, { recursive: true });
  for (const e of fs.readdirSync(s, { withFileTypes: true })) {
    const sp = path.join(s, e.name);
    const dp = path.join(d, e.name);
    if (e.isDirectory()) copy(sp, dp);
    else if (!fs.existsSync(dp) || fs.statSync(dp).mtimeMs < fs.statSync(sp).mtimeMs) {
      fs.copyFileSync(sp, dp);
      n++;
    }
  }
};
const include = String(a.include ?? "sfx")
  .split(",")
  .map((s) => s.trim());
for (const dir of include) {
  if (!fs.existsSync(path.join(src, dir))) die(`no assets/${dir}`);
  copy(path.join(src, dir), path.join(dst, dir));
}
console.log(`✔ ${n} file(s) synced → ${dst}`);
