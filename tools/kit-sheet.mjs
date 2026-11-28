#!/usr/bin/env node
// Render the visual kit sheets (every reusable flat piece on one image) into docs/styles/, so the kit can be seen at
// a glance instead of read as code. Re-run after adding or changing kit pieces (CHANGELOG reminds).
//
//   node tools/kit-sheet.mjs            → docs/styles/flat-kit-sheet.png  (showcase composition FlatKitSheet)
//                                       + docs/styles/flat-light-sheet.png (LightRocksTest: light effects + procedural props)
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "./lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const project = path.join(ROOT, "showcase", "studio");
run("node", [path.join(ROOT, "tools", "sync-assets.mjs"), "--project", project, "--include", "sfx,textures"]);
run("node", [
  path.join(ROOT, "tools", "stills.mjs"),
  "--project",
  project,
  "--comp",
  "FlatKitSheet",
  "--frames",
  "0",
  "--out-dir",
  path.join(ROOT, "docs", "styles"),
  "--names",
  "flat-kit-sheet",
]);
run("node", [
  path.join(ROOT, "tools", "stills.mjs"),
  "--project",
  project,
  "--comp",
  "LightRocksTest",
  "--frames",
  "48",
  "--out-dir",
  path.join(ROOT, "docs", "styles"),
  "--names",
  "flat-light-sheet",
]);
console.log(`✔ ${path.join(ROOT, "docs", "styles", "flat-kit-sheet.png")} + flat-light-sheet.png`);
