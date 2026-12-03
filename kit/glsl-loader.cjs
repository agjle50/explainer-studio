// Bundler loader for shader files (.glsl/.frag/.vert): `import frag from "./water.frag"` gives the source as a string
// with every #include "…" inlined (each file once, so lygia's include guards hold).
//   #include "lygia/generative/fbm.glsl"   → the lygia package in the project's node_modules
//   #include "./common.glsl"               → relative to the including file
// lygia is free only for NON-COMMERCIAL use (Prosperity License 3.0; commercial use needs the author's licence).
// A project may include it only when its remotion.config.ts says so: applyKit(Config, { nonCommercial: true }).
// Otherwise the build fails with the reason, so a commercial project never ships lygia by accident.
const fs = require("fs");
const path = require("path");

const INCLUDE = /^[ \t]*#include[ \t]+["<]([^">]+)[">][^\n]*$/gm;
const LYGIA_REFUSED =
  "lygia is free only for non-commercial projects (Prosperity License; commercial use needs the author's licence). " +
  "This project isn't marked non-commercial. If it truly is, set applyKit(Config, { nonCommercial: true }) in remotion.config.ts " +
  "(the project brief records it); otherwise write the function yourself or use the kit's shaders.";

const isLygia = (f) => path.resolve(f).split(path.sep).some((part, i, all) => part === "lygia" && all[i - 1] === "node_modules");

/**
 * Inline every #include of `file` (source `src`). Returns { code, files } (files: every file read, for watching).
 * nodeModules: folders to look for packages in; allowLygia: the project's non-commercial flag.
 */
function resolveIncludes(file, src, { nodeModules = [], allowLygia = false } = {}, seen = new Set(), files = []) {
  seen.add(path.resolve(file));
  const code = src.replace(INCLUDE, (line, spec) => {
    let target;
    const beside = path.resolve(path.dirname(file), spec);
    // relative ("./x.glsl", "../math/x.glsl") or a bare sibling name ("snoise.glsl", as lygia's own files write it)
    if (spec.startsWith(".") || (!spec.startsWith("lygia/") && fs.existsSync(beside))) target = beside;
    else {
      const pkg = spec.split("/")[0];
      if (pkg === "lygia" && !allowLygia) throw new Error(`${path.basename(file)}: ${LYGIA_REFUSED}`);
      const base = nodeModules.map((d) => path.join(d, spec)).find((p) => fs.existsSync(p));
      if (!base) throw new Error(`${path.basename(file)}: #include "${spec}" not found in ${nodeModules.join(", ") || "node_modules"}`);
      target = path.resolve(base);
    }
    // the licence follows the file, not how it is named: "../node_modules/lygia/…" is lygia too
    if (!allowLygia && isLygia(target)) throw new Error(`${path.basename(file)}: ${LYGIA_REFUSED}`);
    if (seen.has(target)) return `// (already included) ${spec}`;
    if (!fs.existsSync(target)) throw new Error(`${path.basename(file)}: #include "${spec}" not found (${target})`);
    files.push(target);
    const inner = resolveIncludes(target, fs.readFileSync(target, "utf8"), { nodeModules, allowLygia }, seen, files);
    return `// ---- ${spec}\n${inner.code}\n// ---- end ${spec}`;
  });
  return { code, files };
}

function glslLoader(source) {
  const opts = (this.getOptions && this.getOptions()) || {};
  const { code, files } = resolveIncludes(this.resourcePath, source, { nodeModules: opts.nodeModules || [], allowLygia: !!opts.nonCommercial });
  for (const f of files) this.addDependency(f);
  return `export default ${JSON.stringify(code)};`;
}

module.exports = glslLoader;
module.exports.resolveIncludes = resolveIncludes;
module.exports.LYGIA_REFUSED = LYGIA_REFUSED;
