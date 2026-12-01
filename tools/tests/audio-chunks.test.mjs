// Unit tests for the render tool's pure audio-chunk logic. Run: node tools/test.mjs (node:test, no dependencies).
// These protect resume: wrong boundaries, wrong durations or an unstable fingerprint either re-render everything
// silently or, worse, reuse a stale or half-written chunk.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { audioChunkPlan, audioChunkSeconds, audioDurationMatches, audioFingerprint, audioIsStale } from "../audio-chunks.mjs";

const ranges = (plan) => plan.map((p) => [p.s, p.e]);

describe("audioChunkPlan", () => {
  it("covers the range exactly, in order, with no gaps or overlaps", () => {
    const plan = audioChunkPlan(0, 47, 24);
    assert.deepEqual(ranges(plan), [
      [0, 23],
      [24, 47],
    ]);
    assert.deepEqual(
      plan.map((p) => p.name),
      ["audio-chunk-0000", "audio-chunk-0001"],
    );
    assert.equal(plan[0].s, 0);
    assert.equal(plan.at(-1).e, 47);
    for (let i = 1; i < plan.length; i++) assert.equal(plan[i].s, plan[i - 1].e + 1);
  });

  it("makes the last chunk shorter when the range does not divide evenly", () => {
    assert.deepEqual(ranges(audioChunkPlan(0, 50, 20)), [
      [0, 19],
      [20, 39],
      [40, 50],
    ]);
  });

  it("renders one chunk when the chunk size exceeds the range", () => {
    assert.deepEqual(ranges(audioChunkPlan(100, 120, 1000)), [[100, 120]]);
  });

  it("keeps a non-zero start frame (--frames / --at renders)", () => {
    const plan = audioChunkPlan(100, 199, 30);
    assert.deepEqual(ranges(plan), [
      [100, 129],
      [130, 159],
      [160, 189],
      [190, 199],
    ]);
    assert.equal(
      plan.reduce((n, p) => n + (p.e - p.s + 1), 0),
      100,
    );
  });

  it("rejects ranges and chunk sizes that would silently lose audio", () => {
    assert.throws(() => audioChunkPlan(10, 9, 10));
    assert.throws(() => audioChunkPlan(-1, 10, 10));
    assert.throws(() => audioChunkPlan(0, 10, 0));
    assert.throws(() => audioChunkPlan(0, 10, 2.5));
    assert.throws(() => audioChunkPlan(0.5, 10, 10));
  });
});

describe("audioChunkSeconds + audioDurationMatches", () => {
  it("turns frames into seconds with the composition's fps", () => {
    assert.equal(audioChunkSeconds({ s: 0, e: 23 }, 24), 1);
    assert.equal(audioChunkSeconds({ s: 24, e: 47 }, 24), 1);
    assert.equal(audioChunkSeconds({ s: 0, e: 15 }, 24), 16 / 24);
  });

  it("accepts a complete WAV and rejects truncated, long or unreadable ones", () => {
    assert.equal(audioDurationMatches(2, 2), true);
    assert.equal(audioDurationMatches(2.04, 2), true);
    assert.equal(audioDurationMatches(1.96, 2), true);
    assert.equal(audioDurationMatches(1.5, 2), false);
    assert.equal(audioDurationMatches(2.5, 2), false);
    assert.equal(audioDurationMatches(NaN, 2), false);
    assert.equal(audioDurationMatches(Infinity, 2), false);
  });
});

describe("audioFingerprint", () => {
  const base = { comp: "V01", F0: 0, F1: 1439, fps: 24, chunk: 1440, sampleRate: 48000, code: "abc123" };

  it("is stable for the same render inputs (cache hit)", () => {
    assert.equal(audioFingerprint(base), audioFingerprint({ ...base }));
    assert.deepEqual(JSON.parse(audioFingerprint(base)), base);
  });

  it("changes for every input that can change the samples", () => {
    for (const k of ["comp", "F0", "F1", "fps", "chunk", "sampleRate", "code"])
      assert.notEqual(
        audioFingerprint({ ...base, [k]: typeof base[k] === "number" ? base[k] + 1 : `${base[k]}x` }),
        audioFingerprint(base),
        `${k} must invalidate the audio`,
      );
  });

  it("ignores video-only settings, so a preview→final switch keeps the audio", () => {
    assert.equal(audioFingerprint({ ...base, crf: 16, x264: "slow", scale: 1 }), audioFingerprint({ ...base, crf: 23, x264: "veryfast", scale: 0.5 }));
  });
});

describe("audioIsStale (--scenes invalidation)", () => {
  const fp = audioFingerprint({ comp: "V01", F0: 0, F1: 1439, fps: 24, chunk: 1440, sampleRate: 48000, code: "abc123" });

  it("keeps the audio when the fingerprint matches and no scene re-rendered", () => {
    assert.equal(audioIsStale({ sceneMode: true, changedScenes: 0, cachedFingerprint: fp, fingerprint: fp }), false);
  });

  it("discards the audio when --scenes re-rendered a scene, even with a matching fingerprint", () => {
    assert.equal(audioIsStale({ sceneMode: true, changedScenes: 1, cachedFingerprint: fp, fingerprint: fp }), true);
    assert.equal(audioIsStale({ sceneMode: true, changedScenes: 7, cachedFingerprint: fp, fingerprint: fp }), true);
  });

  it("leaks no changed scenes into a normal render (the count is only read in --scenes mode)", () => {
    assert.equal(audioIsStale({ sceneMode: false, changedScenes: 3, cachedFingerprint: fp, fingerprint: fp }), false);
    assert.equal(audioIsStale({ changedScenes: 3, cachedFingerprint: fp, fingerprint: fp }), false);
  });

  it("discards the audio on the first run and whenever the fingerprint changes", () => {
    assert.equal(audioIsStale({ cachedFingerprint: null, fingerprint: fp }), true);
    assert.equal(audioIsStale({ cachedFingerprint: undefined, fingerprint: fp }), true);
    assert.equal(audioIsStale({ cachedFingerprint: fp, fingerprint: fp.replace("abc123", "def456") }), true);
    assert.equal(audioIsStale({ cachedFingerprint: fp.replace("abc123", "def456"), fingerprint: fp }), true);
  });

  it("still reports stale when the cache is missing and scenes changed", () => {
    assert.equal(audioIsStale({ sceneMode: true, changedScenes: 2, cachedFingerprint: null, fingerprint: fp }), true);
    assert.equal(audioIsStale({ sceneMode: true, changedScenes: 2, cachedFingerprint: null }), true);
  });
});
