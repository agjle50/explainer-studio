#!/usr/bin/env node
// Per-user settings (outside the repo, never shared): where this user's projects live. Claude asks the user during
// onboarding (docs/ONBOARDING.md) and records the answer here; nothing in the framework assumes a location.
//
//   node tools/config.mjs                          show the settings
//   node tools/config.mjs --projects inside        projects go in <framework>/projects/ (git-ignored, never pushed)
//   node tools/config.mjs --projects "<folder>"    projects go in that folder (created if missing)
//   node tools/config.mjs --json                   machine-readable
//
// Stored in ~/.explainer-studio/config.json. tools/new-project.mjs "<name>" puts a bare name into the projects folder.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { die, parseArgs, userState } from "./lib.mjs";
import { ROOT } from "./remotion.mjs";

export const CONFIG_FILE = path.join(userState(), "config.json");
export const readConfig = () => {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
};

// fileURLToPath (not URL.pathname): folders with spaces or non-ASCII names are percent-encoded in URLs
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const a = parseArgs();
  const cfg = readConfig();
  if (a.projects !== undefined) {
    const v = String(a.projects);
    const dir = v === "inside" ? path.join(ROOT, "projects") : path.resolve(v);
    if (/["%!\r\n]/.test(dir)) die(`can't use ${dir}: paths with " % ! or line breaks break Windows tools`);
    if (process.platform === "win32" && dir.length > 120) die(`${dir} is long: keep project paths short (Windows' 260-character limit breaks headless Chrome)`);
    fs.mkdirSync(dir, { recursive: true });
    cfg.projectsDir = dir;
    cfg.projectsInside = path.relative(ROOT, dir).split(path.sep)[0] !== ".." && !path.isAbsolute(path.relative(ROOT, dir));
    fs.mkdirSync(userState(), { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
    console.log(`✔ projects folder: ${dir}${cfg.projectsInside ? " (inside the framework, git-ignored)" : ""}`);
  } else if (a.json) console.log(JSON.stringify({ framework: ROOT, ...cfg }));
  else
    console.log(
      `framework   ${ROOT}\nprojects    ${cfg.projectsDir ?? "(not chosen yet: node tools/config.mjs --projects inside | <folder>)"}\nsettings    ${CONFIG_FILE}`,
    );
}
