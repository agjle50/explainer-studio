// Shared helpers for Explainer Studio tools. Node ≥ 20, ffmpeg on PATH, no npm deps.
process.noDeprecation = true;
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const parseArgs = (argv = process.argv.slice(2)) => {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) out[k] = true;
      else {
        out[k] = next;
        i++;
      }
    } else out._.push(a);
  }
  return out;
};

/** Runs a command. Pass args UNQUOTED: quoting is handled here (npx/npm are .cmd shims on Windows and need a shell). */
export const run = (cmd, args, opts = {}) => {
  // npx/npm and any *.cmd shim need a shell on Windows; everything else (ffmpeg, node, git) must NOT get one
  const shell = opts.shell ?? (process.platform === "win32" && (cmd === "npx" || cmd === "npm" || /\.cmd$/i.test(cmd)));
  if (shell) {
    // cmd.exe expands %VAR% and !VAR! even inside quotes, and `"` can't be escaped reliably: refuse instead of
    // guessing (Windows paths can't contain `"`; `%`/`!`/newlines in a path are rejected with a clear message).
    for (const s of [cmd, ...args])
      if (/["%!\r\n]/.test(String(s))) throw new Error(`refusing to pass ${JSON.stringify(s)} through cmd.exe (contains " % ! or a newline)`);
  }
  const finalArgs = shell ? args.map(q) : args;
  const r = spawnSync(shell ? q(cmd) : cmd, finalArgs, {
    stdio: opts.capture ? "pipe" : "inherit",
    shell,
    encoding: "utf8",
    cwd: opts.cwd,
    timeout: opts.timeout,
  });
  if (r.status !== 0 && !opts.allowFail) {
    if (opts.capture) process.stderr.write((r.stdout ?? "") + (r.stderr ?? ""));
    throw new Error(`${cmd} ${args.join(" ")} exited with ${r.status}`);
  }
  return r;
};

/** Runs a command without blocking: resolves {status, out} (stdout + stderr together). Never rejects. No shell. */
export const spawnBuffered = (cmd, args, opts = {}) =>
  new Promise((resolve) => {
    const c = spawn(cmd, args, { cwd: opts.cwd, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (out += d));
    c.on("error", (e) => resolve({ status: 1, out: out + String(e) + "\n" }));
    c.on("close", (status) => resolve({ status, out }));
  });

/** Runs async thunks at most `n` at a time; results in the thunks' order. */
export const pooled = async (thunks, n) => {
  const res = new Array(thunks.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(n, thunks.length)) }, async () => {
      while (next < thunks.length) {
        const i = next++;
        res[i] = await thunks[i]();
      }
    }),
  );
  return res;
};

/** Cores to use for side-by-side work (ES_JOBS overrides). */
export const cores = () => Number(process.env.ES_JOBS) || Math.max(2, os.availableParallelism?.() ?? os.cpus().length);

/** Quote for shell:true on Windows. */
export const q = (s) => (/[\s"&()|<>;^]/.test(s) ? `"${String(s).replace(/"/g, '\\"')}"` : String(s));

export const die = (msg) => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};

export const ffprobeFrames = (file) => {
  const r = run("ffprobe", ["-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", file], {
    capture: true,
    allowFail: true,
  });
  return r.status === 0 ? Number((r.stdout ?? "").trim()) : -1;
};

export const ensureDir = (d) => fs.mkdirSync(d, { recursive: true });
export const abs = (p) => path.resolve(p);

// --- per-user state (outside the repo): ~/.explainer-studio ---
export const userState = () => path.join(os.homedir(), ".explainer-studio");

/** Projects made with this framework on this machine (studio dirs), so update / pre-commit checks can test them. */
export const projectRegistry = {
  file: () => path.join(userState(), "projects.json"),
  /** every recorded studio dir, reachable or not (a moved or renamed folder stays listed so doctor can flag it) */
  raw() {
    try {
      return JSON.parse(fs.readFileSync(this.file(), "utf8"));
    } catch {
      return [];
    }
  },
  /** the studio dirs that still exist */
  list() {
    return this.raw().filter((p) => fs.existsSync(p));
  },
  add(studioDir) {
    const all = new Set(this.raw().filter((p) => fs.existsSync(p)));
    all.add(path.resolve(studioDir));
    fs.mkdirSync(userState(), { recursive: true });
    fs.writeFileSync(this.file(), JSON.stringify([...all], null, 2));
  },
};

/**
 * Generated files and the command that rebuilds each (relative to the framework root). tools/setup/resolve.mjs regenerates
 * these after a merge or rebase instead of merging them by hand. Keep in sync with .gitattributes.
 */
export const GENERATED = [
  { files: ["docs/reference/API.md"], cmd: ["node", ["tools/build/catalog-gen.mjs"]] },
  { files: ["docs/reference/EFFECTS-CATALOG.md"], cmd: ["node", ["tools/build/fx-catalog.mjs"]] },
  { files: ["kit/src/sfxLibrary.ts", "docs/reference/SFX-CATALOG.md", "assets/sfx/lib/index.json"], cmd: ["python", ["audio/sfx_library.py", "--index"]] },
  { files: ["docs/guide/styles/flat-kit-sheet.png", "docs/guide/styles/flat-light-sheet.png"], cmd: ["node", ["tools/build/kit-sheet.mjs"]] },
];
