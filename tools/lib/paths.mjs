// Where every command lives (tools/<stage>/<name>.mjs). Tools call each other through toolPath(), never a
// hard-coded "tools/x.mjs", so a regroup only touches this map. es.mjs builds its command list from the same map.
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TOOLS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ROOT = path.resolve(TOOLS_DIR, "..");

/** command name → stage folder */
export const TOOL_STAGE = {
  animatic: "look",
  audit: "maintain",
  benchmark: "setup",
  "catalog-gen": "build",
  changes: "maintain",
  chapters: "publish",
  check: "maintain",
  config: "setup",
  "contact-sheet": "look",
  "context-pack": "maintain",
  "course-size": "write",
  doctor: "setup",
  "fact-ledger": "write",
  "fx-catalog": "build",
  jobs: "render",
  "kit-sheet": "build",
  cues: "build",
  find: "build",
  "lint-docs": "maintain",
  "lint-scene": "write",
  next: "maintain",
  "lint-kit": "maintain",
  "new-project": "setup",
  preview: "render",
  publish: "publish",
  qa: "look",
  queue: "render",
  render: "render",
  resolve: "setup",
  review: "look",
  "scene-stubs": "write",
  "script-lint": "write",
  setup: "setup",
  smoke: "maintain",
  stills: "look",
  "sync-assets": "build",
  "sync-narration": "voice",
  test: "maintain",
  "test-guard": "maintain",
  update: "setup",
  "visual-qa": "look",
};

/** Absolute path of a command's script: toolPath("render.mjs") or toolPath("render"). */
export const toolPath = (name) => {
  const n = String(name).replace(/\.mjs$/, "");
  const stage = TOOL_STAGE[n];
  if (!stage) throw new Error(`unknown tool "${name}" (tools/lib/paths.mjs)`);
  return path.join(TOOLS_DIR, stage, `${n}.mjs`);
};
