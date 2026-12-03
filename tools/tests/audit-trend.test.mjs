// es audit's new checks: updates parsing, and the performance / usage comparison with the last audit.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { etaFrom, regressions } from "../maintain/trend.mjs";
import { modelPins, parseNpmOutdated, parsePipOutdated, pipOutdated } from "../maintain/updates.mjs";

describe("regressions", () => {
  it("flags only what grew past both the percent and the absolute limit", () => {
    const r = regressions({ check: 40, git: 0.2, smoke: 100 }, { check: 60, git: 0.9, smoke: 120 }, { pct: 30, min: 10 });
    assert.deepEqual(r, [{ key: "check", before: 40, after: 60, pct: 50 }]); // git: +350 % but 0.7 s; smoke: +20 %
  });
  it("ignores new, missing and zero entries", () => {
    assert.deepEqual(regressions({ a: 0, b: 5 }, { a: 9, c: 99 }, { pct: 1, min: 0 }), []);
  });
});

describe("eta", () => {
  it("sums the last run's times of every step not finished yet", () => {
    const prev = { doctor: 1, check: 100, "tests real": 600, smoke: 60 };
    assert.equal(etaFrom(prev, new Set(["doctor"])), 760);
    assert.equal(etaFrom(prev, new Set(["doctor", "check", "tests real", "smoke"])), null);
    assert.equal(etaFrom(undefined, new Set()), null); // no previous run: the caller estimates
  });
});

describe("updates", () => {
  it("reads npm outdated and spots major bumps", () => {
    const o = parseNpmOutdated(JSON.stringify({ remotion: { current: "4.0.1", latest: "5.0.0" }, zod: { current: "3.22.1", latest: "3.23.0" } }));
    assert.equal(o.count, 2);
    assert.deepEqual(o.major, ["remotion"]);
    assert.deepEqual(parseNpmOutdated(""), { count: 0, major: [] });
    assert.equal(parseNpmOutdated("not json").error, true);
  });
  it("reads pip outdated", () => {
    const o = parsePipOutdated(JSON.stringify([{ name: "numpy", version: "2.1.0", latest_version: "2.2.0" }]));
    assert.deepEqual(o, { count: 1, names: ["numpy 2.1.0→2.2.0"] });
  });
  it("a venv it can't ask is an error, never a silent 'up to date'", () => {
    assert.equal(pipOutdated("C:/no/such/venv/python.exe").error, true);
  });
  it("finds every pinned model in worker.py", () => {
    const src =
      'X = 1\nCHATTERBOX = {\n    "repo": "ResembleAI/chatterbox",\n    "revision": "' +
      "a".repeat(40) +
      '",\n}\nQWEN3TTS = {\n    "repo": "Qwen/Q",\n    "revision": "' +
      "b".repeat(40) +
      '",  # note\n}\n';
    assert.deepEqual(
      modelPins(src).map((p) => p.repo),
      ["ResembleAI/chatterbox", "Qwen/Q"],
    );
  });
});
