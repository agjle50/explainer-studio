// The render's chunk plans. A gap drops frames (and their audio) from the video, an overlap repeats them, and a wrong
// scene fingerprint either re-renders everything or, worse, reuses a chunk that shows an old version of a scene.
// (Restores the coverage the v1 audio-chunk plan tests had, against the v2 render pipeline.)
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chunkRanges } from "../lib/chunks.mjs";
import { scenePlan } from "../lib/scene-deps.mjs";

/** every frame F0..F1 exactly once, in order */
const assertCovers = (plan, F0, F1) => {
  assert.equal(plan[0].s, F0, "starts at the first frame");
  assert.equal(plan.at(-1).e, F1, "ends at the last frame");
  for (const p of plan) assert.ok(p.e >= p.s, `chunk ${p.s}-${p.e} is not empty`);
  for (let i = 1; i < plan.length; i++) assert.equal(plan[i].s, plan[i - 1].e + 1, `no gap or overlap at chunk ${i}`);
};

describe("chunkRanges (plain render)", () => {
  it("covers the range exactly, in order, with no gaps or overlaps", () => {
    const plan = chunkRanges(0, 47, 24);
    assert.deepEqual(plan, [
      { s: 0, e: 23 },
      { s: 24, e: 47 },
    ]);
    assertCovers(plan, 0, 47);
  });
  it("makes the last chunk shorter when the range does not divide evenly", () => {
    assert.deepEqual(chunkRanges(0, 50, 20).at(-1), { s: 40, e: 50 });
    assertCovers(chunkRanges(0, 50, 20), 0, 50);
  });
  it("renders one chunk when the chunk size exceeds the range", () => {
    assert.deepEqual(chunkRanges(100, 120, 1000), [{ s: 100, e: 120 }]);
  });
  it("keeps a non-zero start frame (--frames / --at renders)", () => {
    const plan = chunkRanges(100, 199, 30);
    assert.equal(plan.length, 4);
    assertCovers(plan, 100, 199);
  });
  it("handles a one-frame range and one-frame chunks", () => {
    assert.deepEqual(chunkRanges(7, 7, 1440), [{ s: 7, e: 7 }]);
    assertCovers(chunkRanges(0, 9, 1), 0, 9);
  });
  it("rejects ranges and chunk sizes that would silently lose frames", () => {
    assert.throws(() => chunkRanges(0, 100, 0), /at least 1/);
    assert.throws(() => chunkRanges(0, 100, -5), /at least 1/);
    assert.throws(() => chunkRanges(0, 100, 2.5), /whole frame/);
    assert.throws(() => chunkRanges(50, 10, 24), /empty or negative/);
    assert.throws(() => chunkRanges(-1, 10, 24), /empty or negative/);
    assert.throws(() => chunkRanges(0, NaN, 24), /whole frame/);
  });
});

describe("scenePlan (--scenes render)", () => {
  // a throwaway project: two scenes, scene B imports a helper; 24 fps, lead 1 s, outro 1 s
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "es-plan-"));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const src = path.join(dir, "src");
  fs.mkdirSync(src, { recursive: true });
  const write = (f, s) => fs.writeFileSync(path.join(src, f), s);
  write("A.tsx", "export const A = () => null;\n");
  write("helper.ts", "export const k = 1;\n");
  write("B.tsx", 'import { k } from "./helper";\nexport const B = () => k;\n');
  write("scenes.ts", 'import { A } from "./A";\nimport { B } from "./B";\nexport const scenes = { "scene-a": A, "scene-b": B };\n');
  const manifestFile = path.join(dir, "manifest.json");
  fs.writeFileSync(manifestFile, JSON.stringify({ duration: 20, scenes: { "scene-a": { start: 0 }, "scene-b": { start: 10 } } }));
  const fps = 24;
  const end = Math.round((20 + 1) * fps) + Math.round(1 * fps) - 1; // last frame of the composition
  const plan = (F0 = 0, F1 = end, maxChunk = 100) =>
    scenePlan({
      root: dir,
      project: dir,
      manifestFile,
      mapFile: path.join(src, "scenes.ts"),
      fps,
      lead: 1,
      outro: 1,
      crossfade: 10,
      F0,
      F1,
      maxChunk,
      settings: { crf: 16 },
      exact: true,
    }).plan;

  it("covers the whole composition with no gaps or overlaps, cut at the scene boundary", () => {
    const p = plan();
    assertCovers(p, 0, end);
    const bStart = Math.round((10 + 1) * fps);
    assert.ok(
      p.some((c) => c.s === bStart),
      "a chunk starts exactly where scene B starts",
    );
    assert.ok(
      p.every((c) => c.e < bStart || c.s >= bStart),
      "no chunk spans both scenes",
    );
    assert.ok(
      p.every((c) => c.e - c.s + 1 <= 100),
      "no chunk is longer than --chunk",
    );
  });
  it("covers a partial range (--frames) exactly", () => {
    assertCovers(plan(200, 300), 200, 300);
  });
  it("is stable when nothing changed (cache hit)", () => {
    assert.deepEqual(
      plan().map((c) => c.fp),
      plan().map((c) => c.fp),
    );
  });
  it("re-renders only scene B when B's own import changes", () => {
    const before = plan();
    write("helper.ts", "export const k = 2;\n");
    const after_ = plan();
    for (let i = 0; i < before.length; i++) {
      const changed = before[i].fp !== after_[i].fp;
      assert.equal(changed, before[i].scene === "scene-b", `chunk ${before[i].s}-${before[i].e} (${before[i].scene})`);
    }
  });
  it("re-renders scene A and B's first chunk (A shows under B's cross-fade) when A changes", () => {
    const before = plan();
    write("A.tsx", "export const A = () => 1;\n");
    const after_ = plan();
    const bFirst = before.findIndex((c) => c.scene === "scene-b");
    for (let i = 0; i < before.length; i++) {
      const changed = before[i].fp !== after_[i].fp;
      const expected = before[i].scene === "scene-a" || i === bFirst;
      assert.equal(changed, expected, `chunk ${before[i].s}-${before[i].e} (${before[i].scene})`);
    }
  });
  it("refuses a manifest scene that has no component", () => {
    fs.writeFileSync(manifestFile, JSON.stringify({ duration: 20, scenes: { "scene-a": { start: 0 }, "scene-x": { start: 10 } } }));
    assert.throws(() => plan(), /no component for scene\(s\): scene-x/);
  });
});
