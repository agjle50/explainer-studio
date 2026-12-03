#!/usr/bin/env node
// Overnight job queue that survives crashes and reboots. Long jobs (full voicing, final renders, previews) run one
// after another; every tool they call already resumes where it stopped (voice cache + _raw takes, render .parts), so
// re-running an interrupted job continues it instead of starting over.
//
//   node tools/render/queue.mjs add --name "V01 voicing" [--cwd <dir>] -- <program> <args…>   queue a job (argv, no shell)
//   node tools/render/queue.mjs list                    jobs and their state
//   node tools/render/queue.mjs run                     run pending jobs now (one runner at a time; safe to call twice)
//   node tools/render/queue.mjs remove <id> | clear     remove one job | remove finished/failed jobs
//   node tools/render/queue.mjs install                 run the queue at every Windows login (Startup-folder launcher;
//   node tools/render/queue.mjs uninstall                 no admin rights, no scheduled task); uninstall removes it
// A job that was "running" when the machine died goes back to pending. Each job gets 3 attempts. Logs: .queue/logs/.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startJob } from "./jobs.mjs";
import { toolPath } from "../lib/paths.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const Q = path.join(ROOT, ".queue");
const FILE = path.join(Q, "jobs.json");
const LOCK = path.join(Q, "runner.lock");
const LOGS = path.join(Q, "logs");
fs.mkdirSync(LOGS, { recursive: true });
const load = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : []);
const save = (jobs) => {
  fs.writeFileSync(`${FILE}.part`, JSON.stringify(jobs, null, 1));
  fs.renameSync(`${FILE}.part`, FILE);
};
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const [cmd, ...rest] = process.argv.slice(2);
const flag = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 && i < rest.indexOf("--") ? rest[i + 1] : i >= 0 && !rest.includes("--") ? rest[i + 1] : undefined;
};
const STARTUP = path.join(process.env.APPDATA ?? "", "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "ExplainerStudioQueue.cmd");

if (cmd === "add") {
  const sep = rest.indexOf("--");
  if (sep < 0 || sep === rest.length - 1) {
    console.error('usage: queue.mjs add --name "…" [--cwd dir] -- <program> <args…>');
    process.exit(1);
  }
  const jobs = load();
  const id = (Math.max(0, ...jobs.map((j) => j.id)) || 0) + 1;
  jobs.push({
    id,
    name: flag("name") ?? rest[sep + 1],
    cwd: path.resolve(flag("cwd") ?? process.cwd()),
    argv: rest.slice(sep + 1),
    state: "pending",
    attempts: 0,
    added: new Date().toISOString(),
  });
  save(jobs);
  console.log(`✔ queued #${id}: ${rest.slice(sep + 1).join(" ")}`);
} else if (cmd === "list" || !cmd) {
  const jobs = load();
  if (!jobs.length) console.log("queue is empty");
  for (const j of jobs) console.log(`#${j.id} ${j.state.padEnd(8)} ${j.name}  (attempts ${j.attempts}${j.finished ? `, ${j.finished}` : ""})`);
  if (fs.existsSync(LOCK))
    console.log(`runner: pid ${fs.readFileSync(LOCK, "utf8")}${alive(Number(fs.readFileSync(LOCK, "utf8"))) ? " (running)" : " (stale)"}`);
} else if (cmd === "remove") {
  save(load().filter((j) => j.id !== Number(rest[0])));
  console.log(`✔ removed #${rest[0]}`);
} else if (cmd === "clear") {
  save(load().filter((j) => j.state === "pending" || j.state === "running"));
  console.log("✔ removed finished and failed jobs");
} else if (cmd === "install") {
  const node = process.execPath;
  fs.writeFileSync(
    STARTUP,
    `@echo off\r\nrem Explainer Studio: resume queued jobs after login (tools/render/queue.mjs). Remove: node tools/render/queue.mjs uninstall\r\nstart "Explainer Studio queue" /min "${node}" "${toolPath("queue.mjs")}" run\r\n`,
  );
  console.log(`✔ installed: the queue runs at every login (${STARTUP})`);
} else if (cmd === "uninstall") {
  fs.rmSync(STARTUP, { force: true });
  console.log("✔ uninstalled: the queue no longer runs at login");
} else if (cmd === "run") {
  if (fs.existsSync(LOCK) && alive(Number(fs.readFileSync(LOCK, "utf8")))) {
    console.log("a runner is already working the queue");
    process.exit(0);
  }
  fs.writeFileSync(LOCK, String(process.pid));
  const release = () => fs.rmSync(LOCK, { force: true });
  process.on("exit", release);
  let jobs = load().map((j) => (j.state === "running" ? { ...j, state: "pending" } : j)); // interrupted → resume
  save(jobs);
  for (;;) {
    jobs = load();
    const j = jobs.find((x) => x.state === "pending");
    if (!j) break;
    j.state = "running";
    j.attempts++;
    j.started = new Date().toISOString();
    save(jobs);
    console.log(`▶ #${j.id} ${j.name} (attempt ${j.attempts})`);
    const log = fs.openSync(path.join(LOGS, `${j.id}.log`), "a");
    // one panel entry per queued job; the tool it runs (preview, render, tts) joins it through EXPLAINER_JOB
    delete process.env.EXPLAINER_JOB;
    const live = startJob({ name: j.name, id: `queue-${j.id}-${j.attempts}`, project: path.basename(j.cwd) });
    live.update({ step: "queued job", detail: `attempt ${j.attempts}/3` });
    const code = await new Promise((res) => {
      const p = spawn(j.argv[0], j.argv.slice(1), {
        cwd: j.cwd,
        stdio: ["ignore", log, log],
        shell: false,
        windowsHide: true,
        env: { ...process.env, EXPLAINER_JOB: live.id },
      });
      p.on("exit", (c) => res(c ?? 1));
      p.on("error", () => res(1));
    });
    fs.closeSync(log);
    if (code === 0) live.done();
    else live.fail(`exit ${code}, log .queue/logs/${j.id}.log`);
    jobs = load();
    const k = jobs.find((x) => x.id === j.id);
    if (!k) continue;
    k.state = code === 0 ? "done" : k.attempts >= 3 ? "failed" : "pending";
    k.finished = new Date().toISOString();
    save(jobs);
    console.log(`${code === 0 ? "✔" : "✖"} #${j.id} ${j.name} → ${k.state} (log .queue/logs/${j.id}.log)`);
  }
  console.log("✔ queue empty");
} else {
  console.error(`unknown command ${cmd}`);
  process.exit(1);
}
