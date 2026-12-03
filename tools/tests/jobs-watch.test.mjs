import { test } from "node:test";
import assert from "node:assert/strict";
import { blockBar, frame } from "../render/jobs-watch.mjs";

test("block bar fills and never overflows", () => {
  assert.equal(blockBar(0, 10), "░".repeat(10));
  assert.equal(blockBar(50, 10), "█".repeat(5) + "░".repeat(5));
  assert.equal(blockBar(150, 10), "█".repeat(10));
  assert.equal(blockBar(null, 12, 0), "███" + "░".repeat(9)); // working: a sliding block
  assert.equal(blockBar(null, 12, 2).length, 12);
});

test("frame: name, bar + percent, step · detail · time left", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  const job = {
    name: "V01",
    project: "Net",
    step: "render",
    state: "running",
    percent: 42,
    etaSec: 90,
    detail: "chunk 2/5",
    updated: new Date(now).toISOString(),
  };
  const f = frame([job], { color: false, now, cols: 40 });
  assert.match(f, /V01 {2}· Net/);
  assert.match(f, /█+░+ 42%/);
  assert.match(f, /render · chunk 2\/5 · ~2 min left/);
  assert.match(frame([], { color: false, now }), /No Explainer Studio jobs running/);
});

test("only the spinner and bar are coloured", () => {
  const now = Date.now();
  const job = { name: "V01", step: "render", state: "running", percent: 10, updated: new Date(now).toISOString() };
  const f = frame([job], { color: true, now, cols: 40 });
  assert.match(f.split("\n")[1], /^\x1b\[36m█/); // bar line starts cyan
  assert.doesNotMatch(f.split("\n")[2], /\x1b\[3\dm/); // step line: default colour
});

test("no line is wider than the terminal, at any width", () => {
  const now = Date.now();
  const j = {
    name: "a very long job name for testing",
    project: "Networking Animated",
    step: "render",
    detail: "frame 2397 of 5400",
    state: "running",
    percent: 44,
    etaSec: 120,
    updated: new Date(now).toISOString(),
  };
  for (const cols of [12, 20, 30, 50, 80, 200]) {
    const f = frame([j, { ...j, percent: null }, { ...j, state: "done" }], { color: false, cols, now });
    for (const l of f.split("\n")) assert.ok([...l].length < Math.max(13, cols), `${cols} cols: "${l}"`);
  }
});

test("the working block slides back and forth and stays inside the bar", () => {
  const at = (t) => blockBar(null, 12, t).indexOf("█");
  const spots = Array.from({ length: 20 }, (_, t) => at(t));
  assert.ok(new Set(spots).size > 3, `the block moves (positions: ${spots})`);
  assert.equal(at(0), 0, "starts at the left");
  assert.equal(Math.max(...spots), 12 - 3, "reaches the right edge, never past it");
  assert.ok(
    spots.slice(9, 12).every((p, i, a) => i === 0 || p < a[i - 1]),
    "comes back from the right edge",
  );
  for (let t = 0; t < 40; t++) assert.equal(blockBar(null, 12, t).length, 12);
});
