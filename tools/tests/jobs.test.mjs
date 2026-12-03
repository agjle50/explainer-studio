// Unit tests for the job-progress store (tools/jobs.mjs). Run: node tools/test.mjs.
// These protect what a person reads on the progress list: the ETA, the one-line summary, stalled and crashed jobs,
// and that children join their parent's entry instead of adding bars of their own.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

process.env.EXPLAINER_JOBS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "es-jobs-"));
after(() => fs.rmSync(process.env.EXPLAINER_JOBS_DIR, { recursive: true, force: true }));
delete process.env.EXPLAINER_JOB;
const { STALL_MS, KEEP_MS, etaFrom, fmtEta, line, list, startJob, sweepEntries, viewState } = await import("../render/jobs.mjs");

const T = Date.parse("2026-12-02T12:00:00Z");
const entry = (o = {}) => ({
  id: "j",
  name: "V01 preview",
  step: "render",
  percent: 42,
  detail: "chunk 9/20",
  etaSec: 18 * 60,
  started: new Date(T - 60000).toISOString(),
  updated: new Date(T).toISOString(),
  state: "running",
  pid: 1,
  ...o,
});

describe("eta", () => {
  it("is elapsed × (1 − p) / p, none before 1 % or after 100 %", () => {
    assert.equal(etaFrom(60000, 0.5), 60);
    assert.equal(etaFrom(60000, 0.005), null);
    assert.equal(etaFrom(60000, 1), null);
  });
  it("reads as seconds, minutes or hours", () => {
    assert.equal(fmtEta(40), "~40 s left");
    assert.equal(fmtEta(18 * 60), "~18 min left");
    assert.equal(fmtEta(3 * 3600), "~3.0 h left");
    assert.equal(fmtEta(null), "");
    assert.equal(fmtEta(-5), "");
  });
});

describe("line + viewState", () => {
  it("shows name, step, percent, detail and ETA for a running job", () => {
    assert.equal(line(entry(), T), "V01 preview · render 42 % · chunk 9/20 · ~18 min left");
  });
  it("shows stalled after STALL_MS without an update (a sleeping laptop)", () => {
    const e = entry();
    assert.equal(viewState(e, T + STALL_MS + 1), "stalled");
    assert.match(line(e, T + STALL_MS + 1), /stalled \(last update /);
  });
  it("shows done / failed with the time, not an ETA", () => {
    assert.match(line(entry({ state: "done", percent: 100 }), T), /· done \d\d:\d\d$/);
    assert.match(line(entry({ state: "failed" }), T), /· failed \d\d:\d\d$/);
  });
});

describe("sweepEntries", () => {
  it("marks a running job whose process is gone as failed", () => {
    const { keep, changed } = sweepEntries([entry()], T, () => false);
    assert.equal(keep[0].state, "failed");
    assert.match(keep[0].detail, /process ended/);
    assert.equal(changed.length, 1);
  });
  it("removes finished jobs after KEEP_MS but never a running one", () => {
    const old = new Date(T - KEEP_MS - 1).toISOString();
    const { keep, remove } = sweepEntries([entry({ id: "a", state: "done", updated: old }), entry({ id: "b", updated: old })], T, () => true);
    assert.deepEqual(
      remove.map((e) => e.id),
      ["a"],
    );
    assert.deepEqual(
      keep.map((e) => e.id),
      ["b"],
    );
  });
  it("lists running jobs first, newest first", () => {
    const { keep } = sweepEntries(
      [entry({ id: "d", state: "done" }), entry({ id: "r1", updated: new Date(T - 5000).toISOString() }), entry({ id: "r2" })],
      T,
      () => true,
    );
    assert.deepEqual(
      keep.map((e) => e.id),
      ["r2", "r1", "d"],
    );
  });
});

describe("startJob", () => {
  it("writes one entry; a child joins it through EXPLAINER_JOB instead of adding its own", () => {
    const parent = startJob({ name: "V01 preview", project: "P" });
    parent.update({ step: "render", percent: 10 });
    const child = startJob({ name: "V01 render" });
    assert.equal(child.id, parent.id);
    assert.equal(child.owner, false);
    child.update({ step: "audio", percent: 50 });
    child.done(); // a child never ends its parent's job
    let jobs = list({ sweep: false });
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].state, "running");
    assert.equal(jobs[0].step, "audio");
    parent.done();
    jobs = list({ sweep: false });
    assert.equal(jobs[0].state, "done");
    assert.equal(jobs[0].percent, 100);
    delete process.env.EXPLAINER_JOB;
  });
  it("sanitises ids so a name can't escape the jobs folder", () => {
    delete process.env.EXPLAINER_JOB;
    const j = startJob({ name: "../../evil name" });
    const dir = process.env.EXPLAINER_JOBS_DIR;
    const files = fs.readdirSync(dir);
    // no separators survive, so every entry is a plain file name inside the jobs folder
    assert.ok(files.every((f) => !f.includes("/") && !f.includes("\\") && path.dirname(path.resolve(dir, f)) === path.resolve(dir)));
    assert.ok(files.some((f) => f.startsWith(j.id.replace(/[^\w.-]+/g, "_"))));
    j.done();
    delete process.env.EXPLAINER_JOB;
  });
});
