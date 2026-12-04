// tools/lib/pins.mjs: es new pins every Remotion package to the kit's exact version.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unpinnedRemotion } from "../lib/pins.mjs";

describe("Remotion pins", () => {
  it("finds Remotion packages not at the kit's exact version, and nothing else", () => {
    const deps = { remotion: "4.0.548", "@remotion/cli": "^4.0.547", "@remotion/three": "4.0.547", react: "19.0.0", "remotion-extra": "1.0.0" };
    assert.deepEqual(unpinnedRemotion(deps, "4.0.547").sort(), ["@remotion/cli", "remotion"]);
  });
  it("is empty when all match or there are no dependencies", () => {
    assert.deepEqual(unpinnedRemotion({ remotion: "4.0.547" }, "4.0.547"), []);
    assert.deepEqual(unpinnedRemotion(undefined, "4.0.547"), []);
  });
});
