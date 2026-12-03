#!/usr/bin/env node
// Per-user settings (outside the repo, never shared): where this user's projects live. Claude asks the user during
// onboarding (docs/guide/ONBOARDING.md) and records the answer here; nothing in the framework assumes a location.
//
//   node tools/setup/config.mjs                          show the settings
//   node tools/setup/config.mjs --projects inside        projects go in <framework>/projects/ (git-ignored, never pushed)
//   node tools/setup/config.mjs --projects "<folder>"    projects go in that folder (created if missing)
//   node tools/setup/config.mjs --json                   machine-readable
//   node tools/setup/config.mjs --register "<studio>"    record a project's studio folder (check / smoke / update test it)
//   node tools/setup/config.mjs --forget-missing         drop registered projects whose folder is gone
//
// Stored in ~/.explainer-studio/config.json. tools/setup/new-project.mjs "<name>" puts a bare name into the projects folder.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { die, parseArgs, projectRegistry, userState } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";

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
  if (a.register !== undefined) {
    const dir = path.resolve(String(a.register));
    if (!fs.existsSync(path.join(dir, "package.json")) || !fs.existsSync(path.join(dir, "remotion.config.ts")))
      die(`${dir} is not a project's studio folder (no package.json + remotion.config.ts)`);
    projectRegistry.add(dir);
    console.log(`✔ registered ${dir} (${projectRegistry.list().length} project(s))`);
  } else if (a["forget-missing"]) {
    const keep = projectRegistry.list();
    fs.writeFileSync(projectRegistry.file(), JSON.stringify(keep, null, 2));
    console.log(`✔ ${keep.length} project(s) kept`);
  } else if (a.projects !== undefined) {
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
      `framework   ${ROOT}\nregistered  ${projectRegistry.raw().join(", ") || "(none)"}\nprojects    ${cfg.projectsDir ?? "(not chosen yet: node tools/setup/config.mjs --projects inside | <folder>)"}\nsettings    ${CONFIG_FILE}`,
    );
}
