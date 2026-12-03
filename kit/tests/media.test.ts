// Unit tests for music sync (beats.ts) and procedural splats (three/splatShapes.ts). Run: node tools/maintain/test.mjs
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { beatPulse, lastIndex, nearestBeat, snapToBeat } from "../src/beats";
import { cloudSplats, galaxySplats } from "../src/three/splatShapes";

const marks = [10, 20, 30];

describe("beats", () => {
  it("finds the last mark at or before a frame", () => {
    assert.equal(lastIndex(5, marks), -1);
    assert.equal(lastIndex(10, marks), 0);
    assert.equal(lastIndex(29, marks), 1);
    assert.equal(lastIndex(99, marks), 2);
  });
  it("pulses 1 on a beat, halves every `half` frames, 0 before the music", () => {
    assert.equal(beatPulse(5, marks), 0);
    assert.equal(beatPulse(20, marks), 1);
    assert.equal(beatPulse(23, marks, { half: 3 }), 0.5);
    assert.equal(beatPulse(26, marks, { half: 3 }), 0.25);
    // the music starts at frame 100 of the composition: marks count from there
    assert.equal(beatPulse(120, marks, { from: 100 }), 1);
    assert.equal(beatPulse(105, marks, { from: 100 }), 0);
  });
  it("snaps only within the window, to the nearest mark", () => {
    assert.equal(nearestBeat(14, marks), 10);
    assert.equal(nearestBeat(16, marks), 20);
    assert.equal(nearestBeat(15, marks), 10); // a tie goes to the earlier mark
    assert.equal(snapToBeat(17, marks, 4), 20);
    assert.equal(snapToBeat(14, marks, 3), 14); // 4 frames from 10: outside a 3-frame window, left alone
    assert.equal(snapToBeat(118, marks, 4, 100), 120);
  });
});

describe("procedural splats", () => {
  it("are deterministic per seed and differ between seeds", () => {
    assert.deepEqual(galaxySplats({ count: 50, seed: 3 }), galaxySplats({ count: 50, seed: 3 }));
    assert.notDeepEqual(galaxySplats({ count: 50, seed: 3 }), galaxySplats({ count: 50, seed: 4 }));
  });
  it("stay inside their bounds with valid colours and opacity", () => {
    for (const s of galaxySplats({ count: 500, radius: 2 })) {
      assert.ok(Math.hypot(s.c[0], s.c[2]) <= 2 + 1e-9);
      assert.ok(s.rgb.every((v) => v >= 0 && v <= 1) && s.a > 0 && s.a <= 1);
    }
    for (const s of cloudSplats({ count: 500, extent: [3, 1, 2] })) {
      assert.ok(Math.abs(s.c[0]) <= 3 && Math.abs(s.c[1]) <= 1 && Math.abs(s.c[2]) <= 2);
      assert.ok(s.rgb.every((v) => v >= 0 && v <= 1));
    }
  });
  it("galaxy colour drifts from core hue to rim hue", () => {
    const g = galaxySplats({ count: 4000, hue: [0.0, 0.66] }); // red core → blue rim
    const core = g.filter((s) => Math.hypot(s.c[0], s.c[2]) < 0.5);
    const rim = g.filter((s) => Math.hypot(s.c[0], s.c[2]) > 3);
    const avg = (xs: typeof g, k: number) => xs.reduce((t, s) => t + s.rgb[k], 0) / xs.length;
    assert.ok(avg(core, 0) > avg(core, 2), "core is redder");
    assert.ok(avg(rim, 2) > avg(rim, 0), "rim is bluer");
  });
});
