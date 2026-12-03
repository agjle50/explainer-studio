// Unit tests for the kit's pure logic. Run: node tools/maintain/test.mjs  (bundled with the project's esbuild, run
// with node:test — no extra dependencies). Each test names the bug or rule it protects.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ease, kf, shake } from "../src/anim";
import { duckAt, mergeSpeech } from "../src/audio";
import { capText, chunkWords, type Word } from "../src/shorts";
import { explodeY } from "../src/three/explode";
import { routeAt, routePath } from "../src/three/mapCity";
import { makeTimeline, type Manifest } from "../src/timeline";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

describe("timeline (makeTimeline)", () => {
  const m: Manifest = {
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
  const tl = makeTimeline(m, { fps: 24, lead: 1.5, outro: 4 });
  it("scene frames include the lead-in; first scene starts at 0", () => {
    assert.equal(tl.scenes.a.from, 0);
    assert.equal(tl.scenes.b.from, Math.round((8 + 1.5) * 24));
    assert.equal(tl.durationInFrames, Math.round((20 + 1.5) * 24) + 4 * 24);
  });
  it('cue match prefers the exact sentence ("Server." must not hit "Client, and server.") — LESSONS', () => {
    assert.equal(tl.scenes.a.at("Server."), Math.round((3 + 1.5) * 24));
  });
  it("word cues use word timings, multi-word phrases too", () => {
    const b = tl.scenes.b;
    assert.equal(b.word("packet"), Math.round((9.2 + 1.5) * 24) - b.from);
    assert.equal(b.word("leaves the"), Math.round((9.6 + 1.5) * 24) - b.from);
  });
  it("unknown cue text throws (a silent 0 would mistime animations)", () => {
    assert.throws(() => tl.scenes.a.at("nonexistent"));
  });
  it("word cues inside a named sentence, cached answers stay identical, misses keep throwing", () => {
    const b = tl.scenes.b;
    const first = b.word("laptop", "A packet leaves");
    assert.equal(first, Math.round((10.1 + 1.5) * 24) - b.from);
    for (let i = 0; i < 3; i++) assert.equal(b.word("laptop", "A packet leaves"), first);
    assert.equal(tl.scenes.a.at("Server."), tl.scenes.a.at("Server."));
    assert.throws(() => b.word("server", "A packet leaves"));
    assert.throws(() => b.word("server", "A packet leaves"));
  });
});

describe("music ducking (B2: no pumping between sentences)", () => {
  it("merges speech ranges closer than the hold gap", () => {
    assert.deepEqual(
      mergeSpeech(
        [
          [100, 150],
          [10, 50],
          [60, 90],
        ],
        24,
      ),
      [[10, 150]],
    );
    assert.deepEqual(
      mergeSpeech(
        [
          [10, 50],
          [100, 150],
        ],
        24,
      ),
      [
        [10, 50],
        [100, 150],
      ],
    );
  });
  it("stays fully ducked inside a merged sentence gap", () => {
    const r = mergeSpeech(
      [
        [0, 100],
        [110, 200],
      ],
      24,
    );
    assert.equal(duckAt(r, 105, 6, 19), 1);
  });
  it("attack ramps up before speech, release ramps down after", () => {
    const r: [number, number][] = [[100, 200]];
    near(duckAt(r, 94, 6, 20), 0);
    near(duckAt(r, 97, 6, 20), 0.5);
    near(duckAt(r, 210, 6, 20), 0.5);
    near(duckAt(r, 220, 6, 20), 0);
  });
});

describe("shorts captions", () => {
  const words: Word[] = "Every message you send is cut into small packets. Each one".split(" ").map((w, i) => ({ w, s: i * 0.3, e: i * 0.3 + 0.25 }));
  const ch = chunkWords(words);
  it("≤ 2 words and ≤ 13 chars per chunk", () => ch.forEach((c) => assert.ok(c.text.split(" ").length <= 2 && c.text.length <= 13, c.text)));
  it("breaks after sentence punctuation", () => assert.ok(ch.some((c) => c.text.endsWith("packets."))));
  it("chunks are contiguous in time", () => ch.slice(1).forEach((c, i) => assert.ok(c.s >= ch[i].s)));
  it("capText: lowercase, no punctuation, digits and % kept", () => assert.equal(capText("Wi-Fi: 99% Faster!"), "wi fi 99% faster"));
});

describe("anim", () => {
  it("easings start at 0 and end at 1", () => {
    for (const f of [ease.smooth, ease.travel, ease.out, ease.in, ease.out3, ease.inOut3, ease.backOut()]) {
      near(f(0), 0, 1e-6);
      near(f(1), 1, 1e-6);
    }
  });
  it("backOut overshoots past 1 before settling", () => assert.ok(ease.backOut(1.7)(0.7) > 1));
  it("kf interpolates numbers and arrays, clamps at the ends", () => {
    assert.equal(
      kf(
        5,
        [
          [0, 0],
          [10, 10],
        ],
        ease.linear,
      ),
      5,
    );
    assert.deepEqual(
      kf(
        5,
        [
          [0, [0, 0]],
          [10, [10, 20]],
        ],
        ease.linear,
      ),
      [5, 10],
    );
    assert.equal(
      kf(-1, [
        [0, 3],
        [1, 4],
      ]),
      3,
    );
    assert.equal(
      kf(9, [
        [0, 3],
        [1, 4],
      ]),
      4,
    );
  });
  it("shake is deterministic (frames can render in any order)", () => assert.deepEqual(shake(1.234, 2, 7), shake(1.234, 2, 7)));
});

describe("exploded view", () => {
  const parts = [
    { y0: 0, y1: 0 },
    { y0: 1, y1: 5 },
    { y0: 2, y1: 9 },
  ];
  it("assembled before start, exploded after the last stagger", () => {
    assert.deepEqual(explodeY(parts, 0, { start: 10, dur: 20 }), [0, 1, 2]);
    assert.deepEqual(explodeY(parts, 100, { start: 10, dur: 20 }), [0, 5, 9]);
  });
  it("top layer leaves first by default", () => {
    const y = explodeY(parts, 15, { start: 10, dur: 20, stagger: 4 });
    assert.ok(y[2] - 2 > y[1] - 1);
  });
  it("re-assembles after `back`", () => assert.deepEqual(explodeY(parts, 300, { start: 10, dur: 20, back: 100 }), [0, 1, 2]));
});

describe("map route", () => {
  const p = routePath(
    [
      [0, 0],
      [0, -8],
      [8, -8],
    ],
    1.6,
    0.1,
  );
  it("starts and ends on the waypoints", () => {
    near(p[0].x, 0);
    near(p[0].y, 0);
    near(p.at(-1)!.x, 8);
    near(p.at(-1)!.y, -8);
  });
  it("is resampled at an even step (no visible speed jumps)", () => {
    for (let i = 1; i < p.length - 1; i++) near(p[i].distanceTo(p[i - 1]), 0.1, 1e-3);
  });
  it("routeAt clamps to [0, 1]", () => {
    assert.deepEqual(routeAt(p, -1).toArray(), p[0].toArray());
    assert.deepEqual(routeAt(p, 2).toArray(), p.at(-1)!.toArray());
  });
});

describe("foley + sound library", async () => {
  const { pickSound, FOLEY_ROLES } = await import("../src/foley");
  const { SFX_POOLS } = await import("../src/sfxLibrary");
  it("pickSound is stable and never repeats the same sound for neighbouring cues (rule: no clones)", () => {
    const pool = FOLEY_ROLES.pop.pool;
    for (let s = 0; s < 200; s++) {
      assert.equal(pickSound(pool, s), pickSound(pool, s));
      assert.notEqual(pickSound(pool, s), pickSound(pool, s - 1));
      assert.ok(pool.includes(pickSound(pool, s)));
    }
  });
  it("every foley sound exists (library names in the generated index, or a house sound)", () => {
    const lib = new Set<string>(Object.values(SFX_POOLS).flat());
    for (const [role, r] of Object.entries(FOLEY_ROLES))
      for (const n of r.pool) assert.ok(!n.startsWith("lib/") || lib.has(n), `${role}: ${n} missing from assets/sfx/lib`);
  });
});

describe("FlatCharacter talking (mouthFromWords)", async () => {
  const { mouthFromWords } = await import("../src/styles/flatPeople");
  const words = [
    { from: 1, to: 1.5 },
    { from: 2, to: 2.2 },
  ];
  it("mouth is closed between words and open inside them", () => {
    assert.equal(mouthFromWords(words, 0.5), 0);
    assert.equal(mouthFromWords(words, 1.75), 0);
    for (const t of [1.1, 1.3, 2.1]) {
      const m = mouthFromWords(words, t);
      assert.ok(m >= 0.35 && m <= 1, `${t}: ${m}`);
    }
  });
});
