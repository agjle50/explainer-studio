#!/usr/bin/env node
// Live progress of long jobs (render, preview, voicing, queue) for any display, e.g. the Claude app's job panel.
// Each job writes one small JSON file to ~/.explainer-studio/jobs/<id>.json (EXPLAINER_JOBS_DIR overrides), written
// atomically (temp file + rename), at most four times a second (WRITE_MS). A tool started inside another job (render under
// preview, anything under queue) gets that job's id through the EXPLAINER_JOB env var and updates the same entry
// instead of adding its own, so one bar follows the whole job.
//
//   node tools/render/jobs.mjs [list]          running + recently finished jobs, one line each
//   node tools/render/jobs.mjs list --json     the same as JSON ({ jobs: [...] }, each with a display `line`)
//   node tools/render/jobs.mjs clear           remove finished and failed entries
//
// Entry: { id, name, project, step, stepIndex, steps, percent, detail, etaSec, started, updated, state, pid }
// state: running | done | failed. Listing also sweeps: a running entry whose process is gone becomes failed,
// one with no update for STALL_MS shows as stalled (a sleeping laptop resumes it), finished ones go after KEEP_MS.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const STALL_MS = 2 * 60 * 1000;
// finished entries: kept as long as the pane shows them (6 h) and never more than MAX_FINISHED, because the pane reads
// every file 4 times a second while a job runs (73 files had piled up: every es command is a job)
export const KEEP_MS = 6 * 60 * 60 * 1000;
export const MAX_FINISHED = 20;
export const LIST_FINISHED = 5; // es jobs list (agents read it): running + the 5 latest finished; --all for the rest
export const WRITE_MS = 250; // progress writes: ~300 bytes, 4 a second, too small to slow a render
export const jobsDir = () => process.env.EXPLAINER_JOBS_DIR || path.join(os.homedir(), ".explainer-studio", "jobs");
const safeId = (id) =>
  String(id)
    .replace(/[^\w.-]+/g, "_")
    .slice(0, 80);
const fileOf = (id) => path.join(jobsDir(), `${safeId(id)}.json`);

