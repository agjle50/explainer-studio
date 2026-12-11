// Property: the tools' frame maths (tools/lib/cues.mjs, used by es cues and es lint-scene without rendering) is the
// kit's (makeTimeline) for every manifest: same scene starts and lengths, same sentence frames, same t.at() answer.
// The two are separate code; bugs "cue frames ignore the lead-in" and the manim lead/outro ones were the two drifting.
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeTimeline, type Manifest } from "../src/timeline";
// @ts-expect-error plain .mjs (no types), bundled by esbuild for the test run
import { findSentence, sceneTimeline } from "../../tools/lib/cues.mjs";
// @ts-expect-error plain .mjs
import { forAll } from "../../tools/tests/prop.mjs";

type G = { int: (a: number, b: number) => number; float: (a: number, b: number) => number; pick: <T>(xs: T[]) => T; word: (n?: number) => string };

const manifest = (g: G) => {
  const n = g.int(1, 5);
  let t = g.float(0, 2);
  const scenes: Manifest["scenes"] = {};
  const sentences: Manifest["sentences"] = [];
  for (let k = 0; k < n; k++) {
    const start = t;
    const len = g.float(0.5, 25);
    for (let s = start + g.float(0, 1); s < start + len - 0.2; s += g.float(0.3, 7)) {
      const words = Array.from({ length: g.int(1, 6) }, () => g.word(g.int(1, 7)));
      sentences.push({ i: sentences.length, scene: `s${k}`, text: words.join(" "), start: s, end: Math.min(start + len, s + g.float(0.2, 5)) });
    }
    scenes[`s${k}`] = { start, end: start + len };
    t = start + len;
  }
  const m: Manifest = { sampleRate: 48000, duration: t, scenes, sentences };
  return { m, opts: { fps: g.pick([24, 25, 30, 60]), lead: g.float(0, 4), outro: g.float(0, 6) }, q: g.int(0, 1000) };
};

test("tools/lib/cues.mjs computes the kit's frames for every manifest", () => {
  forAll(manifest, ({ m, opts, q }: ReturnType<typeof manifest>) => {
    const kit = makeTimeline(m, opts);
    const tools = sceneTimeline(m, opts);
    assert.equal(tools.durationInFrames, kit.durationInFrames);
    for (const id of Object.keys(m.scenes)) {
      const [k, t] = [kit.scenes[id], tools.scenes[id]];
      assert.equal(t.from, k.from, `${id} start`);
      assert.equal(t.dur, k.dur, `${id} length`);
      assert.deepEqual(
        t.sentences.map((s: { from: number; to: number }) => [s.from, s.to]),
        k.sentences.map((s) => [s.from, s.to]),
      );
      // the same sentence for the same query: whole sentences and prefixes of them
      for (const s of k.sentences) {
        const words = s.text.split(" ");
        for (const query of [s.text, words.slice(0, 1 + (q % words.length)).join(" ")]) {
          let kitFrom: number | null = null;
          try {
            kitFrom = k.at(query);
          } catch {
            kitFrom = null; // a query that normalises to nothing
          }
          const found = findSentence(t, query);
          assert.equal(found ? found.from : null, kitFrom, `"${query}"`);
        }
      }
    }
  });
});
