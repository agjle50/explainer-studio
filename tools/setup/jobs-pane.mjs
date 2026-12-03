// The jobs pane (addons/claude-jobs-panel): a Claude Code plugin that shows live progress bars for every es job.
// Setup installs it once, for the user (every Claude Code session has it); es update refreshes it when it changed.
import fs from "node:fs";
import path from "node:path";
import { run } from "../lib/lib.mjs";

/**
 * The newest Claude Code the Claude desktop app keeps for its Code tab (Windows:
 * %LOCALAPPDATA%/Claude-Data/claude_<id>/claude-code/<version>/<build>/claude.exe), for people who have the desktop app
 * and no `claude` on PATH. Both read the same ~/.claude, so a pane installed through either shows in both. null if none.
 */
export function desktopClaude(base = process.env.LOCALAPPDATA) {
  if (!base) return null;
  const ls = (d) => (fs.existsSync(d) ? fs.readdirSync(d) : []);
  const ver = (v) => v.split(".").map((n) => Number(n) || 0);
  const newer = (a, b) => {
    const [x, y] = [ver(a), ver(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
    return false;
  };
  const found = [];
  for (const app of ls(path.join(base, "Claude-Data")).filter((d) => d.startsWith("claude_"))) {
    const cc = path.join(base, "Claude-Data", app, "claude-code");
    for (const v of ls(cc))
      for (const build of ls(path.join(cc, v))) {
        const exe = path.join(cc, v, build, "claude.exe");
        if (fs.existsSync(exe)) found.push({ v, exe });
      }
  }
  return found.reduce((best, f) => (!best || newer(f.v, best.v) ? f : best), null)?.exe ?? null;
}

/**
 * What setup still has to run, from `claude plugin list` and `claude plugin marketplace list` output:
 * nothing when the pane is installed, else add this repo as the `explainer-studio` marketplace (unless it is
 * already known) and install the pane for the user.
 */
export function jobsPaneSteps(pluginList, marketList, root) {
  if (/explainer-jobs@explainer-studio/.test(pluginList)) return [];
  const steps = [];
  if (!/^\s*❯?\s*explainer-studio\s*$/m.test(marketList)) steps.push(["plugin", "marketplace", "add", root]);
  steps.push(["plugin", "install", "explainer-jobs@explainer-studio", "--scope", "user"]);
  return steps;
}

/** Install the pane when Claude Code is here; never fails setup (it is a viewer, the framework works without it). */
export function installJobsPane(root) {
  // the native installer gives claude.exe; an npm install gives a claude.cmd shim (run() needs its name to use a shell)
  const candidates = ["claude", ...(process.platform === "win32" ? ["claude.cmd", desktopClaude()].filter(Boolean) : [])];
  const bin = candidates.find((b) => run(b, ["--version"], { capture: true, allowFail: true, timeout: 30000 }).status === 0);
  const call = (args, opts) => {
    try {
      return run(bin, args, { allowFail: true, ...opts });
    } catch (e) {
      return { status: 1, stdout: "", error: e }; // a path cmd.exe can't take safely: report, don't crash setup
    }
  };
  const list = (args) => call(args, { capture: true, timeout: 30000 });
  const plugins = bin ? list(["plugin", "list"]) : { status: 1 };
  if (plugins.status !== 0) {
    console.log("⚠ jobs pane skipped: no Claude Code (CLI or desktop app) found (later: es setup --jobs-pane). `es jobs` shows the same in a terminal.");
    return false;
  }
  const steps = jobsPaneSteps(plugins.stdout ?? "", list(["plugin", "marketplace", "list"]).stdout ?? "", root);
  if (!steps.length) {
    console.log("✔ jobs pane already installed");
    return true;
  }
  for (const args of steps) {
    const r = call(args, { timeout: 120000 });
    if (r.status !== 0) {
      console.log(
        `⚠ jobs pane: \`claude ${args.join(" ")}\` failed${r.error ? ` (${r.error.message})` : ""}: the framework works without the pane; retry with es setup --jobs-pane`,
      );
      return false;
    }
  }
  console.log("✔ jobs pane installed: restart Claude Code (or /reload-plugins), then /jobs opens it");
  return true;
}
