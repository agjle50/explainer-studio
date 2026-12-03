// The test guard never leaves a deliberate bug behind (tools/maintain/guard-journal.mjs).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { forget, recover, remember } from "../maintain/guard-journal.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "guard-"));

describe("guard journal", () => {
  it("restores a file a killed run left mutated, then drops the journal", () => {
    const d = tmp();
    const f = path.join(d, "code.py");
    const j = path.join(d, "journal.json");
    fs.writeFileSync(f, "good\n");
    remember(f, "good\n", j);
    fs.writeFileSync(f, "BUG\n"); // the run is killed here
    fs.writeFileSync(j, JSON.stringify({ ...JSON.parse(fs.readFileSync(j, "utf8")), pid: 999999 }));
    assert.equal(
      recover(j, () => false),
      f,
    );
    assert.equal(fs.readFileSync(f, "utf8"), "good\n");
    assert.equal(fs.existsSync(j), false);
  });
  it("leaves a journal alone while its guard is still running", () => {
    const d = tmp();
    const f = path.join(d, "code.py");
    const j = path.join(d, "journal.json");
    remember(f, "good\n", j);
    fs.writeFileSync(f, "BUG\n");
    fs.writeFileSync(j, JSON.stringify({ ...JSON.parse(fs.readFileSync(j, "utf8")), pid: 999999 }));
    assert.equal(
      recover(j, () => true),
      null,
    );
    assert.equal(fs.readFileSync(f, "utf8"), "BUG\n");
    forget(j);
    assert.equal(recover(j), null); // nothing to do
  });
});
