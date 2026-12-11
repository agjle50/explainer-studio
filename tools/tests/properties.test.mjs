// Properties: every bug we fixed in a pure function, stated as a rule that must hold for ALL inputs, checked on
// random cases (tools/tests/prop.mjs, seeded) or, where the domain is small, on every case (a proof for that domain).
// docs/maintain/INVARIANTS.md lists each rule, the bug it came from, and its written proof or counterexample.
import assert from "node:assert/strict";
import { test } from "node:test";
import { expectedSamples, samplesMatch } from "../lib/audio-chunks.mjs";
import { chunkRanges } from "../lib/chunks.mjs";
import { findSentence, norm, sceneTimeline, wnorm } from "../lib/cues.mjs";
import { tierFor, TIERS } from "../lib/models.mjs";
import { unpinnedRemotion } from "../lib/pins.mjs";
import { RES, resScale } from "../lib/res.mjs";
import { etaFrom as progressEta, fmtEta, MAX_FINISHED, STALL_MS, sweepEntries, viewState } from "../render/jobs.mjs";
import { etaFrom as auditEta, regressions } from "../maintain/trend.mjs";
import { exhaust, forAll } from "./prop.mjs";

// --- chunks (bugs: "chunk overlap", "chunk gap") -------------------------------------------------------------------
test("chunk plan: every frame in exactly one chunk, in order, none longer than size (all F0 ≤ 24, F1 ≤ 60, size ≤ 64)", () => {
  for (const [F0, F1, size] of exhaust([0, 24], [0, 60], [1, 64])) {
    if (F1 < F0) continue;
    const ch = chunkRanges(F0, F1, size);
    assert.equal(ch[0].s, F0);
    assert.equal(ch.at(-1).e, F1);
    for (const [i, c] of ch.entries()) {
      assert.ok(c.s <= c.e && c.e - c.s + 1 <= size);
      if (i) assert.equal(c.s, ch[i - 1].e + 1); // no gap, no overlap
    }
    assert.equal(ch.length, Math.ceil((F1 - F0 + 1) / size));
  }
});

test("chunk plan: the same holds for long videos (random)", () => {
  forAll(
    (g) => {
      const F0 = g.int(0, 5000);
      return { F0, F1: F0 + g.int(0, 200000), size: g.int(1, 5000) };
    },
    ({ F0, F1, size }) => {
      const ch = chunkRanges(F0, F1, size);
      assert.equal(
        ch.reduce((n, c) => n + c.e - c.s + 1, 0),
        F1 - F0 + 1,
      );
      assert.ok(ch.every((c, i) => !i || c.s === ch[i - 1].e + 1));
    },
  );
});

// --- chunk audio (bug: "audio length tolerance too loose") ----------------------------------------------------------
test("chunk audio: joined chunks are within half a sample per chunk of the whole, and exact when a chunk is whole samples", () => {
  forAll(
    (g) => ({
      F1: g.int(0, 60000),
      size: g.pick([1440, 720, 1000, g.int(1, 3000)]),
      fps: g.pick([24, 25, 30, 50, 60, 23.976, 29.97]),
      sr: g.pick([44100, 48000]),
    }),
    ({ F1, size, fps, sr }) => {
      const ch = chunkRanges(0, F1, size);
      const sum = ch.reduce((n, c) => n + expectedSamples(c.e - c.s + 1, fps, sr), 0);
      const whole = (F1 + 1) * (sr / fps);
      assert.ok(Math.abs(sum - whole) <= ch.length / 2 + 1e-6, `drift ${sum - whole} over ${ch.length} chunks`);
      if (Number.isInteger((size * sr) / fps) && Number.isInteger(((F1 + 1) % size) * (sr / fps))) assert.equal(sum, Math.round(whole));
    },
  );
  // the check itself: one sample of slack, never more
  forAll(
    (g) => ({ want: g.int(0, 1e7), d: g.int(-5, 5) }),
    ({ want, d }) => assert.equal(samplesMatch(want + d, want), Math.abs(d) <= 1),
  );
});

