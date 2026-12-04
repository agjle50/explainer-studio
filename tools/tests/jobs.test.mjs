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
const { STALL_MS, KEEP_MS, MAX_FINISHED, etaFrom, fmtEta, jobNote, line, list, readJob, startJob, sweepEntries, viewState } =
  await import("../render/jobs.mjs");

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
    assert.match(line(entry({ state: "done", percent: 100 }), T), /· done \d{1,2}:\d\d [AP]M$/);
    assert.match(line(entry({ state: "failed" }), T), /· failed \d{1,2}:\d\d [AP]M$/);
  });
});

describe("sweepEntries", () => {
  it("keeps at most MAX_FINISHED finished entries (the newest), and every running one", () => {
    const rows = Array.from({ length: MAX_FINISHED + 5 }, (_, i) => entry({ id: `f${i}`, state: "done", updated: new Date(T - i * 1000).toISOString() }));
    const { keep, remove } = sweepEntries([...rows, entry({ id: "run" })], T, () => true);
    assert.equal(keep.filter((e) => e.state === "done").length, MAX_FINISHED);
    assert.ok(keep.some((e) => e.id === "run"));
    assert.deepEqual(remove.map((e) => e.id).sort(), ["f20", "f21", "f22", "f23", "f24"].sort());
  });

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
  it("lists running jobs first, in start order, and a progress update never moves a row", () => {
    const at = (ms) => new Date(T - ms).toISOString();
    const r1 = entry({ id: "r1", started: at(90000), updated: at(5000) });
    const r2 = entry({ id: "r2", started: at(60000), updated: at(1000) });
    const r3 = entry({ id: "r3", started: at(30000), updated: at(3000) });
    const done = [entry({ id: "d-old", state: "done", updated: at(9000) }), entry({ id: "d-new", state: "done", updated: at(2000) })];
    const order = (rows) => sweepEntries(rows, T, () => true).keep.map((e) => e.id);
    const first = order([done[0], r3, r1, done[1], r2]);
    assert.deepEqual(first, ["r1", "r2", "r3", "d-new", "d-old"]);
    // each running job reports progress in turn: the order stays put every time
    for (const id of ["r3", "r1", "r2", "r3"]) {
      const rows = [r1, r2, r3].map((e) => (e.id === id ? { ...e, updated: new Date(T).toISOString() } : e));
      assert.deepEqual(order([...done, ...rows]), first);
    }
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
  it("a child that joins first records its owner's process, so the job survives the child ending", () => {
    process.env.EXPLAINER_JOB = "es-ad-lint-test";
    process.env.EXPLAINER_JOB_PID = "424242";
    const child = startJob({ name: "ad video x.html" });
    child.update({ step: "render", percent: 75 });
    child.done();
    const e = readJob("es-ad-lint-test");
    assert.equal(e.pid, 424242);
    assert.equal(e.state, "running");
    // the owner's process is alive (here: this test's), the child's is gone: the sweep keeps the job running
    const { keep, changed } = sweepEntries([e], Date.now(), (pid) => pid === 424242);
    assert.equal(changed.length, 0);
    assert.equal(keep[0].state, "running");
    delete process.env.EXPLAINER_JOB;
    delete process.env.EXPLAINER_JOB_PID;
  });
  it("a tool inside a long step notes progress: the job stays live and keeps the owner's step and percent", () => {
    delete process.env.EXPLAINER_JOB;
    const owner = startJob({ name: "audit", steps: 13 });
    owner.update({ step: "tests real", percent: 30 });
    // the owner then blocks in one long step; age its last update past the stall limit
    const f = path.join(process.env.EXPLAINER_JOBS_DIR, `${owner.id}.json`);
    const old = { ...readJob(owner.id), updated: new Date(Date.now() - STALL_MS - 60000).toISOString() };
    fs.writeFileSync(f, JSON.stringify(old));
    assert.equal(viewState(readJob(owner.id)), "stalled");
    process.env.EXPLAINER_JOB = owner.id;
    jobNote()("deliberate bug 12 of 47");
    const e = readJob(owner.id);
    assert.equal(viewState(e), "running");
    assert.equal(e.detail, "deliberate bug 12 of 47");
    assert.equal(e.step, "tests real");
    assert.equal(e.percent, 30);
    delete process.env.EXPLAINER_JOB;
    jobNote()("outside a job: nothing"); // no job: does nothing, writes nothing
    assert.equal(readJob(owner.id).detail, "deliberate bug 12 of 47");
    owner.done();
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
