// tools/lib/models.mjs: es next names the model tier the next step needs; judgement work never goes to a small model.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tierFor } from "../lib/models.mjs";

describe("model tier per step", () => {
  it("judgement work stays on the top tier, even mixed with a render", () => {
    for (const s of [
      "write the V02 script",
      "the project brief, then the series plan",
      "the user's notes on the preview → fixes → final render",
      "design scene 4",
    ])
      assert.equal(tierFor(s).tier, "top", s);
  });
  it("exact, checkable work goes to the mid tier and the right helper", () => {
    assert.deepEqual(tierFor("fact-check V03"), { tier: "mid", model: "Sonnet 5.5", helper: "es-researcher" });
    assert.equal(tierFor("clear the lint warnings in V02").helper, "es-fixer");
  });
  it("running a command goes to the small tier through es-runner", () => {
    for (const s of ["final render of V01", "voicing V02 overnight", "es audit"]) {
      assert.equal(tierFor(s).tier, "small", s);
      assert.equal(tierFor(s).helper, "es-runner");
    }
  });
  it("an unknown step is never under-powered", () => {
    assert.equal(tierFor("something new").tier, "top");
    assert.equal(tierFor(undefined).tier, "top");
  });
});
