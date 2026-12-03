// Scene-aware chunk plan for render.mjs --scenes: chunks cut at scene boundaries, each with a fingerprint of exactly
// the code that can change its pixels, so editing one scene re-renders only that scene (and the next scene's
// cross-fade, which shows the edited scene underneath).
//
// fingerprint(chunk) = hash(render settings, frame range, SHARED, deps of every scene visible in the chunk ± margin)
//   SHARED = kit/src + packs/*/src + the project's public/kit assets + the scene-map file + the manifest
//   deps(scene) = the scene's file + every relative import it reaches (recursively); @kit/@pack are in SHARED
// Conservative on purpose: a kit change re-renders everything; when in doubt a chunk re-renders.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const sha = (...parts) => {
  const h = crypto.createHash("sha1");
  for (const p of parts) h.update(typeof p === "string" ? p : JSON.stringify(p));
  return h.digest("hex");
};
const hashFiles = (files) => {
  const h = crypto.createHash("sha1");
  for (const f of [...files].sort()) {
    h.update(f);
    h.update(fs.readFileSync(f));
  }
  return h.digest("hex");
};
const walk = (d, re, out = []) => {
  if (!fs.existsSync(d)) return out;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (e.name !== "node_modules") walk(p, re, out);
    } else if (re.test(e.name)) out.push(p);
  }
  return out;
};
const resolveImport = (from, spec) => {
  const base = path.resolve(path.dirname(from), spec);
  for (const c of [base, `${base}.tsx`, `${base}.ts`, `${base}.json`, path.join(base, "index.tsx"), path.join(base, "index.ts")])
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  return null;
};
/** a file + every relative import it reaches */
const depsOf = (file, seen = new Set()) => {
  if (seen.has(file)) return seen;
  seen.add(file);
  const src = fs.readFileSync(file, "utf8");
  for (const m of src.matchAll(/(?:import|export)\s[^"']*?from\s*["'](\.{1,2}\/[^"']+)["']|import\s*\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g)) {
    const r = resolveImport(file, m[1] ?? m[2]);
    if (r) depsOf(r, seen);
  }
  return seen;
};

/**
 * Map scene ids → component files from a file that maps them, e.g. scenes.ts (`"cold-open": ColdOpen,`) or a
 * composition with `scenes={{ "cold-open": ColdOpen }}`, plus its `import { ColdOpen } from "../V01/ColdOpen"`.
 */
export const sceneFiles = (mapFile) => {
  const src = fs.readFileSync(mapFile, "utf8");
  const imports = new Map();
  for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*["'](\.{1,2}\/[^"']+)["']/g))
    for (const name of m[1].split(",").map((x) =>
      x
        .trim()
        .split(/\s+as\s+/)
        .pop(),
    ))
      if (name) imports.set(name, resolveImport(mapFile, m[2]));
  const map = {};
  for (const m of src.matchAll(/["']([\w-]+)["']\s*:\s*([A-Za-z_$][\w$]*)/g)) if (imports.get(m[2])) map[m[1]] = imports.get(m[2]);
  return map;
};

export const scenePlan = ({ root, project, manifestFile, mapFile, fps, lead, outro, crossfade, F0, F1, maxChunk, settings, exact = false }) => {
  const m = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  const files = sceneFiles(mapFile);
  const ids = Object.keys(m.scenes);
  const missing = ids.filter((id) => !files[id]);
  if (missing.length) throw new Error(`--scene-map ${path.basename(mapFile)} has no component for scene(s): ${missing.join(", ")}`);
  const shared = hashFiles([
    ...walk(path.join(root, "kit", "src"), /\.(tsx?|json)$/),
    ...walk(path.join(root, "packs"), /\.(tsx?|json)$/).filter((f) => f.includes(`${path.sep}src${path.sep}`)),
    ...walk(path.join(project, "public", "kit"), /\.(png|jpe?g|svg|json|ttf|woff2?)$/),
    mapFile,
    manifestFile,
  ]);
  const depHash = Object.fromEntries(ids.map((id) => [id, hashFiles(depsOf(files[id]))]));
  const f = (sec) => Math.round((sec + lead) * fps);
  const starts = ids.map((id, k) => (k === 0 ? 0 : f(m.scenes[id].start)));
  const end = f(m.duration) + Math.round(outro * fps) - 1;
  // A scene can change pixels from its own start until the next scene's start + crossfade (the incoming scene fades in
  // on top of it; premounted scenes are invisible). With lead/outro read from the code (exact) the boundaries match
  // makeTimeline frame for frame; if they were guessed, count every scene within 2 s as visible (re-render more).
  const margin = exact ? 0 : Math.round(fps * 2);
  const visible = (s, e) => ids.filter((_, k) => starts[k] <= e + margin && (k + 1 < ids.length ? starts[k + 1] + crossfade : end + 1) > s - margin);
  const plan = [];
  for (let k = 0; k < ids.length; k++) {
    const s0 = Math.max(F0, starts[k]);
    const s1 = Math.min(F1, k + 1 < ids.length ? starts[k + 1] - 1 : end);
    for (let s = s0; s <= s1; s += maxChunk) {
      const e = Math.min(s1, s + maxChunk - 1);
      const vis = visible(s, e);
      plan.push({
        s,
        e,
        scene: ids[k],
        fp: sha(
          settings,
          shared,
          [s, e],
          vis.map((id) => [id, depHash[id]]),
        ),
      });
    }
  }
  return { plan, sceneIds: ids };
};
