#!/usr/bin/env node
// One command for a whole health audit, so an agent reads ~20 lines instead of running and reading a dozen tools.
//
//   node tools/audit.mjs [--offline] [--json]
//
// Every audit is FULL (docs/maintain/PHILOSOPHY.md §7): security, software, tests, performance, efficiency, usage and
// updates, renders included. --offline skips only what needs the network (security, updates) and says it isn't full.
// (--smoke is still accepted: renders now always run.) Runs, in order (one line each; details go to the report):
//   doctor        toolchain, disk, registered projects reachable, updates waiting
//   check         tools/check.mjs against every registered project (types, lint, tests, docs, format, version pins)
//   security      npm audit of the showcase + every registered project (skipped with --offline)
//   kit lookup    every registered project's remotion.config.ts finds the kit (a moved folder breaks every render)
//   jobs          running / stalled / failed jobs in the progress store
//   disk          render .parts folders and their size (old ones are safe to delete once the video is final)
//   git           uncommitted changes, commits not pushed / not pulled
//   smoke         tools/smoke.mjs per registered project: every composition renders (minutes)
//   updates       newer npm / pip packages, model revisions, framework and jobs-panel versions (reported, never applied)
//   performance   each step's time against the previous full audit (warns on > 30 % and > 10 s slower)
//   usage         what an agent reads (AGENTS.md, INDEX, each CONTEXT.md, this audit's output) against the last audit
// Exit code 1 when any step fails (warnings don't fail). Full output: ~/.explainer-studio/audit/<timestamp>.md
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs, projectRegistry, run, userState } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";
import { toolPath } from "../lib/paths.mjs";
import { startJob } from "../render/jobs.mjs";
import { findUv, hfLatest, modelPins, npmOutdated, panelVersions, pipOutdated, pypiLatest } from "./updates.mjs";
import { judge, loadExceptions } from "./exceptions.mjs";
import { etaFrom, loadTrend, regressions, saveTrend } from "./trend.mjs";

