#!/usr/bin/env node
// Render the visual kit sheets (every reusable flat piece on one image) into docs/guide/styles/, so the kit can be seen at
// a glance instead of read as code. Re-run after adding or changing kit pieces (CHANGELOG reminds).
//
//   node tools/build/kit-sheet.mjs            → docs/guide/styles/flat-kit-sheet.png  (showcase composition FlatKitSheet)
//                                       + docs/guide/styles/flat-light-sheet.png (LightRocksTest: light effects + procedural props)
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../lib/lib.mjs";
import { toolPath } from "../lib/paths.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const project = path.join(ROOT, "showcase", "studio");
run("node", [toolPath("sync-assets.mjs"), "--project", project, "--include", "sfx,textures"]);
run("node", [
  toolPath("stills.mjs"),
  "--project",
  project,
  "--comp",
  "FlatKitSheet",
  "--frames",
  "0",
  "--out-dir",
  path.join(ROOT, "docs", "guide", "styles"),
  "--names",
  "flat-kit-sheet",
]);
run("node", [
  toolPath("stills.mjs"),
  "--project",
  project,
  "--comp",
  "LightRocksTest",
  "--frames",
  "48",
  "--out-dir",
  path.join(ROOT, "docs", "guide", "styles"),
  "--names",
  "flat-light-sheet",
]);
console.log(`✔ ${path.join(ROOT, "docs", "guide", "styles", "flat-kit-sheet.png")} + flat-light-sheet.png`);