// --- resolution (bug: "4k is not 2x"; found here: 480p made an odd width the ad renderer couldn't encode) -------
test("--res: every name and spelling gives the same scale, and every size is a whole even frame after the even crop", () => {
  for (const [k, sc] of Object.entries(RES))
    for (const spell of [k, `${k}p`, String(k).toUpperCase(), `${String(k).toUpperCase()}P`]) assert.equal(resScale(spell), sc);
  assert.equal(RES["4k"], 2 * RES[1080]);
  assert.equal(RES["2160"], RES["4k"]);
  assert.equal(RES["2k"], RES["1440"]);
  for (const sc of Object.values(RES))
    for (const [w, h] of [
      [1920, 1080],
      [1080, 1920],
    ]) {
      // the canvas (truncates), then the renderer's crop=trunc(iw/2)*2 (motion-ad) or Remotion's own even rounding
      const cw = Math.trunc(w * sc);
      const ch = Math.trunc(h * sc);
      const [ew, eh] = [cw - (cw % 2), ch - (ch % 2)];
      assert.ok(ew % 2 === 0 && eh % 2 === 0 && ew >= 2 && eh >= 2);
      assert.ok(w * sc - ew < 2 && h * sc - eh < 2, "never more than one column/row lost to rounding plus one to the crop");
    }
});

// --- the narration timeline (bug: "cue frames ignore the lead-in"; manim's lead/outro bugs mirror it) ---------------
const manifest = (g) => {
  const n = g.int(1, 6);
  let t = g.float(0, 3);
  const scenes = {};
  const sentences = [];
  for (let k = 0; k < n; k++) {
    const start = t;
    const len = g.float(0.5, 30);
    for (let s = start + g.float(0, 1); s < start + len - 0.2; s += g.float(0.3, 8)) {
      const end = Math.min(start + len, s + g.float(0.2, 6));
      sentences.push({ scene: `s${k}`, text: g.word(g.int(1, 30)), start: s, end });
    }
    scenes[`s${k}`] = { start, end: start + len };
    t = start + len;
  }
  return { m: { scenes, sentences, duration: t }, opts: { fps: g.pick([24, 25, 30, 60]), lead: g.float(0, 4), outro: g.float(0, 6) } };
};

test("timeline: scenes tile the video (no gap, no overlap), start at 0 and end at durationInFrames", () => {
  forAll(manifest, ({ m, opts }) => {
    const tl = sceneTimeline(m, opts);
    const sc = Object.values(tl.scenes);
    assert.equal(sc[0].from, 0);
    for (const [i, s] of sc.entries()) {
      assert.ok(s.dur >= 0, `scene ${s.id} has ${s.dur} frames`);
      if (i) assert.equal(s.from, sc[i - 1].from + sc[i - 1].dur);
    }
    assert.equal(sc.at(-1).from + sc.at(-1).dur, tl.durationInFrames);
  });
});

test("timeline: a sentence's absolute frame is round((start + lead) × fps), whichever scene it is in", () => {
  forAll(manifest, ({ m, opts }) => {
    const tl = sceneTimeline(m, opts);
    for (const s of m.sentences) {
      const sc = tl.scenes[s.scene];
      const mine = sc.sentences.find((x) => x.start === s.start);
      assert.equal(sc.from + mine.from, Math.round((s.start + opts.lead) * opts.fps));
    }
  });
});

test("text matching: norm and wnorm are idempotent; an exact sentence always wins over one it starts", () => {
  forAll(
    (g) => g.word(g.int(0, 40)),
    (w) => {
      assert.equal(norm(norm(w)), norm(w));
      assert.equal(wnorm(wnorm(w)), wnorm(w));
      assert.match(wnorm(w), /^[a-z0-9]*$/);
    },
  );
  forAll(
    (g) => {
      const base = `${g.word(g.int(2, 6))}a`;
      return { base, longer: `${base} ${g.word(g.int(2, 6))}b` };
    },
    ({ base, longer }) => {
      const scene = { sentences: [longer, base].map((t) => ({ text: t, n: norm(t) })) };
      if (norm(base) && norm(base) !== norm(longer)) assert.equal(findSentence(scene, base).text, base);
    },
  );
});

