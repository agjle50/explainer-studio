// Live job view for any terminal: `es jobs` redraws every running job four times a second, laid out like the Claude
// jobs pane: a spinner and the job's name, a bar of block characters with its percent, then step · detail · time left.
// Only the spinner and the bar are coloured (cyan; yellow when stalled); everything else is the terminal's own colour.
// Ctrl-C or q quits. Reads the same files as the pane (tools/render/jobs.mjs), so it shows jobs from any agent.
//
//   node tools/render/jobs-watch.mjs           live view (what `es jobs` runs in a terminal)
//   node tools/render/jobs-watch.mjs --once    one frame, no colours (what a pipe or an agent gets)
import { fileURLToPath } from "node:url";
import path from "node:path";
import { fmtEta, list, viewState } from "./jobs.mjs";

export const FRAME_MS = 250;
const SPIN = ["⣾", "⣽", "⣻", "⢿", "⡿", "⣟", "⣯", "⣷"];
const RECENT = 3;

const paint = (on, code) => (s) => (on ? `\x1b[${code}m${s}\x1b[0m` : s);
const time12 = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

/** Cut plain text to n columns (… at the end), so no line ever wraps and the redraw stays straight. */
export const fit = (text, n) => ([...text].length <= n ? text : `${[...text].slice(0, Math.max(0, n - 1)).join("")}…`);

/** The bar: ████████░░░░░░, `width` cells. No percent yet: a block slides back and forth ("working"). */
export function blockBar(pct, width, tick = 0) {
  if (pct == null) {
    const seg = Math.max(3, Math.round(width / 6));
    const span = width - seg;
    const k = tick % (2 * span || 1);
    const at = k <= span ? k : 2 * span - k;
    return `${"░".repeat(at)}${"█".repeat(seg)}${"░".repeat(width - seg - at)}`;
  }
  const n = Math.round((Math.max(0, Math.min(100, pct ?? 0)) / 100) * width);
  return `${"█".repeat(n)}${"░".repeat(width - n)}`;
}

/** One full frame of the view as text (pure: tests call it). */
export function frame(jobs, { tick = 0, cols = 80, color = true, now = Date.now() } = {}) {
  const bold = paint(color, "1");
  const W = Math.max(12, cols - 1); // the last column is left empty: some terminals wrap when it is written
  const barW = Math.max(5, Math.min(50, W - 5)); // room for " 100%"
  const out = [];
  const running = jobs.filter((e) => e.state === "running");
  const done = jobs.filter((e) => e.state !== "running").slice(0, RECENT);
  if (!running.length)
    out.push(`${paint(color, "36")(SPIN[tick % SPIN.length])} ${fit("No Explainer Studio jobs running: waiting for one to start", W - 2)}`, "");
  for (const e of running) {
    const stalled = viewState(e, now) === "stalled";
    const hue = paint(color, stalled ? "1;33" : "1;36");
    out.push(`${hue(stalled ? "⏸" : SPIN[tick % SPIN.length])}  ${bold(fit(`${e.name}${e.project ? `  · ${e.project}` : ""}`, W - 3))}`);
    out.push(`${paint(color, stalled ? "33" : "36")(blockBar(e.percent, barW, tick))} ${e.percent != null ? `${Math.round(e.percent)}%` : ""}`);
    out.push(fit([e.step, e.detail, stalled ? `stalled since ${time12(e.updated)} (asleep or stuck)` : fmtEta(e.etaSec)].filter(Boolean).join(" · "), W), "");
  }
  if (done.length) {
    out.push("Recent");
    for (const e of done) out.push(fit(`${e.state === "failed" ? "✖" : "✔"} ${e.name} · ${e.state} ${time12(e.updated)}`, W));
    out.push("");
  }
  out.push(fit("q or Ctrl-C to quit", W));
  return out.join("\n");
}

function watch() {
  const out = process.stdout;
  let tick = 0;
  let jobs = [];
  let lastRead = 0;
  const draw = () => {
    const t = Date.now();
    if (t - lastRead >= FRAME_MS) {
      try {
        jobs = list();
      } catch {
        /* folder briefly busy */
      }
      lastRead = t;
    }
    out.write(`\x1b[H\x1b[J${frame(jobs, { tick: tick++, cols: out.columns || 80 })}`);
  };
  const quit = () => {
    clearInterval(timer);
    out.write("\x1b[?25h\x1b[?1049l"); // cursor back, main screen back
    process.exit(0);
  };
  out.write("\x1b[?1049h\x1b[?25l"); // alternate screen, hide cursor: the terminal is left as it was on quit
  const timer = setInterval(draw, FRAME_MS);
  out.on("resize", draw);
  draw();
  process.on("SIGINT", quit);
  process.on("SIGTERM", quit);
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", (d) => {
      const k = d.toString();
      if (k === "q" || k === "Q" || k === "\x03" || k === "\x1b") quit();
    });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--once") || !process.stdout.isTTY) console.log(frame(list(), { color: false }));
  else watch();
}
