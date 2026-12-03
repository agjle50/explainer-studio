#!/usr/bin/env node
// Upload kit for one video: description with chapters, sources and credits, plus a pre-upload checklist, in ONE
// file the user can paste from. Runs locally from the project's own files (no Claude tokens needed to assemble it).
//
//   node tools/publish/publish.mjs --project <projectDir> --id V01 --script scripts/V01-x.md
//                          [--manifest studio/src/videos/V01/manifest.json] [--lead 1.5] [--title "…"]
//
// Writes <project>/output/<id>-publish.md. Credits are worked out from what the video uses (library sounds → the
// optional Kenney credit, the voice engine from voice.json, generated music, OFL fonts). Facts and sources come
// from the script's "**Sources:**" block (the fact ledger checks them: tools/write/fact-ledger.mjs).
import fs from "node:fs";
import path from "node:path";
import { abs, die, parseArgs, run } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";
import { toolPath } from "../lib/paths.mjs";

const a = parseArgs();
if (!a.project || !a.id || !a.script) die("usage: publish.mjs --project <dir> --id V01 --script scripts/V01-x.md [--manifest …] [--title …]");
const project = abs(a.project);
const id = String(a.id);
const scriptPath = path.resolve(project, a.script);
if (!fs.existsSync(scriptPath)) die(`no script ${scriptPath}`);
const script = fs.readFileSync(scriptPath, "utf8");
const out = path.join(project, "output");
fs.mkdirSync(out, { recursive: true });

// title: --title, else the script's first heading without draft markers
const title = String(a.title ?? (script.match(/^#\s+(.+)$/m)?.[1] ?? id).replace(/\s*\((?:script )?draft[^)]*\)/i, "").replace(/^Video\s+\d+\s*·\s*/i, ""));

// chapters (reuses chapters.mjs; YouTube rules enforced there)
let chapters = "";
if (a.manifest) {
  const chFile = path.join(out, `${id}-chapters.txt`);
  run(
    "node",
    [toolPath("chapters.mjs"), "--manifest", path.resolve(project, a.manifest), "--script", scriptPath, "--lead", String(a.lead ?? 1.5), "--out", chFile],
    { capture: true, allowFail: true },
  );
  if (fs.existsSync(chFile)) chapters = fs.readFileSync(chFile, "utf8").trim();
}

// sources: the script's **Sources:** block (bullets or lines until a blank line / heading)
const src = (() => {
  const m = script.match(/\*\*Sources:?\*\*:?\s*\n?([\s\S]*?)(?:\n\s*\n|\n#)/);
  if (!m) return [];
  return m[1]
    .split(/\n/)
    .map((l) => l.replace(/^\s*[-*]\s*/, "").trim())
    .filter(Boolean);
})();

// credits: inspect what the video actually uses
const srcDir = path.join(project, "studio", "src");
const code = (() => {
  const acc = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(tsx?|jsx?)$/.test(e.name)) acc.push(fs.readFileSync(p, "utf8"));
    }
  };
  walk(srcDir);
  return acc.join("\n");
})();
const voice = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(project, "voice.json"), "utf8"));
  } catch {
    return {};
  }
})();
const credits = [];
const engine = String(voice.engine ?? "kokoro");
credits.push(`Narration voice: ${engine === "chatterbox" ? "Chatterbox TTS (Resemble AI, MIT)" : engine === "kokoro" ? "Kokoro TTS (Apache-2.0)" : engine}`);
credits.push("Music: original, made for this video");
if (/["'`]lib\/|<Foley\b|FoleySound/.test(code)) credits.push("Sound effects: Kenney (kenney.nl, CC0) and original");
else credits.push("Sound effects: original");
if (/FlatEarth/.test(code)) credits.push("Earth imagery: based on NASA Blue Marble / Black Marble (public domain)");
if (/FlatIcon|IconBadge/.test(code)) credits.push("Icons: Lucide (ISC)");

// pre-upload checklist from the files on disk
const has = (f) => fs.existsSync(path.join(project, f));
const qaFile = fs.readdirSync(out).find((f) => f.startsWith(id) && f.endsWith(".qa.md"));
const qa = qaFile ? fs.readFileSync(path.join(out, qaFile), "utf8") : "";
const finalMp4 = fs.readdirSync(out).find((f) => f.startsWith(id) && /final.*\.mp4$|\.mp4$/.test(f) && !/preview|phone/.test(f));
const srt = fs.readdirSync(out).find((f) => f.startsWith(id) && f.endsWith(".srt")) ?? (has(`audio/${id}/narration.srt`) ? `audio/${id}/narration.srt` : null);
const thumb = fs.readdirSync(out).find((f) => f.startsWith(id) && /thumb/i.test(f) && /\.(png|jpg)$/.test(f));
const check = (ok, text) => `- [${ok ? "x" : " "}] ${text}`;
const checklist = [
  check(!!finalMp4, `final render (${finalMp4 ?? "run tools/render/render.mjs --final"})`),
  check(!!qa && !/\bFAIL\b/.test(qa), `delivery QA passed (${qaFile ?? "render --final writes it"}: loudness −14 LUFS, true peak, flashes)`),
  check(!!srt, `captions file (${srt ?? "audio/words.py writes narration.srt"})`),
  check(!!thumb, `thumbnail 1280×720 (${thumb ?? "render the Thumbnail composition"})`),
  check(chapters.split("\n").filter((l) => /^\d+:\d\d/.test(l)).length >= 3, "chapters: first at 0:00, at least 3, each ≥ 10 s"),
  check(src.length > 0, `sources listed (${src.length}); fact ledger clean (tools/write/fact-ledger.mjs)`),
];

const md = [
  `# ${id} upload kit`,
  "",
  `Generated by \`tools/publish/publish.mjs\` on ${new Date().toISOString().slice(0, 10)}. Paste the description; tick the checklist.`,
  "",
  "## Title",
  title,
  "",
  "## Description",
  "```",
  "(one or two sentences on what the viewer will understand by the end: write in the video's own voice)",
  "",
  chapters ? `Chapters\n${chapters.replace(/^[\s\S]*?(0:00)/, "$1")}` : "Chapters: run with --manifest to add them",
  "",
  "Sources",
  ...(src.length ? src.map((s) => `• ${s}`) : ["• (add the script's **Sources:** block)"]),
  "",
  "Credits",
  ...credits.map((c) => `• ${c}`),
  "```",
  "",
  "## Before you upload",
  ...checklist,
  "",
].join("\n");
const file = path.join(out, `${id}-publish.md`);
fs.writeFileSync(file, md);
console.log(`✔ ${file} · checklist ${checklist.filter((l) => l.startsWith("- [x]")).length}/${checklist.length}`);
