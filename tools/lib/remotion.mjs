// Shared Remotion plumbing for the render tools: machine profile, the project's own @remotion/renderer,
// one bundle per run, one browser per run (docs/maintain/ENGINEERING.md §6).
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { run } from "./lib.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Machine profile: explainer-studio/machine.json (not committed; written by tools/setup/benchmark.mjs).
 * { "concurrency": 2, "gl": "angle" } — CLI flags override it.
 */
export const loadMachine = () => {
  const defaults = { concurrency: 2, gl: process.platform === "win32" ? "angle" : "swangle" };
  const f = path.join(ROOT, "machine.json");
  if (!fs.existsSync(f)) return { ...defaults, _source: "defaults (run tools/setup/benchmark.mjs)" };
  return { ...defaults, ...JSON.parse(fs.readFileSync(f, "utf8")), _source: f };
};

/** Import @remotion/renderer from the PROJECT's node_modules (versions must match the project's Remotion). */
export const loadRenderer = async (project) => {
  // Remotion finds/downloads its Chrome relative to the CURRENT directory: run from the project so the
  // project's node_modules/.remotion browser is reused (from elsewhere it silently downloads 300 MB again).
  // Every tool resolves its paths to absolute before this point.
  process.chdir(project);
  const req = createRequire(path.join(project, "package.json"));
  return import(pathToFileURL(req.resolve("@remotion/renderer")).href);
};

/**
 * Fingerprint of everything that goes into a bundle: the project's src/ and public/ (Remotion copies public into the
 * bundle), its config + lockfile, and the shared kit/ + packs/ sources. Paths + sizes + mtimes only (a stat walk, no
 * reading), so it costs milliseconds; any edit, add or delete changes it.
 */
const bundleFingerprint = (project) => {
  const parts = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const st = fs.statSync(p);
        parts.push(`${p}|${st.size}|${st.mtimeMs}`);
      }
    }
  };
  for (const d of [path.join(project, "src"), path.join(project, "public"), path.join(ROOT, "kit", "src"), path.join(ROOT, "packs")]) walk(d);
  for (const f of ["remotion.config.ts", "package.json", "package-lock.json", "tsconfig.json"].map((x) => path.join(project, x)))
    if (fs.existsSync(f)) parts.push(`${f}|${fs.statSync(f).size}|${fs.statSync(f).mtimeMs}`);
  return crypto.createHash("sha1").update(parts.sort().join("|")).digest("hex");
};

/**
 * Bundle with the CLI so the project's remotion.config.ts (kit aliases, Rspack) applies — the Node
 * bundler API doesn't read that file. Skips the 10–20 s bundle when nothing it depends on changed since the last
 * bundle in `outDir` (fingerprint in outDir/.fingerprint). `reuse` forces reuse of any existing bundle.
 */
export const bundleProject = (project, outDir, { reuse = false } = {}) => {
  const stamp = path.join(outDir, ".fingerprint");
  const has = fs.existsSync(path.join(outDir, "index.html"));
  if (reuse && has) return outDir;
  const fp = bundleFingerprint(project);
  if (has && fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") === fp) {
    console.log("  ↺ bundle unchanged, reused");
    return outDir;
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  run("npx", ["remotion", "bundle", "--out-dir", outDir, "--log=error"], { cwd: project });
  fs.writeFileSync(stamp, fp);
  return outDir;
};

/** Open ONE headless browser for every render/still call in this run, and always close it. */
export const withBrowser = async (R, machine, fn) => {
  const browser = await R.openBrowser("chrome", { chromiumOptions: { gl: machine.gl }, logLevel: "error" });
  try {
    return await fn(browser);
  } finally {
    await browser.close({ silent: true }).catch(() => {});
  }
};

/** Shared render options that mirror kit/remotion-kit.cjs (the Node API doesn't read remotion.config.ts). */
export const baseRenderOptions = (machine, browser) => ({
  puppeteerInstance: browser,
  chromiumOptions: { gl: machine.gl },
  imageFormat: "jpeg",
  colorSpace: "bt709",
  logLevel: "error",
});

/** Throttled single-line progress printer. */
export const progressPrinter = (label) => {
  let last = 0;
  return ({ renderedFrames, encodedFrames, progress }) => {
    const now = Date.now();
    if (now - last < 1000 && progress < 1) return;
    last = now;
    process.stdout.write(`\r    ${label} ${(progress * 100).toFixed(0).padStart(3)}%  rendered ${renderedFrames}  encoded ${encodedFrames}   `);
    if (progress >= 1) process.stdout.write("\n");
  };
};
