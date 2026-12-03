import { test } from "node:test";
import assert from "node:assert/strict";
import { resScale } from "../lib/res.mjs";

test("--res names map to a scale of the 1080p build", () => {
  assert.equal(resScale(undefined), undefined); // no --res: the renderer's default (1080p)
  assert.equal(resScale("1080"), 1);
  assert.equal(resScale("1080p"), 1);
  assert.equal(resScale("4K"), 2);
  assert.equal(resScale(720), 2 / 3);
  assert.throws(() => resScale("999"), /unknown --res/);
});