// --- jobs (bugs: "stalled jobs never detected", "rows swap", "jobs folder grows without a cap") --------------------
const NOW = Date.parse("2026-12-04T12:00:00Z");
const entries = (g) =>
  g.array(g.int(0, 40), (g, i) => {
    const state = g.pick(["running", "running", "done", "failed"]);
    const age = g.int(0, 12 * 3600e3);
    return {
      id: `j${i}`,
      name: `job ${i}`,
      state,
      pid: g.int(1, 9),
      percent: g.bool(0.8) ? g.float(0, 100) : null,
      started: new Date(NOW - age - g.int(0, 3600e3)).toISOString(),
      updated: new Date(NOW - age).toISOString(),
    };
  });
const aliveIf = (set) => (pid) => set.has(pid);

test("jobs sweep: nothing lost or doubled, running jobs never removed, at most MAX_FINISHED kept, rows in a stable order", () => {
  forAll(
    (g) => ({ es: entries(g), alive: new Set(g.array(g.int(0, 9), () => g.int(1, 9))) }),
    ({ es, alive }) => {
      const { keep, remove, changed } = sweepEntries(es, NOW, aliveIf(alive));
      const ids = (xs) => xs.map((e) => e.id).sort();
      assert.deepEqual(ids([...keep, ...remove]), ids(es)); // a partition
      // a live running job is never removed. (Counterexample to the stronger "no running job ever disappears": when
      // more than MAX_FINISHED processes die at once, all turn failed and the cap keeps the newest MAX_FINISHED.)
      for (const e of es)
        if (e.state === "running" && alive.has(e.pid))
          assert.ok(
            keep.some((k) => k.id === e.id),
            "a live job was removed",
          );
      for (const e of remove) if (e.state === "running") assert.fail("removed while still marked running");
      const diedNow = es.filter((e) => e.state === "running" && !alive.has(e.pid)).length;
      if (diedNow <= MAX_FINISHED) for (const e of changed) assert.ok(keep.includes(e), "a job that just failed was dropped before anyone saw it");
      for (const e of changed) assert.ok(e.state === "failed" && !alive.has(e.pid));
      const fin = keep.filter((e) => e.state !== "running");
      assert.ok(fin.length <= MAX_FINISHED);
      const run = keep.filter((e) => e.state === "running");
      assert.deepEqual(keep.slice(0, run.length), run, "running first");
      for (let i = 1; i < run.length; i++) assert.ok(Date.parse(run[i - 1].started) <= Date.parse(run[i].started));
      for (let i = 1; i < fin.length; i++) assert.ok(Date.parse(fin[i - 1].updated) >= Date.parse(fin[i].updated));
      // idempotent: sweeping what was kept changes nothing
      const again = sweepEntries(keep, NOW, aliveIf(alive));
      assert.deepEqual(ids(again.keep), ids(keep));
      assert.equal(again.remove.length, 0);
      // a progress update never moves a running row
      if (run.length > 1) {
        const bumped = keep.map((e) => (e.id === run[0].id ? { ...e, updated: new Date(NOW).toISOString() } : e));
        assert.deepEqual(
          sweepEntries(bumped, NOW, aliveIf(alive)).keep.map((e) => e.id),
          keep.map((e) => e.id),
        );
      }
    },
  );
});

test("jobs: stalled exactly when running with progress and no update for STALL_MS; ETAs never negative and shrink as work gets done", () => {
  forAll(
    (g) => ({ quiet: g.int(0, 2 * STALL_MS), pct: g.bool(0.8) ? 50 : null, state: g.pick(["running", "done", "failed"]) }),
    ({ quiet, pct, state }) => {
      const v = viewState({ state, percent: pct, updated: new Date(NOW - quiet).toISOString() }, NOW);
      assert.equal(v, state === "running" && pct != null && quiet > STALL_MS ? "stalled" : state);
    },
  );
  forAll(
    (g) => ({ ms: g.int(0, 1e8), f1: g.float(0, 1.2), f2: g.float(0, 1.2) }),
    ({ ms, f1, f2 }) => {
      const [a, b] = [progressEta(ms, f1), progressEta(ms, f2)];
      for (const [f, e] of [
        [f1, a],
        [f2, b],
      ])
        assert.ok(f >= 0.01 && f < 1 ? e >= 0 : e === null);
      if (a != null && b != null && f1 <= f2) assert.ok(a >= b);
    },
  );
  forAll(
    (g) => g.pick([g.float(0, 100), g.float(0, 1e5), g.int(0, 7200), -1, NaN, null, Infinity]),
    (s) => {
      const t = fmtEta(s);
      assert.equal(typeof t, "string");
      assert.equal(t === "", !(s != null && Number.isFinite(s) && s >= 0));
    },
  );
});

