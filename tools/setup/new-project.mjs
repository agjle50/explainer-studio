#!/usr/bin/env node
// Scaffold a new explainer video project wired to the kit (+ optional topic packs).
//
//   node new-project.mjs "My Topic"  (into the projects folder from tools/setup/config.mjs) | node new-project.mjs "../My Topic" [--packs networking,cpu] [--title "My Topic"] [--format youtube|reel] [--bare]
//   --format reel  = 1080x1920 @ 30 fps (Instagram/TikTok/Shorts); youtube (default) = 1920x1080 @ 24 fps
//   --non-commercial = the brief says the video is non-commercial: installs lygia and allows it (kit/package.json nonCommercialPeers)
//   --bare         = only the studio/ project: no plan/scripts/output/STATUS, no git init (e.g. the framework showcase)
//
// Creates:  <dir>/studio (Remotion + three.js, wired to kit/packs)  <dir>/plan  <dir>/scripts
//           <dir>/output  <dir>/assets-src  <dir>/STATUS.md  (+ git init)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readConfig } from "./config.mjs";
import { die, ensureDir, parseArgs, projectRegistry, run } from "../lib/lib.mjs";
import { unpinnedRemotion } from "../lib/pins.mjs";

const a = parseArgs();
// a bare name ("Wi-Fi Explained") goes into the user's projects folder (tools/setup/config.mjs); a path is used as given
const arg = a._[0];
if (!arg) die('usage: new-project.mjs <name | path> [--packs networking] [--title "Title"]');
const bare = !/[\\/]/.test(arg) && !path.isAbsolute(arg);
const projectsDir = readConfig().projectsDir;
if (bare && !projectsDir) die("no projects folder chosen yet: ask the user where projects should live, then es config --projects inside | <folder>");
const dir = bare ? path.join(projectsDir, arg) : path.resolve(arg);
const packs = a.packs
  ? String(a.packs)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  : [];
const title = a.title ?? path.basename(dir);
const FORMATS = { youtube: { width: 1920, height: 1080, fps: 24 }, reel: { width: 1080, height: 1920, fps: 30 } };
const fmt = FORMATS[a.format ?? "youtube"];
if (!fmt) die(`unknown --format "${a.format}" (youtube | reel)`);
const STUDIO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
for (const p of packs) if (!fs.existsSync(path.join(STUDIO_ROOT, "packs", p))) die(`unknown pack "${p}" (see ${STUDIO_ROOT}/packs)`);

const studio = path.join(dir, "studio");
if (fs.existsSync(studio)) die(`${studio} already exists`);
if (!a.bare) ["plan", "scripts", "output", "assets-src"].forEach((d) => ensureDir(path.join(dir, d)));
else ensureDir(dir);

console.log("▶ scaffolding Remotion project");
// Versions the kit is tested with (kit/package.json) — never @latest, so a new Remotion release can't
// silently create projects the kit was never checked against.
const KIT = JSON.parse(fs.readFileSync(path.join(STUDIO_ROOT, "kit", "package.json"), "utf8"));
const rv = KIT.peerDependencies.remotion;
run("npx", ["--yes", `create-video@${rv}`, "--yes", "--blank", "--no-tailwind", "studio"], { cwd: dir });
// the template installs remotion, @remotion/cli and its eslint config at their LATEST version, not create-video's
// (Integrals Reel got 4.0.548 under a 4.0.547 kit: two Remotions, and the kit's tests refused to run). Pin them.
const tpl = JSON.parse(fs.readFileSync(path.join(studio, "package.json"), "utf8"));
const unpinned = (deps) => unpinnedRemotion(deps, rv);
const fix = unpinned(tpl.dependencies);
const fixDev = unpinned(tpl.devDependencies);
if (fix.length) run("npm", ["i", "--save-exact", ...fix.map((n) => `${n}@${rv}`)], { cwd: studio });
if (fixDev.length) run("npm", ["i", "-D", "--save-exact", ...fixDev.map((n) => `${n}@${rv}`)], { cwd: studio });

console.log("▶ installing the kit's tested 3D + media stack (kit/package.json)");
const peers = Object.entries(KIT.peerDependencies).filter(([n]) => !["remotion", "@remotion/cli", "react", "react-dom"].includes(n));
run("npm", ["i", "--save-exact", ...peers.map(([n, v]) => `${n}@${v.replace(/^\^/, "")}`)], { cwd: studio });
const nc = !!a["non-commercial"];
if (nc) run("npm", ["i", "--save-exact", ...Object.entries(KIT.nonCommercialPeers ?? {}).map(([n, v]) => `${n}@${v}`)], { cwd: studio });
run("npm", ["i", "-D", "--save-exact", ...Object.entries(KIT.devPeerDependencies).map(([n, v]) => `${n}@${v.replace(/^\^/, "")}`)], { cwd: studio });
// security pins for transitive dependencies (kit/package.json "overrides"; why: "overridesWhy")
if (KIT.overrides) {
  const pj = path.join(studio, "package.json");
  const pkg = JSON.parse(fs.readFileSync(pj, "utf8"));
  pkg.overrides = { ...(pkg.overrides ?? {}), ...KIT.overrides };
  fs.writeFileSync(pj, JSON.stringify(pkg, null, 2) + "\n");
  run("npm", ["i"], { cwd: studio });
}

const rel = path.relative(studio, STUDIO_ROOT).split(path.sep).join("/");
const studioRootFwd = STUDIO_ROOT.split(path.sep).join("/");

