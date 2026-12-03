#!/usr/bin/env node
// Start a motion ad folder: the page template, its engine file and the storyboard, ready to fill (GUIDE.md step 4).
//
//   es ad-new "<folder>" --type 3d      app UI / panels flying through 3D space (gl3d.js; real models: three.js)
//   es ad-new "<folder>" --type 2d      illustrations and puppet animation (puppet.js)
//   es ad-new "<folder>" --type mixed   2D and 3D in one shot: flat shapes that become 3D objects (gl3d.js)
//
// Writes <folder>/index.html (the page: canvas #c, window.renderAt(t), TOTAL, ready, EVENTS, beat times at the top),
// the engine file it loads, storyboard.html, and empty assets/ and out/ folders. Never overwrites an existing file.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADDON = path.resolve(HERE, "..");
const args = process.argv.slice(2);
const flag = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args.splice(i, 2)[1] : d;
};
const type = flag("--type", "3d");
const dir = args[0];
if (!dir || !["2d", "3d", "mixed"].includes(type)) {
  console.error('usage: es ad-new "<folder>" --type 2d|3d|mixed');
  process.exit(1);
}
const out = path.resolve(dir);
fs.mkdirSync(path.join(out, "assets"), { recursive: true });
fs.mkdirSync(path.join(out, "out"), { recursive: true });
const copies = [
  [path.join(ADDON, "templates", `template-${type}.html`), "index.html"],
  [path.join(ADDON, "scripts", type === "2d" ? "puppet.js" : "gl3d.js"), type === "2d" ? "puppet.js" : "gl3d.js"],
  [path.join(ADDON, "templates", "storyboard.html"), "storyboard.html"],
];
for (const [src, name] of copies) {
  const dst = path.join(out, name);
  if (fs.existsSync(dst)) console.log(`  · kept ${name} (exists)`);
  else {
    fs.copyFileSync(src, dst);
    console.log(`  ✓ ${name}`);
  }
}
console.log(`✔ ${out} (${type})
next: put the brand's logo, fonts, colours and screenshots in assets/, fill storyboard.html and get it approved
      (GUIDE.md step 3), then build index.html and look:  es ad-stills index.html out 0.5 1.2 2${type === "2d" ? "" : " --gpu"}`);