// --- audits (bugs: "audit trend ignores the absolute limit", "audit eta counts finished steps") --------------------
test("audit trend: only growth past both limits is a regression; the ETA is what's left and only shrinks", () => {
  forAll(
    (g) => {
      const keys = g.array(g.int(0, 8), (g, i) => `k${i}`);
      const before = Object.fromEntries(keys.map((k) => [k, g.pick([g.float(0, 300), 0, -1, "x"])]));
      const after = Object.fromEntries(keys.map((k) => [k, g.pick([g.float(0, 600), undefined])]));
      return { before, after, pct: g.int(0, 100), min: g.float(0, 20) };
    },
    ({ before, after, pct, min }) => {
      const r = regressions(before, after, { pct, min });
      for (const x of r) assert.ok(x.after - x.before > min && ((x.after - x.before) / x.before) * 100 > pct);
      for (const [k, b] of Object.entries(before))
        if (typeof b === "number" && typeof after[k] === "number" && after[k] <= b) assert.ok(!r.some((x) => x.key === k));
    },
  );
  forAll(
    (g) => {
      const keys = g.array(g.int(1, 10), (g, i) => `s${i}`);
      return { prev: Object.fromEntries(keys.map((k) => [k, g.float(0, 300)])), order: keys };
    },
    ({ prev, order }) => {
      const done = new Set();
      let last = auditEta(prev, done);
      assert.equal(last, Math.round(Object.values(prev).reduce((a, b) => a + b, 0)));
      for (const k of order) {
        done.add(k);
        const e = auditEta(prev, done);
        assert.ok(e === null || e <= last + 1, "the ETA grew when a step finished"); // +1: each is rounded
        last = e ?? 0;
      }
      assert.equal(auditEta(prev, done), null);
    },
  );
});

// --- setup (bugs: "es new leaves the template's latest Remotion", model routing) ----------------------------------
test("pins: only Remotion packages off the kit's version are listed, and pinning them leaves none", () => {
  forAll(
    (g) => {
      const names = [
        "remotion",
        "@remotion/cli",
        "@remotion/eslint-config-flat",
        "@remotion/three",
        "react",
        "three",
        "@types/react",
        "remotion-extra",
        "@remotionx/y",
      ];
      return { deps: Object.fromEntries(names.filter(() => g.bool()).map((n) => [n, g.pick(["4.0.547", "4.0.548", "^4.0.547", "latest"])])), rv: "4.0.547" };
    },
    ({ deps, rv }) => {
      const u = unpinnedRemotion(deps, rv);
      for (const n of u) assert.ok((n === "remotion" || n.startsWith("@remotion/")) && deps[n] !== rv);
      for (const n of Object.keys(deps)) if (!u.includes(n) && (n === "remotion" || n.startsWith("@remotion/"))) assert.equal(deps[n], rv);
      const pinned = { ...deps, ...Object.fromEntries(u.map((n) => [n, rv])) };
      assert.deepEqual(unpinnedRemotion(pinned, rv), []);
    },
  );
});

test("model routing: every step gets a real tier, judgement always gets the top one, unknown steps never go below it", () => {
  const words = [
    "script",
    "scene design",
    "review the stills",
    "plan",
    "render",
    "run es check",
    "fix a cue",
    "lint",
    "voice",
    "fact check",
    "qa",
    "taste",
    "asdf",
    "",
    "publish kit",
  ];
  forAll(
    (g) => g.array(g.int(0, 4), () => g.pick(words)).join(" "),
    (step) => {
      const t = tierFor(step);
      assert.ok(["top", "mid", "small"].includes(t.tier));
      assert.equal(t.model, TIERS[t.tier]);
      const judgement = tierFor(`${step} script`);
      assert.equal(judgement.tier, "top", "adding a judgement word must route to the top tier");
    },
  );
  assert.equal(tierFor("zzz qqq").tier, "top");
});