const a = parseArgs();
const rows = [];
const log = [];
const node = (tool, args = [], opts = {}) => run("node", [toolPath(tool), ...args], { capture: true, allowFail: true, ...opts });
// progress in es jobs / the Claude pane: one step per check (the steps run one after another)
a.smoke = true; // every audit renders (full); the flag stays accepted
const TOTAL = 11 + (a.offline ? 0 : 2);
const job = startJob({ name: a.offline ? "audit --offline (not full)" : "audit", steps: TOTAL });
const tAudit = Date.now();
// ETA from the last full audit's step times (an average of the steps so far misleads: the first takes a second)
const prevTimes = a.offline ? null : loadTrend(path.join(userState(), "audit"))?.times;
const done = new Set();
let stepNo = 0;
const step = (name, fn) => {
  const t = Date.now();
  const elapsed = (t - tAudit) / 1000;
  job.update({
    step: name,
    stepIndex: stepNo,
    percent: (100 * stepNo) / TOTAL,
    detail: `check ${stepNo + 1} of ${TOTAL}`,
    etaSec: etaFrom(prevTimes, done) ?? (stepNo ? (elapsed / stepNo) * (TOTAL - stepNo) : null),
  });
  stepNo++;
  let r;
  try {
    r = fn();
  } catch (e) {
    r = { ok: false, msg: String(e?.message ?? e).split("\n")[0] };
  }
  const mark = r.ok === true ? "✔" : r.ok === "warn" ? "⚠" : "✖";
  rows.push({ name, ok: r.ok, msg: r.msg, sec: (Date.now() - t) / 1000 });
  done.add(name);
  log.push(
    `## ${mark} ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)\n\n${r.msg}\n${r.detail ? `\n\`\`\`\n${r.detail.trim().slice(-6000)}\n\`\`\`\n` : ""}`,
  );
  console.log(`${mark} ${name.padEnd(11)} ${r.msg}`);
};
// inside a long step: what it is on now (keeps the step and percent; refreshes the job, so it never shows stalled)
const sub = (detail) => job.update({ detail });
const projects = projectRegistry.list();
const studios = [path.join(ROOT, "showcase", "studio"), ...projects];

step("doctor", () => {
  const r = node("doctor.mjs", ["--json", ...(a.offline ? ["--offline"] : [])]);
  const j = JSON.parse((r.stdout ?? "").trim().split(/\r?\n/).pop());
  const bad = j.missing ?? [];
  const req = bad.filter((c) => c.need === "required");
  return {
    ok: req.length ? false : bad.length ? "warn" : true,
    msg: `v${j.version}${j.updates ? `, ${j.updates} update(s) waiting` : ""}; ${bad.length ? bad.map((c) => `${c.name}${c.detail ? `: ${c.detail}` : ""}`).join("; ") : "all checks pass"}`,
  };
});

step("check", () => {
  if (!projects.length) {
    const r = node("check.mjs");
    return { ok: r.status === 0, msg: r.status === 0 ? "framework OK (no registered project)" : "failed", detail: r.stdout + r.stderr };
  }
  const fails = [];
  let detail = "";
  for (const p of projects) {
    const r = node("check.mjs", ["--project", p]);
    detail += `${p}\n${r.stdout}${r.stderr}\n`;
    if (r.status !== 0)
      fails.push(
        `${path.basename(path.dirname(p))}: ${(r.stdout + r.stderr)
          .split(/\r?\n/)
          .filter((l) => l.startsWith("✖"))
          .join(" | ")}`,
      );
  }
  return { ok: !fails.length, msg: fails.length ? fails.join("; ") : `framework OK with ${projects.length} project(s)`, detail };
});

// reviewed security exceptions, and the newest release of every package they watch (a fix may have arrived)
const exceptions = loadExceptions(path.join(ROOT, "tools", "maintain", "security-exceptions.json"));
const watchLatest = {};
if (!a.offline)
  for (const w of exceptions.flatMap((e) => e.watch ?? []))
    watchLatest[w.package.toLowerCase().replace(/[-_.]+/g, "-")] = await pypiLatest(w.package).catch(() => null);

if (!a.offline)
  step("security", () => {
    const res = [];
    let worst = 0;
    for (const s of studios) {
      sub(`npm audit: ${path.basename(path.dirname(s))}`);
      const r = run("npm", ["audit", "--json"], { cwd: s, capture: true, allowFail: true });
      let v;
      try {
        v = JSON.parse(r.stdout).metadata.vulnerabilities;
      } catch {
        res.push(`${path.basename(path.dirname(s))}: npm audit unreadable`);
        worst = Math.max(worst, 1);
        continue;
      }
      const n = v.total;
      worst = Math.max(worst, v.critical + v.high > 0 ? 2 : n > 0 ? 1 : 0);
      res.push(`${path.basename(path.dirname(s))}: ${n ? `${n} (${v.critical} critical, ${v.high} high)` : "0"}`);
    }
    // Python: every lockfile through pip-audit (run with uvx, nothing installed); skipped when uvx isn't there
    const uvx = run(process.platform === "win32" ? "where" : "which", ["uvx"], { capture: true, allowFail: true });
    // not on PATH: pip's user-scripts folder (where `pip install --user uv` puts it, as tools/setup.mjs does)
    const userScripts = () => {
      const r = run("python", ["-c", "import os,sysconfig;print(sysconfig.get_path('scripts', f'{os.name}_user'))"], { capture: true, allowFail: true });
      const f = r.status === 0 ? path.join(r.stdout.trim(), process.platform === "win32" ? "uvx.exe" : "uvx") : null;
      return f && fs.existsSync(f) ? f : null;
    };
    const uvxPath = uvx.status === 0 ? uvx.stdout.split(/\r?\n/)[0].trim() : userScripts();
    const engines = path.join(ROOT, "audio", "engines");
    const addons = path.join(ROOT, "addons");
    const locks = [
      path.join(ROOT, "audio", "requirements.lock"),
      ...(fs.existsSync(engines) ? fs.readdirSync(engines).map((d) => path.join(engines, d, "requirements.lock")) : []),
      ...(fs.existsSync(addons) ? fs.readdirSync(addons).map((d) => path.join(addons, d, "requirements.lock")) : []),
    ].filter((f) => fs.existsSync(f));
    // an installed venv without a lockfile (qwen3tts, voxcpm) is audited from exactly what it has installed, so no
    // engine in use escapes the security check
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "audit-freeze-"));
    const uvBin = findUv();
    const venvDirs = [engines, addons].flatMap((d) => (fs.existsSync(d) ? fs.readdirSync(d).map((x) => path.join(d, x)) : []));
    for (const d of venvDirs) {
      const vpy = path.join(d, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
      if (fs.existsSync(path.join(d, "requirements.lock")) || !fs.existsSync(vpy) || !uvBin) continue;
      const fr = run(uvBin, ["pip", "freeze", "--python", vpy], { capture: true, allowFail: true });
      if (fr.status !== 0) continue;
      const f = path.join(tmp, `${path.basename(d)}.installed.txt`);
      const pinned = fr.stdout.split(/\r?\n/).filter((l) => /^[A-Za-z0-9_.-]+==/.test(l));
      fs.writeFileSync(f, `${pinned.join("\n")}\n`);
      locks.push(f);
    }
    const py = [];
    const detail = [];
    if (!uvxPath) py.push("pip-audit skipped (no uvx)");
    else
      for (const f of locks) {
        sub(`pip-audit: ${path.relative(ROOT, f).replace(/\\/g, "/")}`);
        const r = run(uvxPath, ["pip-audit", "-r", f, "--no-deps", "--disable-pip", "--progress-spinner", "off", "-f", "json"], {
          capture: true,
          allowFail: true,
        });
        const name = f.startsWith(tmp) ? `${path.basename(f, ".installed.txt")} (installed)` : path.relative(ROOT, f).replace(/\\/g, "/");
        let audit;
        try {
          audit = JSON.parse(r.stdout);
        } catch {
          // unreadable output is a failure, never a silent "0"
          worst = 2;
          py.push(`${name}: pip-audit output unreadable (see report)`);
          detail.push(`${name}:\n${r.stdout}${r.stderr}`);
          continue;
        }
        const j = judge(name, fs.readFileSync(f, "utf8"), audit, exceptions, watchLatest);
        if (j.open.length) worst = 2;
        else if (j.accepted.length) worst = Math.max(worst, 1);
        const parts = [
          j.open.length ? `${j.open.length} open` : "0",
          ...(j.accepted.length ? [`${j.accepted.length} accepted (security-exceptions.json)`] : []),
          ...j.expired.map((w) => `exception expired: ${w}`),
        ];
        py.push(`${name}: ${parts.join(", ")}`);
        if (j.open.length || j.expired.length)
          detail.push(
            `${name}:\n${[...j.expired.map((w) => `exception expired: ${w}`), ...j.open.map((v) => `${v.package} ${v.version} ${v.id} fix: ${v.fix.join(", ") || "none"}`)].join("\n")}`,
          );
      }
    fs.rmSync(tmp, { recursive: true, force: true });
    return { ok: worst === 2 ? false : worst ? "warn" : true, msg: `npm audit ${res.join(", ")}; pip-audit ${py.join(", ")}`, detail: detail.join("\n") };
  });

step("motion-ad", () => {
  // the ad add-on: its venv, a Chrome to render with, every template passes es ad-check; --smoke also renders a still
  // each and runs the motion checker on it (no stillness, dissolves, cuts or fades in the starting points)
  const dir = path.join(ROOT, "addons", "motion-ad");
  if (!fs.existsSync(dir)) return { ok: true, msg: "not installed" };
  const py = path.join(dir, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  const notes = [];
  let ok = true;
  if (!fs.existsSync(py)) (notes.push("venv missing (es setup --motion-ad)"), (ok = "warn"));
  const tmp = fs.mkdtempSync(path.join(userState(), "ad-audit-"));
  try {
    for (const type of ["3d", "2d", "mixed"]) {
      sub(`motion-ad: the ${type} template`);
      const f = path.join(tmp, type);
      run("node", [path.join(dir, "scripts", "new.mjs"), f, "--type", type], { capture: true });
      const c = run("node", [path.join(dir, "scripts", "check.mjs"), path.join(f, "index.html"), "--json"], { capture: true, allowFail: true });
      const j = JSON.parse(c.stdout);
      // a fresh template's only allowed problem is its placeholder brand font
      const real = j.problems.filter((p) => !/^missing file: fonts\//.test(p));
      if (real.length) ((ok = false), notes.push(`${type} template: ${real.join("; ")}`));
      if (a.smoke) {
        const r = run(
          "node",
          [path.join(dir, "scripts", "render.mjs"), "stills", path.join(f, "index.html"), path.join(f, "out"), "1", ...(type === "2d" ? [] : ["--gpu"])],
          {
            capture: true,
            allowFail: true,
          },
        );
        if (r.status !== 0 || !fs.existsSync(path.join(f, "out", "1.00.jpg"))) ((ok = false), notes.push(`${type} still failed to render`));
        const lint = run(
          fs.existsSync(py) ? py : "python",
          [path.join(dir, "scripts", "lint_motion.py"), path.join(f, "index.html"), ...(type === "2d" ? [] : ["--gpu"])],
          {
            capture: true,
            allowFail: true,
          },
        );
        if (lint.status !== 0)
          ((ok = false), notes.push(`${type} template breaks the motion rules: ${(lint.stdout ?? "").trim().split(/\r?\n/).slice(-2).join(" ")}`));
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { ok, msg: notes.length ? notes.join("; ") : `templates pass ad-check${a.smoke ? " and render" : ""}; venv ready` };
});

step("tests real", () => {
  const r = node("test-guard.mjs", ["--mutate"], { timeout: 1800000 });
  const last = (r.stdout ?? "")
    .trim()
    .split(/\r?\n/)
    .filter((l) => /^[✔✖]/.test(l));
  return { ok: r.status === 0, msg: last.slice(-2).join(" · ") || "failed", detail: r.stdout + r.stderr };
});

step("kit lookup", () => {
  const bad = [];
  for (const p of projects) {
    const cfg = path.join(p, "remotion.config.ts");
    const src = fs.existsSync(cfg) ? fs.readFileSync(cfg, "utf8") : "";
    const literals = [...src.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((x) => /explainer-studio/i.test(x));
    const finds = [process.env.EXPLAINER_STUDIO, ...literals.map((x) => path.resolve(p, x))].some(
      (d) => d && fs.existsSync(path.join(d, "kit", "remotion-kit.cjs")),
    );
    if (!finds) bad.push(path.basename(path.dirname(p)));
  }
  return {
    ok: !bad.length,
    msg: bad.length ? `can't find the kit from: ${bad.join(", ")} (fix the path in remotion.config.ts)` : `${projects.length} project(s) find the kit`,
  };
});