fs.writeFileSync(
  path.join(studio, "remotion.config.ts"),
  `/**
 * Explainer Studio project config.
 * Finds the kit + packs: EXPLAINER_STUDIO if set, else ${rel} from this studio folder, else ${studioRootFwd}.
 * Render long videos with explainer-studio/tools/render.mjs (chunked + resumable).
 */
import fs from "node:fs";
import path from "node:path";
import { Config } from "@remotion/cli/config";

const STUDIO = [process.env.EXPLAINER_STUDIO, path.resolve(process.cwd(), "${rel}"), "${studioRootFwd}"].find(
  (p) => p && fs.existsSync(path.join(p, "kit", "remotion-kit.cjs")),
);
if (!STUDIO) throw new Error("Explainer Studio not found: set EXPLAINER_STUDIO to the framework folder");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyKit } = require(path.join(STUDIO, "kit", "remotion-kit.cjs"));

Config.setRspack(true);
Config.setDefaultPremountInSeconds(2);
Config.setConcurrency(2); // tune per machine (7 GB RAM → 2)
${nc ? "// non-commercial project (the brief): lygia shaders allowed (Prosperity License 3.0, assets/SOURCES.md)\n" : ""}applyKit(Config, { packs: ${JSON.stringify(packs)}${nc ? ", nonCommercial: true" : ""} });
`,
);

const tsPath = path.join(studio, "tsconfig.json");
const ts = JSON.parse(fs.readFileSync(tsPath, "utf8"));
const co = ts.compilerOptions;
co.baseUrl = ".";
co.lib = ["ES2022", "DOM"];
co.paths = { "@kit/*": [`${rel}/kit/src/*`], "@kit": [`${rel}/kit/src/index.ts`] };
for (const p of packs) {
  co.paths[`@pack/${p}/*`] = [`${rel}/packs/${p}/src/*`];
  co.paths[`@pack/${p}`] = [`${rel}/packs/${p}/src/index.ts`];
}
co.paths["@remotion/google-fonts/*"] = ["./node_modules/@remotion/google-fonts/dist/cjs/*.d.ts"];
co.paths["@remotion/effects/*"] = ["./node_modules/@remotion/effects/dist/*.d.ts"]; // GPU effect subpaths, so kit/src (outside the studio) resolves them
co.paths["shiki/core"] = ["./node_modules/shiki/dist/core.d.mts"]; // shiki subpaths (code highlighting in kit/src/styles/flatInfo.tsx)
co.paths["shiki/engine/javascript"] = ["./node_modules/shiki/dist/engine-javascript.d.mts"];
co.paths["shiki/*"] = ["./node_modules/shiki/dist/*"];
co.paths["*"] = ["./node_modules/@types/*", "./node_modules/*"];
ts.include = ["src", `${rel}/kit/src`, ...packs.map((p) => `${rel}/packs/${p}/src`)];
fs.writeFileSync(tsPath, JSON.stringify(ts, null, 2));

fs.rmSync(path.join(studio, "src", "Composition.tsx"), { force: true });
ensureDir(path.join(studio, "src", "videos", "Hello"));
fs.writeFileSync(
  path.join(studio, "src", "videos", "Hello", "Hello.tsx"),
  `import { Stage3D, TitleTag, createShot, M } from "@kit";

// Starter shot — delete once the first real video exists.
const shot = createShot([
  { frame: 0, position: [-40, 30, 90], target: [0, 4, 0] },
  { frame: ${fmt.fps * 4}, position: [40, 22, 70], target: [0, 4, 0] },
], { aspect: ${fmt.width} / ${fmt.height} });

export const Hello: React.FC = () => (
  <Stage3D shot={shot} overlay={<TitleTag kicker="EXPLAINER STUDIO" title=${JSON.stringify(title)} />}>
    <mesh position={[0, 6, 0]} material={M.aluminium}>
      <boxGeometry args={[12, 12, 12]} />
    </mesh>
  </Stage3D>
);
`,
);
fs.writeFileSync(
  path.join(studio, "src", "Root.tsx"),
  `import { Composition } from "remotion";
import { Hello } from "./videos/Hello/Hello";

const VIDEO = { fps: ${fmt.fps}, width: ${fmt.width}, height: ${fmt.height} } as const;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Hello" component={Hello} durationInFrames={${fmt.fps * 4}} {...VIDEO} />
  </>
);
`,
);

if (!a.bare) {
  fs.writeFileSync(
    path.join(dir, "STATUS.md"),
    `# ${title} — status (read this first in any new session)

Created ${new Date().toISOString().slice(0, 10)} with Explainer Studio (${studioRootFwd}).
Packs: ${packs.length ? packs.join(", ") : "none"}

## Current state (authoritative; keep this section short and true)
- ${new Date().toISOString().slice(0, 10)} project scaffolded${nc ? " (non-commercial: lygia allowed)" : ""}.
- **Next:** record the project brief's answers below (explainer-studio docs/reference/templates/project-brief.md; ask anything still missing or unclear, never guess), then checkpoint 1 (series plan), then checkpoint 2: style brief and the tool plan (docs/guide/TOOLS.md).

## Brief (answers, dated)

## Tool plan (approved)

## Decisions so far

## Project-specific technical notes
`,
  );
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\noutput/**/*.mp4\noutput/**/*.parts/\nassets-src/downloads/\n");
  run("git", ["init", "-q"], { cwd: dir, allowFail: true });
}

console.log("▶ verifying (typecheck + one still)");
run("npx", ["tsc", "--noEmit"], { cwd: studio });
const testStill = path.join(a.bare ? studio : path.join(dir, "output"), "hello.png");
run("npx", ["remotion", "still", "Hello", testStill, `--frame=${fmt.fps * 2}`, "--log=error"], { cwd: studio });
if (a.bare) fs.rmSync(testStill, { force: true });
projectRegistry.add(studio); // tools/setup/update.mjs and pre-commit checks test every registered project
console.log(`✔ ${dir} ready. Preview: cd "${studio}" && npx remotion studio`);
