/**
 * Explainer Studio project config.
 * Kit + packs live two folders up (this is the framework's own showcase; override with EXPLAINER_STUDIO).
 * Render long videos with explainer-studio/tools/render.mjs (chunked + resumable).
 */
import { Config } from "@remotion/cli/config";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyKit } = require(`${process.env.EXPLAINER_STUDIO ?? require("path").resolve(process.cwd(), "../..")}/kit/remotion-kit.cjs`);

Config.setRspack(true);
Config.setDefaultPremountInSeconds(2);
Config.setConcurrency(2); // tune per machine (7 GB RAM → 2)
applyKit(Config, { packs: ["networking", "common", "characters"] });