step("jobs", () => {
  const r = node("jobs.mjs", ["list", "--json"]);
  const jobs = JSON.parse(r.stdout || '{"jobs":[]}').jobs;
  const by = (s) => jobs.filter((j) => j.view === s);
  const run_ = by("running");
  const stalled = by("stalled");
  const failed = by("failed");
  return {
    ok: failed.length || stalled.length ? "warn" : true,
    msg: `${run_.length} running, ${stalled.length} stalled, ${failed.length} failed${[...stalled, ...failed].length ? `: ${[...stalled, ...failed].map((j) => j.line).join(" | ")}` : ""}`,
  };
});

step("disk", () => {
  const size = (d) => {
    let n = 0;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      n += e.isDirectory() ? size(p) : fs.statSync(p).size;
    }
    return n;
  };
  const found = [];
  for (const s of studios) {
    const out = path.join(s, "..", "output");
    const walk = (d, depth) => {
      if (depth > 3 || !fs.existsSync(d)) return;
      for (const e of fs.readdirSync(d, { withFileTypes: true }))
        if (e.isDirectory())
          if (e.name.endsWith(".parts")) found.push({ p: path.join(d, e.name), b: size(path.join(d, e.name)), t: fs.statSync(path.join(d, e.name)).mtimeMs });
          else walk(path.join(d, e.name), depth + 1);
    };
    walk(out, 0);
  }
  const total = found.reduce((n, f) => n + f.b, 0);
  const old = found.filter((f) => Date.now() - f.t > 7 * 864e5);
  const gb = (b) => `${(b / 1e9).toFixed(2)} GB`;
  return {
    ok: old.length ? "warn" : true,
    msg: `${found.length} render .parts folder(s), ${gb(total)}${old.length ? `; ${old.length} untouched for 7+ days (${gb(old.reduce((n, f) => n + f.b, 0))}) — delete when their video is final` : ""}`,
    detail: found
      .sort((x, y) => y.b - x.b)
      .map((f) => `${gb(f.b).padStart(9)}  ${new Date(f.t).toISOString().slice(0, 10)}  ${f.p}`)
      .join("\n"),
  };
});

