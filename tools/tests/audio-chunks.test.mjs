// Unit tests for the render tool's pure audio logic. Run: node tools/maintain/test.mjs (node:test, no dependencies).
// These protect resume and invalidation: a wrong length or an unstable key either re-renders audio for nothing or,
// worse, reuses a stale or half-written chunk (wrong sound, or sound drifting out of sync).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { audioAssetsHash, chunkAudioKey, chunkAudioValid, expectedSamples, samplesMatch } from "../lib/audio-chunks.mjs";

describe("expectedSamples + samplesMatch", () => {
  it("is frames × rate ÷ fps", () => {
    assert.equal(expectedSamples(48, 24, 48000), 96000);
    assert.equal(expectedSamples(1440, 24, 48000), 2880000);
    assert.equal(expectedSamples(30, 30, 44100), 44100);
  });

  it("rounds fractional fps and allows ±1 sample for it", () => {
    const n = expectedSamples(1000, 29.97, 48000);
    assert.equal(n, Math.round((1000 * 48000) / 29.97));
    assert.equal(samplesMatch(n + 1, n), true);
    assert.equal(samplesMatch(n - 1, n), true);
  });

  it("rejects anything that would drift: 2 samples off, truncated, long or unreadable", () => {
    assert.equal(samplesMatch(96000, 96000), true);
    assert.equal(samplesMatch(96002, 96000), false);
    assert.equal(samplesMatch(95000, 96000), false); // the old 0.05 s tolerance accepted 2,400 samples off
    assert.equal(samplesMatch(NaN, 96000), false);
    assert.equal(samplesMatch(null, 96000), false);
    assert.equal(samplesMatch(Infinity, 96000), false);
  });
});

describe("chunkAudioKey", () => {
  const base = { comp: "V01", s: 0, e: 1439, fps: 24, sampleRate: 48000, assets: "a1", code: "c1" };

  it("is stable for the same inputs (cache hit)", () => {
    assert.equal(chunkAudioKey(base), chunkAudioKey({ ...base }));
  });

  it("changes for every input that can change the samples", () => {
    for (const k of ["comp", "s", "e", "fps", "sampleRate", "assets", "code"])
      assert.notEqual(chunkAudioKey({ ...base, [k]: typeof base[k] === "number" ? base[k] + 1 : `${base[k]}x` }), chunkAudioKey(base), `${k} must invalidate`);
  });

  it("ignores video-only settings, so a preview→final switch keeps the audio", () => {
    assert.equal(chunkAudioKey({ ...base, crf: 16, scale: 1 }), chunkAudioKey({ ...base, crf: 23, scale: 0.5 }));
  });

  describe("--scenes mode", () => {
    const sc = { ...base, sceneFp: "scene-A", timeline: "t1" };
    it("follows the chunk's scene fingerprint, not the whole bundle (other scenes' edits keep this audio)", () => {
      assert.equal(chunkAudioKey({ ...sc, code: "c2" }), chunkAudioKey(sc));
      assert.notEqual(chunkAudioKey({ ...sc, sceneFp: "scene-A2" }), chunkAudioKey(sc));
    });
    it("still changes with the timeline (music level, ducking) and the audio files", () => {
      assert.notEqual(chunkAudioKey({ ...sc, timeline: "t2" }), chunkAudioKey(sc));
      assert.notEqual(chunkAudioKey({ ...sc, assets: "a2" }), chunkAudioKey(sc));
    });
  });
});

describe("chunkAudioValid", () => {
  const key = chunkAudioKey({ comp: "V01", s: 0, e: 47, fps: 24, sampleRate: 48000, assets: "a", code: "c" });
  const ok = { storedKey: key, key, samples: 96000, frames: 48, fps: 24, sampleRate: 48000 };
  it("accepts the right key with the exact length", () => assert.equal(chunkAudioValid(ok), true));
  it("rejects a missing or different key", () => {
    assert.equal(chunkAudioValid({ ...ok, storedKey: null }), false);
    assert.equal(chunkAudioValid({ ...ok, storedKey: `${key}x` }), false);
  });
  it("rejects a half-written or unreadable file", () => {
    assert.equal(chunkAudioValid({ ...ok, samples: 40000 }), false);
    assert.equal(chunkAudioValid({ ...ok, samples: NaN }), false);
  });
});

describe("audioAssetsHash", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "es-assets-"));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "narration"));
  const wav = path.join(dir, "narration", "V01.wav");
  fs.writeFileSync(wav, "aaaa");
  fs.writeFileSync(path.join(dir, "frame.png"), "png");
  const h0 = audioAssetsHash(dir);

  it("is stable when nothing changed", () => assert.equal(audioAssetsHash(dir), h0));
  it("changes when an audio file is replaced under the same name (re-voiced narration)", () => {
    fs.writeFileSync(wav, "bbbbbb");
    assert.notEqual(audioAssetsHash(dir), h0);
  });
  it("ignores non-audio files", () => {
    const h1 = audioAssetsHash(dir);
    fs.writeFileSync(path.join(dir, "frame.png"), "png2");
    assert.equal(audioAssetsHash(dir), h1);
  });
  it("is empty-safe for a missing folder", () => assert.equal(typeof audioAssetsHash(path.join(dir, "nope")), "string"));
});
