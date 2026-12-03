// tools/lib/frames.mjs: the smoke step's "nothing was drawn" check must flag pure black and nothing else.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { allBlack, maxLuma } from "../lib/frames.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "frames-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const png = (name, color) => {
  const f = path.join(tmp, `${name}.png`);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=${color}:s=64x36`, "-frames:v", "1", f]);
  return f;
};

describe("black-frame check", () => {
  it("reads black as 0, not video-range 16", () => {
    assert.equal(maxLuma(png("black", "black")), 0);
  });
  it("flags all-black frames, not the theme's dark navy or a real frame", () => {
    const black = png("black", "black");
    assert.equal(allBlack([black, black]), true);
    assert.equal(allBlack([png("navy", "0x0b1020")]), false); // the darkest house background is not "nothing drawn"
    assert.equal(allBlack([black, png("white", "white")]), false); // one drawn frame is enough
    assert.equal(allBlack([]), false);
  });
});
