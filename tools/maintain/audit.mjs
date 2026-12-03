#!/usr/bin/env node
// One command for a whole health audit, so an agent reads ~20 lines instead of running and reading a dozen tools.
//
//   node tools/audit.mjs [--smoke] [--offline] [--json]
//
// Runs, in order (each step prints one line; details go to the report file):
//   doctor        toolchain, disk, registered projects reachable, updates waiting
//   check         tools/check.mjs against every registered project (types, lint, tests, docs, format, version pins)
//   security      npm audit of the showcase + every registered project (skipped with --offline)
//   kit lookup    every registered project's remotion.config.ts finds the kit (a moved folder breaks every render)
//   jobs          running / stalled / failed jobs in the progress store
//   disk          render .parts folders and their size (old ones are safe to delete once the video is final)
//   git           uncommitted changes, commits not pushed / not pulled
//   smoke         tools/smoke.mjs per registered project (only with --smoke: minutes)
// Exit code 1 when any step fails (warnings don't fail). Full output: ~/.explainer-studio/audit/<timestamp>.md
import fs from "node:fs";
import path from "node:path";
import { parseArgs, projectRegistry, run, userState } from "../lib/lib.mjs";
import { ROOT } from "../lib/remotion.mjs";
import { toolPath } from "../lib/paths.mjs";

const a = parseArgs();
const rows = [];
const log = [];
const node = (tool, args = [], opts = {}) => run("node", [toolPath(tool), ...args], { capture: true, allowFail: true, ...opts });
const step = (name, fn) => {
  const t = Date.now();
  let r;
  try {
    r = fn();
  } catch (e) {
    r = { ok: false, msg: String(e?.message ?? e).split("\n")[0] };
  }
  const mark = r.ok === true ? "✔" : r.ok === "warn" ? "⚠" : "✖";
  rows.push({ name, ok: r.ok, msg: r.msg });
  log.push(
    `## ${mark} ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)\n\n${r.msg}\n${r.detail ? `\n\`\`\`\n${r.detail.trim().slice(-6000)}\n\`\`\`\n` : ""}`,
  );
  console.log(`${mark} ${name.padEnd(11)} ${r.msg}`);
};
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

if (!a.offline)
  step("security", () => {
    const res = [];
    let worst = 0;
    for (const s of studios) {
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
    const py = [];
    if (!uvxPath) py.push("pip-audit skipped (no uvx)");
    else
      for (const f of locks) {
        const r = run(uvxPath, ["pip-audit", "-r", f, "--no-deps", "--disable-pip", "--progress-spinner", "off"], { capture: true, allowFail: true });
        const clean = /No known vulnerabilities found/.test(`${r.stdout}${r.stderr}`);
        if (!clean) worst = Math.max(worst, 2);
        py.push(`${path.relative(ROOT, f).replace(/\\/g, "/")}: ${clean ? "0" : "advisories (see report)"}`);
      }
    return { ok: worst === 2 ? false : worst ? "warn" : true, msg: `npm audit ${res.join(", ")}; pip-audit ${py.join(", ")}` };
  });

step("motion-ad", () => {
  // the ad add-on: its venv, a Chrome to render with, both templates pass es ad-check; --smoke also renders a still each
  const dir = path.join(ROOT, "addons", "motion-ad");
  if (!fs.existsSync(dir)) return { ok: true, msg: "not installed" };
  const py = path.join(dir, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  const notes = [];
  let ok = true;
  if (!fs.existsSync(py)) (notes.push("venv missing (es setup --motion-ad)"), (ok = "warn"));
  const tmp = fs.mkdtempSync(path.join(userState(), "ad-audit-"));
  try {
    for (const type of ["3d", "2d"]) {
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
          [path.join(dir, "scripts", "render.mjs"), "stills", path.join(f, "index.html"), path.join(f, "out"), "1", ...(type === "3d" ? ["--gpu"] : [])],
          {
            capture: true,
            allowFail: true,
          },
        );
        if (r.status !== 0 || !fs.existsSync(path.join(f, "out", "1.00.jpg"))) ((ok = false), notes.push(`${type} still failed to render`));
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { ok, msg: notes.length ? notes.join("; ") : `templates pass ad-check${a.smoke ? " and render" : ""}; venv ready` };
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

if (a.smoke)
  step("smoke", () => {
    const fails = [];
    for (const p of projects) {
      const r = node("smoke.mjs", ["--project", p]);
      if (r.status !== 0) fails.push(path.basename(path.dirname(p)));
    }
    return { ok: !fails.length, msg: fails.length ? `failed: ${fails.join(", ")}` : `${projects.length} project(s): every composition renders` };
  });

const dir = path.join(userState(), "audit");
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}.md`);
// keep the newest 20 reports
for (const f of fs.readdirSync(dir).sort().reverse().slice(19)) fs.rmSync(path.join(dir, f), { force: true });
fs.writeFileSync(file, `# Explainer Studio audit · ${new Date().toISOString()}\n\n${log.join("\n")}\n`);
const failed = rows.filter((r) => r.ok === false).length;
const warned = rows.filter((r) => r.ok === "warn").length;
if (a.json) console.log(JSON.stringify({ failed, warned, rows, report: file }));
else console.log(`${failed ? "✖" : "✔"} ${failed} failed, ${warned} warning(s) · report ${file}`);
process.exit(failed ? 1 : 0);