step("git", () => {
  const st = run("git", ["status", "--porcelain"], { cwd: ROOT, capture: true, allowFail: true });
  const changed = (st.stdout ?? "").split(/\r?\n/).filter(Boolean).length;
  const ab = run("git", ["rev-list", "--left-right", "--count", "@{u}...HEAD"], { cwd: ROOT, capture: true, allowFail: true });
  const [behind, ahead] = ab.status === 0 ? ab.stdout.trim().split(/\s+/).map(Number) : [0, 0];
  return {
    ok: changed || ahead || behind ? "warn" : true,
    msg: `${changed} uncommitted file(s), ${ahead} commit(s) not pushed, ${behind} not pulled`,
    detail: st.stdout,
  };
});

step("smoke", () => {
  // the showcase too: it holds a demo of every kit feature (styles, effects, splats, shaders, Manim compositing)
  const fails = [];
  for (const p of studios) {
    sub(`smoke renders: ${path.basename(path.dirname(p))}`);
    const r = node("smoke.mjs", ["--project", p], { timeout: 1800000 });
    if (r.status !== 0)
      fails.push(
        `${path.basename(path.dirname(p))} (${(r.stdout ?? "")
          .trim()
          .split(/\r?\n/)
          .filter((l) => l.includes("✖"))
          .slice(0, 3)
          .join("; ")})`,
      );
  }
  return {
    ok: !fails.length,
    msg: fails.length ? `failed: ${fails.join(", ")}` : `showcase + ${projects.length} project(s): every composition renders, none all black`,
  };
});