const readEntry = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null; // half-written or removed between list and read
  }
};
const writeEntry = (e) => {
  fs.mkdirSync(jobsDir(), { recursive: true });
  const f = fileOf(e.id);
  const tmp = `${f}.${process.pid}.part`;
  fs.writeFileSync(tmp, JSON.stringify(e));
  fs.renameSync(tmp, f);
};
const alive = (pid) => {
  if (!pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
};

/** "~18 min left" / "~40 s left" / "" */
export const fmtEta = (sec) =>
  sec == null || !Number.isFinite(sec) || sec < 0
    ? ""
    : sec < 60
      ? `~${Math.max(1, Math.round(sec))} s left`
      : sec < 5940
        ? `~${Math.round(sec / 60)} min left`
        : `~${(sec / 3600).toFixed(1)} h left`;

/** ETA from progress so far: elapsed × (1 − p) / p, none until 1 % done. */
export const etaFrom = (elapsedMs, fraction) => (fraction >= 0.01 && fraction < 1 ? ((elapsedMs / 1000) * (1 - fraction)) / fraction : null);

/** The entry as a display state: stalled when running with no update for STALL_MS. */
export const viewState = (e, now = Date.now()) => (e.state === "running" && e.percent != null && now - Date.parse(e.updated) > STALL_MS ? "stalled" : e.state);

const hhmm = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

/** One display line, e.g. "V01 preview · render 42 % · chunk 9/20 · ~18 min left". */
export function line(e, now = Date.now()) {
  const st = viewState(e, now);
  const bits = [e.name];
  if (e.step) bits.push(`${e.step}${e.percent != null && st === "running" ? ` ${Math.round(e.percent)} %` : ""}`);
  else if (e.percent != null && st === "running") bits.push(`${Math.round(e.percent)} %`);
  if (e.detail && st !== "done") bits.push(e.detail);
  if (st === "running") {
    const eta = fmtEta(e.etaSec);
    if (eta) bits.push(eta);
  } else if (st === "stalled") bits.push(`stalled (last update ${hhmm(e.updated)})`);
  else bits.push(`${st} ${hhmm(e.updated)}`);
  return bits.join(" · ");
}

/** Pure sweep over entries: returns { keep, remove, changed } (changed = entries whose state was rewritten). */
export function sweepEntries(entries, now = Date.now(), isAlive = alive) {
  const keep = [];
  const remove = [];
  const changed = [];
  for (const e of entries) {
    if (e.state !== "running" && now - Date.parse(e.updated) > KEEP_MS) remove.push(e);
    else if (e.state === "running" && !isAlive(e.pid)) {
      const f = { ...e, state: "failed", detail: e.detail ? `${e.detail} · process ended` : "process ended", updated: new Date(now).toISOString() };
      keep.push(f);
      changed.push(f);
    } else keep.push(e);
  }
  // past MAX_FINISHED, the oldest finished entries go too
  const finished = keep.filter((e) => e.state !== "running").sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
  for (const e of finished.slice(MAX_FINISHED)) {
    keep.splice(keep.indexOf(e), 1);
    remove.push(e);
  }
  // running first, in the order they started (a progress update never moves a row: sorting running jobs by `updated`
  // made two of them swap places on every update), then finished, newest first. Ties fall back to the id.
  const t = (x) => Date.parse(x) || 0;
  keep.sort((a, b) => {
    const ra = a.state === "running";
    const rb = b.state === "running";
    if (ra !== rb) return ra ? -1 : 1;
    const d = ra ? t(a.started) - t(b.started) : t(b.updated) - t(a.updated);
    return d || String(a.id).localeCompare(String(b.id));
  });
  return { keep, remove, changed };
}

export function list({ sweep = true, now = Date.now() } = {}) {
  const dir = jobsDir();
  if (!fs.existsSync(dir)) return [];
  const entries = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => readEntry(path.join(dir, f)))
    .filter(Boolean);
  const { keep, remove, changed } = sweepEntries(entries, now);
  if (sweep) {
    for (const e of remove) fs.rmSync(fileOf(e.id), { force: true });
    for (const e of changed) writeEntry(e);
  }
  return keep;
}

/**
 * Start (or join) a job. With EXPLAINER_JOB set, joins that job: updates its entry and leaves the final state to
 * its owner. Returns a handle: update({ step, stepIndex, steps, percent, detail, etaSec }), done(), fail(msg).
 * Writes are throttled to four a second (WRITE_MS) unless forced (a new step or the end); errors never stop the tool.
 */
/** Read one job entry (null when there is none). */
export const readJob = (id) => readEntry(fileOf(id));

/** Does a job entry exist (any state)? */
export const jobExists = (id) => fs.existsSync(fileOf(id));

/**
 * Mark a job finished from outside it: es uses this when the command it ran exits, so a tool that joined the job
 * (and so never sets the final state itself) never leaves it "running" or swept to "failed: process ended".
 */
export function finishJob(id, ok, detail) {
  const e = readEntry(fileOf(id));
  if (!e || e.state !== "running") return;
  const done = { ...e, state: ok ? "done" : "failed", etaSec: null, updated: new Date().toISOString() };
  if (ok) done.percent = 100;
  if (detail !== undefined) done.detail = detail;
  try {
    writeEntry(done);
  } catch {
    /* best effort */
  }
}

/**
 * For a tool that runs inside another command's job (EXPLAINER_JOB set, e.g. test-guard under es audit): a function
 * that writes one line of progress into that job. It re-reads the entry and changes only detail + updated, so the
 * owner's step and percent stay; the fresh `updated` is what keeps a long step from showing as stalled. Outside a
 * job it does nothing.
 */
