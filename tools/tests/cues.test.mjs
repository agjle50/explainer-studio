// Unit tests for the no-render cue tools (es cues, es lint-scene) and the es command table.
// The cue maths must match kit/src/timeline.tsx exactly (same manifest as kit/tests/logic.test.ts), or lint-scene
// would pass a cue the renderer rejects.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { cuesIn, findSentence, findWord, sceneTimeline, scenePitfalls } from "../lib/cues.mjs";
import { ROOT, TOOL_STAGE, toolPath } from "../lib/paths.mjs";
import { COMMANDS, helpMarkdown, keepLine, suggest } from "../../es.mjs";

const m = {
  sampleRate: 24000,
  duration: 20,
  scenes: { a: { start: 0, end: 8 }, b: { start: 8, end: 20 } },
  sentences: [
    { i: 0, scene: "a", text: "Client, and server.", start: 0.5, end: 2 },
    { i: 1, scene: "a", text: "Server.", start: 3, end: 4 },
    {
      i: 2,
      scene: "b",
      text: "A packet leaves the laptop.",
      start: 9,
      end: 11,
      words: [
        { w: "A", s: 9, e: 9.2 },
        { w: "packet", s: 9.2, e: 9.6 },
        { w: "leaves", s: 9.6, e: 10 },
        { w: "the", s: 10, e: 10.1 },
        { w: "laptop.", s: 10.1, e: 11 },
      ],
    },
  ],
};
const tl = sceneTimeline(m, { fps: 24, lead: 1.5, outro: 4 });

describe("sceneTimeline (same numbers as the kit's makeTimeline)", () => {
  it("scene frames include the lead-in; the first scene starts at 0", () => {
    assert.equal(tl.scenes.a.from, 0);
    assert.equal(tl.scenes.b.from, Math.round((8 + 1.5) * 24));
    assert.equal(tl.durationInFrames, Math.round((20 + 1.5) * 24) + 4 * 24);
  });
  it('prefers the exact sentence ("Server." must not hit "Client, and server.")', () => {
    assert.equal(findSentence(tl.scenes.a, "Server.").from, Math.round((3 + 1.5) * 24));
  });
  it("words, multi-word phrases and words within a sentence", () => {
    const b = tl.scenes.b;
    assert.equal(findWord(b, "packet").frame, Math.round((9.2 + 1.5) * 24) - b.from);
    assert.equal(findWord(b, "leaves the").frame, Math.round((9.6 + 1.5) * 24) - b.from);
    assert.equal(findWord(b, "laptop", "A packet leaves").frame, Math.round((10.1 + 1.5) * 24) - b.from);
  });
  it("reports why a cue can't resolve", () => {
    assert.match(findWord(tl.scenes.b, "server").error, /no words "server"/);
    assert.match(findWord(tl.scenes.b, "laptop", "nowhere").error, /no sentence contains "nowhere"/);
    assert.equal(findSentence(tl.scenes.a, "nonexistent"), null);
  });
});

describe("cuesIn (what lint-scene reads from a scene file)", () => {
  const src = `
const t = useScene();
const w = (word: string, within: string) => t.word(word, within);
const a = t.at("Server.");
const b = t.word("packet", "A packet leaves");
const c = w("laptop", 'A packet leaves');
const d = t.span(\`Client, and server.\`);
const e = t.at(\`\${dyn}\`);
const arr = [1, 2].at(-1);`;
  const { cues, dynamic } = cuesIn(src);
  it("finds at / word / span calls and helper calls, with their line numbers", () => {
    assert.deepEqual(
      cues.map((c) => [c.kind, ...c.args]),
      [
        ["at", "Server."],
        ["word", "packet", "A packet leaves"],
        ["word", "laptop", "A packet leaves"],
        ["span", "Client, and server."],
      ],
    );
    assert.equal(cues[0].line, 4);
  });
  it("skips template strings with ${…} and array .at(-1)", () => assert.equal(dynamic, 1));
});

describe("es command table", () => {
  it("every command's script exists", () => {
    for (const [n, c] of Object.entries(COMMANDS)) assert.ok(fs.existsSync(path.join(ROOT, c[1])), `es ${n}: ${c[1]} missing`);
  });
  it("every mapped tool exists where toolPath says", () => {
    for (const n of Object.keys(TOOL_STAGE)) assert.ok(fs.existsSync(toolPath(n)), `${n} → ${toolPath(n)}`);
  });
  it("tools/README.md is the generated one (es help --md)", () => {
    assert.equal(fs.readFileSync(path.join(ROOT, "tools", "README.md"), "utf8").replace(/\r\n/g, "\n"), helpMarkdown());
  });
  it("brief mode keeps top-level status lines and errors, drops sub-steps and noise", () => {
    assert.equal(keepLine("✔ done"), true);
    assert.equal(keepLine("▶ chunk 3"), true);
    assert.equal(keepLine("  ✓ chunk-0003 already rendered"), false);
    assert.equal(keepLine("    chunk 3  45%  rendered 600"), false);
    assert.equal(keepLine("Error: something broke"), true);
  });
  it("suggests the command a typo meant, and nothing for nonsense", () => {
    assert.deepEqual(suggest("rendr").slice(0, 1), ["render"]);
    assert.ok(suggest("ad-chek").includes("ad-check"));
    assert.ok(suggest("lint-scen").includes("lint-scene"));
    assert.deepEqual(suggest("qqqqqqqq"), []);
  });
});

describe("scene pitfalls", () => {
  it("flags EffectComposer and SplatMesh used directly, not the kit wrappers", () => {
    const bad = 'import React from "react";\nimport { Bloom, EffectComposer } from "@react-three/postprocessing";\nconst m = new SplatMesh({ url });\n';
    const p = scenePitfalls(bad);
    assert.equal(p.length, 2);
    assert.equal(p[0].line, 2);
    assert.match(p[0].msg, /<Effects>/);
    assert.match(p[1].msg, /<Splats>/);
  });
  it("flags splats built inline (rebuilt every frame), not ones built once", () => {
    assert.equal(scenePitfalls("<Splats splats={galaxySplats({ count: 9000 })} />").length, 1);
    assert.deepEqual(scenePitfalls("const g = useMemo(() => galaxySplats({ count: 9000 }), []);\n<Splats splats={g} />"), []);
  });
  it("passes scenes that use the kit wrappers", () => {
    const ok =
      'import { Bloom } from "@react-three/postprocessing";\nimport { Effects } from "@kit/three/Effects";\nimport { Splats } from "@kit/three/Splats";\n';
    assert.deepEqual(scenePitfalls(ok), []);
  });
});