if (!a.offline) {
  // network lookups first (async), then one synchronous step like the others
  const worker = path.join(ROOT, "audio", "engines", "worker.py");
  const pins = fs.existsSync(worker) ? modelPins(fs.readFileSync(worker, "utf8")) : [];
  const models = await Promise.all(pins.map(async (p) => ({ ...p, latest: await hfLatest(p.repo).catch((e) => `? (${e.message})`) })));
  step("updates", () => {
    const notes = [];
    const detail = [];
    for (const d of [...studios, path.join(ROOT, "kit")].filter((d) => fs.existsSync(path.join(d, "package.json")))) {
      const o = npmOutdated(d);
      if (o.count)
        notes.push(
          `npm ${path.basename(path.dirname(d)) === "showcase" ? "showcase" : path.basename(d)}: ${o.count}${o.major.length ? ` (${o.major.length} major)` : ""}`,
        );
      detail.push(`npm ${d}: ${o.count} outdated; major: ${o.major.join(", ") || "none"}`);
    }
    const bin = process.platform === "win32" ? "Scripts/python.exe" : "bin/python";
    const venvs = [path.join(ROOT, "audio"), path.join(ROOT, "addons", "motion-ad")];
    const eng = path.join(ROOT, "audio", "engines");
    if (fs.existsSync(eng)) for (const e of fs.readdirSync(eng)) venvs.push(path.join(eng, e));
    for (const v of venvs) {
      const py = path.join(v, ".venv", bin);
      if (!fs.existsSync(py)) continue;
      const o = pipOutdated(py);
      if (o.error) notes.push(`pip ${path.basename(v)}: can't check`);
      else if (o.count) notes.push(`pip ${path.basename(v)}: ${o.count}`);
      detail.push(`pip ${v}: ${o.names.join(", ") || "up to date"}`);
    }
    for (const m of models) {
      if (m.latest !== m.revision) notes.push(`model ${m.repo}: ${String(m.latest).startsWith("?") ? "can't check" : "newer revision upstream"}`);
      detail.push(`model ${m.repo}: pinned ${m.revision.slice(0, 10)}, upstream ${String(m.latest).slice(0, 10)}`);
    }
    const pv = panelVersions(ROOT);
    if (pv.installed && pv.source && pv.installed !== pv.source) notes.push(`jobs panel installed ${pv.installed}, repo ${pv.source} (es update)`);
    detail.push(`jobs panel: repo ${pv.source}, installed ${pv.installed ?? "no"}`);
    return {
      ok: notes.length ? "warn" : true,
      msg: notes.length ? `${notes.join("; ")}. Reported only: an update is a change (tested, audited, agreed)` : "everything current",
      detail: detail.join("\n"),
    };
  });
}

