// Wires an Explainer Studio project to the shared kit + topic packs.
// Used from a project's remotion.config.ts:
//   const { applyKit } = require("<framework root>/kit/remotion-kit.cjs");  (tools/setup/new-project.mjs writes this)
//   applyKit(Config, { packs: ["networking"] });
const path = require("path");

const STUDIO_ROOT = path.resolve(__dirname, "..");
const KIT_SRC = path.join(STUDIO_ROOT, "kit", "src");

const applyKit = (Config, { packs = [], projectRoot = process.cwd() } = {}) => {
  const alias = { "@kit": KIT_SRC };
  for (const p of packs) alias[`@pack/${p}`] = path.join(STUDIO_ROOT, "packs", p, "src");

  Config.overrideBundlerConfig((current) => ({
    ...current,
    // NOTE: keep source maps. Remotion's renderer reads them when it starts its server (symbolicate-stacktrace);
    // `devtool: false` makes renders crash with ENOENT on a .js.map (tried 2026-11-26).
    resolve: {
      ...current.resolve,
      alias: { ...(current.resolve?.alias ?? {}), ...alias },
      // Kit/pack files live outside the project: make their imports of
      // react / three / remotion resolve to the PROJECT's single copy.
      modules: [path.join(projectRoot, "node_modules"), "node_modules"],
    },
  }));

  // three.js needs ANGLE in headless Chrome on Windows.
  Config.setChromiumOpenGlRenderer("angle");
  Config.setVideoImageFormat("jpeg");
  // Remotion's default JPEG quality (80) bands our dark gradients; render.mjs --final raises it to 95.
  Config.setJpegQuality(90);
  // Tag + convert output as BT.709 (the default tags BT.601 full range: audit 2026-11-26b, B3).
  Config.setColorSpace("bt709");
  Config.setOverwriteOutput(true);
};

module.exports = { applyKit, STUDIO_ROOT, KIT_SRC };
