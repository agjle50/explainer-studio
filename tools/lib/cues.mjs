// The narration timeline as the kit sees it, for tools that must answer "which frame?" without rendering
// (es cues, es lint-scene). Mirrors kit/src/timeline.tsx makeTimeline: same frame maths, same sentence match
// priority (exact → starts with → contains), same word matching. tools/tests/cues.test.mjs pins the behaviour.
import fs from "node:fs";
import path from "node:path";

export const norm = (x) =>
  String(x)
    .toLowerCase()
    .replace(/[\s"“”'’.,!?;:]+/g, " ")
    .trim();
export const wnorm = (x) =>
  String(x)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Scenes with scene-relative sentence and word frames, exactly as makeTimeline computes them. */
export function sceneTimeline(m, { fps = 24, lead = 1.5, outro = 4 } = {}) {
  const f = (sec) => Math.round((sec + lead) * fps);
  const ids = Object.keys(m.scenes);
  const scenes = {};
  ids.forEach((id, k) => {
    const start = k === 0 ? 0 : f(m.scenes[id].start);
    const next = k + 1 < ids.length ? f(m.scenes[ids[k + 1]].start) : f(m.duration) + Math.round(outro * fps);
    const sentences = m.sentences
      .filter((s) => s.scene === id)
      .map((s) => ({
        text: s.text,
        n: norm(s.text),
        start: s.start,
        from: f(s.start) - start,
        to: f(s.end) - start,
        words: (s.words ?? []).map((w) => ({ w: w.w, n: wnorm(w.w), from: f(w.s) - start })),
      }));
    scenes[id] = { id, from: start, dur: next - start, sentences };
  });
  return { fps, lead, outro, scenes, durationInFrames: f(m.duration) + Math.round(outro * fps) };
}

/** The sentence t.at(text) resolves to, or null (same priority as the kit). */
export function findSentence(scene, text) {
  const q = norm(text);
  return scene.sentences.find((s) => s.n === q) ?? scene.sentences.find((s) => s.n.startsWith(q)) ?? scene.sentences.find((s) => s.n.includes(q)) ?? null;
}

/** The frame t.word(phrase, within) resolves to, or { error } explaining why it can't. */
export function findWord(scene, phrase, within) {
  const target = within ? findSentence(scene, within) : null;
  if (within && !target) return { error: `no sentence contains "${within}"` };
  const pool = target ? target.words : scene.sentences.flatMap((s) => s.words);
  if (!pool.length) {
    const s = target ?? findSentence(scene, phrase);
    return s ? { frame: s.from } : { error: `no sentence contains "${phrase}" (no word timings)` };
  }
  const q = String(phrase).split(/\s+/).map(wnorm).filter(Boolean);
  for (let i = 0; i + q.length <= pool.length; i++) if (q.every((t, j) => pool[i + j].n === t)) return { frame: pool[i].from };
  return { error: `no words "${phrase}"${within ? ` in "${within}"` : ""}` };
}

/**
 * The videos of a studio: every src/videos/<id>/ with a manifest.json, its timeline options (read from the
 * makeTimeline(...) call in that folder) and its scene map (scene id → component file, from the file that maps ids
 * to imported components, e.g. scenes.ts).
 */
export function videosOf(studio) {
  const root = path.join(studio, "src", "videos");
  if (!fs.existsSync(root)) return [];
  const out = [];
  for (const id of fs.readdirSync(root)) {
    const dir = path.join(root, id);
    const manifest = path.join(dir, "manifest.json");
    if (!fs.existsSync(manifest)) continue;
    const files = fs.readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
    const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")]));
    const tlSrc = Object.values(src).find((s) => s.includes("makeTimeline(")) ?? "";
    const opt = (k, d) => Number((tlSrc.match(new RegExp(`${k}:\\s*([\\d.]+)`)) ?? [])[1] ?? d);
    const sceneFiles = {};
    for (const [f, s] of Object.entries(src)) {
      const imports = Object.fromEntries(
        [...s.matchAll(/import\s*\{([^}]+)\}\s*from\s*"\.\/([\w.-]+)"/g)].flatMap((m) => m[1].split(",").map((n) => [n.trim(), m[2]])),
      );
      for (const m of s.matchAll(/["']?([\w-]+)["']?\s*:\s*([A-Z]\w*)\s*[,\n}]/g)) {
        const file = imports[m[2]];
        if (file) sceneFiles[m[1]] = path.join(dir, files.find((x) => x.replace(/\.tsx?$/, "") === file) ?? `${file}.tsx`);
      }
      if (Object.keys(sceneFiles).length && /SCENES|scenes=/.test(s)) break;
    }
    out.push({ id, dir, manifest, fps: opt("fps", 24), lead: opt("lead", 1.5), outro: opt("outro", 4), sceneFiles, mtime: fs.statSync(manifest).mtimeMs });
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

/** The video that has `scene` (newest manifest first), or the one with `id`, or the newest. */
export function pickVideo(studio, { id, scene } = {}) {
  const vids = videosOf(studio);
  if (id) return vids.find((v) => v.id === id) ?? null;
  if (scene) return vids.find((v) => JSON.parse(fs.readFileSync(v.manifest, "utf8")).scenes[scene]) ?? null;
  return vids[0] ?? null;
}

const STR = String.raw`"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|\x60([^\x60$]*)\x60`;
const strOf = (m, i) => m[i] ?? m[i + 1] ?? m[i + 2];

/** Every cue call (es lint-scene) in a scene file: { line, kind, args: [phrase, within?] } (+ the count of dynamic ones skipped). */
export function cuesIn(src) {
  const vars = [...src.matchAll(/(?:const|let)\s+(\w+)\s*=\s*useScene\(\)/g)].map((m) => m[1]);
  if (!vars.length) vars.push("t");
  const v = vars.join("|");
  const helpers = [...src.matchAll(new RegExp(String.raw`(?:const|let)\s+(\w+)\s*=\s*\(\s*\w+[^)]*\)\s*(?::[^=]+)?=>\s*(?:${v})\.word\(`, "g"))].map(
    (m) => m[1],
  );
  const out = [];
  let dynamic = 0;
  const lineOf = (i) => src.slice(0, i).split("\n").length;
  const call = new RegExp(
    String.raw`\b(?:(?:${v})\.(at|span|word)|(${helpers.join("|") || "\\b_no_helper_"}))\(\s*(?:${STR})(?:\s*,\s*(?:${STR}))?\s*[,)]`,
    "g",
  );
  for (const m of src.matchAll(call)) {
    const kind = m[1] ?? "word";
    const phrase = strOf(m, 3);
    const within = strOf(m, 6);
    out.push({ line: lineOf(m.index), kind, args: [phrase, within].filter((x) => x !== undefined) });
  }
  for (const m of src.matchAll(new RegExp(String.raw`\b(?:${v})\.(?:at|span|word)\(\s*\x60[^\x60]*\$\{`, "g"))) (dynamic++, void m);
  return { cues: out, dynamic };
}

// Kit pitfalls a scene can fall into without rendering (es lint-scene). Each is a library used around the kit
// wrapper that makes it work under Remotion's one-draw-per-frame rendering.
const PITFALLS = [
  [
    /import\s*\{[^}]*\bEffectComposer\b[^}]*\}\s*from\s*["']@react-three\/postprocessing["']/,
    "EffectComposer imported directly: it renders black frames under Remotion. Use <Effects> from @kit/three/Effects",
  ],
  [
    /\bnew\s+SplatMesh\s*\(|import\s*\{[^}]*\bSplatMesh\b[^}]*\}\s*from\s*["']@sparkjsdev\/spark["']/,
    "SplatMesh used directly: frames render before the sort. Use <Splats> from @kit/three/Splats",
  ],
  [
    /\bsplats=\{\s*(?:galaxySplats|cloudSplats)\s*\(/,
    "splats built inline: a new list every frame rebuilds the whole splat mesh every frame. Build it once: useMemo(() => galaxySplats(…), [])",
  ],
];
export function scenePitfalls(src) {
  const out = [];
  for (const [re, msg] of PITFALLS) {
    const m = re.exec(src);
    if (m) out.push({ line: src.slice(0, m.index).split("\n").length, msg });
  }
  return out;
}