const dir = path.join(userState(), "audit");
fs.mkdirSync(dir, { recursive: true });
const before = a.offline ? null : loadTrend(dir);
const times = Object.fromEntries(rows.map((r) => [r.name, Math.round(r.sec * 10) / 10]));
step("performance", () => {
  if (!before)
    return { ok: true, msg: `baseline recorded (${times.check ?? "?"} s check, ${Math.round(Object.values(times).reduce((x, y) => x + y, 0))} s in all)` };
  const slow = regressions(before.times, times, { pct: 30, min: 10 });
  return {
    ok: slow.length ? "warn" : true,
    msg: slow.length
      ? `slower than the last audit: ${slow.map((x) => `${x.key} ${x.before}→${x.after} s (+${x.pct} %)`).join(", ")}`
      : "no step slower than the last audit",
    detail: JSON.stringify({ before: before.times, now: times }, null, 2),
  };
});
const size = (f) => (fs.existsSync(f) ? fs.statSync(f).size : 0);
const reads = {
  "AGENTS.md": size(path.join(ROOT, "AGENTS.md")),
  "docs/INDEX.md": size(path.join(ROOT, "docs", "INDEX.md")),
  "audit output": rows.reduce((n, r) => n + r.msg.length + 14, 0),
};
for (const p of projects) reads[`${path.basename(path.dirname(p))}/CONTEXT.md`] = size(path.join(path.dirname(p), "CONTEXT.md"));
step("usage", () => {
  const kb = Math.round(Object.values(reads).reduce((x, y) => x + y, 0) / 1024);
  if (!before?.reads) return { ok: true, msg: `baseline recorded: an agent's start-up reading is ${kb} KB` };
  const grew = regressions(before.reads, reads, { pct: 15, min: 1024 });
  return {
    ok: grew.length ? "warn" : true,
    msg: grew.length ? `more to read than the last audit: ${grew.map((x) => `${x.key} +${x.pct} %`).join(", ")}` : `start-up reading ${kb} KB, not grown`,
    detail: JSON.stringify({ before: before.reads, now: reads }, null, 2),
  };
});
if (!a.offline) saveTrend(dir, { times, reads });
const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}.md`);
// keep the newest 20 reports
for (const f of fs.readdirSync(dir).sort().reverse().slice(19)) fs.rmSync(path.join(dir, f), { force: true });
fs.writeFileSync(file, `# Explainer Studio audit · ${new Date().toISOString()}\n\n${log.join("\n")}\n`);
const failed = rows.filter((r) => r.ok === false).length;
if (failed) job.fail(`${failed} check(s) failed`);
else job.done();
const warned = rows.filter((r) => r.ok === "warn").length;
if (a.json) console.log(JSON.stringify({ failed, warned, rows, report: file }));
else console.log(`${failed ? "✖" : "✔"} ${failed} failed, ${warned} warning(s) · report ${file}`);
process.exit(failed ? 1 : 0);