export function jobNote() {
  const id = process.env.EXPLAINER_JOB;
  if (!id) return () => {};
  return (detail) => {
    const e = readEntry(fileOf(id));
    if (!e || e.state !== "running") return;
    try {
      writeEntry({ ...e, detail, updated: new Date().toISOString() });
    } catch {
      /* progress is best effort */
    }
  };
}

export function startJob({ name, project, id, steps } = {}) {
  const joined = process.env.EXPLAINER_JOB;
  const jobId = joined || id || `${safeId(name ?? "job")}-${Date.now().toString(36)}`;
  const now = () => new Date().toISOString();
  if (!joined) {
    try {
      list(); // a new job sweeps finished entries older than KEEP_MS and crashed ones, so the folder never grows
    } catch {
      /* best effort */
    }
  }
  let entry = (joined && readEntry(fileOf(jobId))) || null;
  if (!entry) {
    entry = {
      id: jobId,
      name: name ?? jobId,
      project: project ?? null,
      step: null,
      stepIndex: null,
      steps: steps ?? null,
      percent: null,
      detail: null,
      etaSec: null,
      started: now(),
      updated: now(),
      state: "running",
      // a child that joins before its owner wrote the entry records the owner's process, not its own: the child
      // may end long before the job does (ad render under ad-lint), and the sweep must not call the job dead then
      pid: (joined && Number(process.env.EXPLAINER_JOB_PID)) || process.pid,
    };
  } else entry = { ...entry, state: "running", project: entry.project ?? project ?? null };
  let last = 0;
  const put = (force) => {
    const t = Date.now();
    if (!force && t - last < WRITE_MS) return;
    last = t;
    entry.updated = now();
    try {
      writeEntry(entry);
    } catch {
      /* progress is best effort */
    }
  };
  put(true);
  if (!joined) {
    process.env.EXPLAINER_JOB = jobId; // children (spawned with the env) join this job
    process.env.EXPLAINER_JOB_PID = String(process.pid); // and know whose process keeps it alive
  }
  const owner = !joined;
  const finish = (state, detail) => {
    if (!owner) return put(true);
    entry.state = state;
    entry.etaSec = null;
    if (state === "done") entry.percent = 100;
    if (detail !== undefined) entry.detail = detail;
    put(true);
  };
  const h = {
    id: jobId,
    owner,
    update(patch) {
      const force = patch.step !== undefined && patch.step !== entry.step;
      Object.assign(entry, patch);
      put(force);
    },
    done: (detail) => finish("done", detail),
    fail: (detail) => finish("failed", detail ?? entry.detail),
  };
  if (owner) {
    // an uncaught error or a non-zero exit marks the job failed; a clean exit without done() counts as done
    process.on("exit", (code) => entry.state === "running" && finish(code === 0 ? "done" : "failed"));
  }
  return h;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd = "list", ...rest] = process.argv.slice(2);
  if (cmd === "list") {
    const jobs = list();
    if (rest.includes("--json"))
      console.log(JSON.stringify({ now: new Date().toISOString(), jobs: jobs.map((e) => ({ ...e, view: viewState(e), line: line(e) })) }));
    else if (!jobs.length) console.log("no jobs");
    else {
      // short on purpose (agents read this): every running job, the latest finished ones, a count of the rest
      const running = jobs.filter((e) => e.state === "running");
      const finished = jobs.filter((e) => e.state !== "running");
      const shown = rest.includes("--all") ? finished : finished.slice(0, LIST_FINISHED);
      for (const e of [...running, ...shown]) console.log(`${viewState(e).padEnd(8)} ${line(e)}`);
      if (shown.length < finished.length) console.log(`… ${finished.length - shown.length} older finished (es jobs list --all)`);
    }
  } else if (cmd === "clear") {
    for (const e of list()) if (e.state !== "running") fs.rmSync(fileOf(e.id), { force: true });
    console.log("✔ removed finished and failed jobs");
  } else {
    console.error("usage: jobs.mjs [list [--all] [--json] | clear]");
    process.exit(1);
  }
}
