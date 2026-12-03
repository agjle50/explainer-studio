import { atom, read, update } from "claude-code";
import type { Engine, Register } from "claude-code";

import type { Job } from "../types";

// Explainer Studio writes one small JSON file per long job (render, preview, voicing, ad render, queue) to
// ~/.explainer-studio/jobs/, four times a second (tools/render/jobs.mjs). This pane reads them every 250 ms while a job
// runs (5 s when idle, so open sessions cost nothing) and draws a bar and a spinner per running job; stalled (no update for 2 min: a sleeping laptop) and failed jobs are flagged; jobs that
// finished in the last 6 h sit under a folded "Recent" row (press it to open). It opens by itself when a job starts; /jobs opens it any time.
const PANE = "explainer-jobs";
const STALL_MS = 2 * 60 * 1000;
const RECENT_MS = 6 * 60 * 60 * 1000;
const jobs = atom({ plugin: "explainer-jobs", key: "jobs" } as const, [], { shape: "jobs-1" });

const eta = (sec: number | null) =>
  sec == null || !Number.isFinite(sec) || sec < 0
    ? ""
    : sec < 60
      ? `~${Math.max(1, Math.round(sec))} s left`
      : sec < 5940
        ? `~${Math.round(sec / 60)} min left`
        : `~${(sec / 3600).toFixed(1)} h left`;
/** A bar for a job with no percent yet: a block sliding back and forth, one step per tick (like es jobs). */
const slide = (width: number, t: number) => {
  const seg = Math.max(3, Math.round(width / 6));
  const span = width - seg;
  const k = t % (2 * span || 1);
  const at = k <= span ? k : 2 * span - k;
  return `${"░".repeat(at)}${"█".repeat(seg)}${"░".repeat(width - seg - at)}`;
};
const bar = (pct: number, width: number) => {
  const n = Math.round((Math.max(0, Math.min(100, pct)) / 100) * width);
  return `${"█".repeat(n)}${"░".repeat(width - n)}`;
};
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
const view = (j: Job, now: number) => (j.state === "running" && now - Date.parse(j.updated) > STALL_MS ? "stalled" : j.state);

// open the pane only where something can draw it: a headless or background session (claude -p, an agent's own run)
// has no surface, and ui.open there fails with "no-surface". Never throws: the pane is a viewer.
const openPane = async ($: Engine) => {
  try {
    if (!(await $.session.surfaces()).length) return;
    await $.ui.open({ id: PANE, title: "Explainer jobs" });
  } catch {
    /* nothing to draw on, or the surface went away */
  }
};

const SPIN = ["⣾", "⣽", "⣻", "⢿", "⡿", "⣟", "⣯", "⣷"]; // the dense braille spinner: fuller, easier to see than ⠋⠙⠹
const FAST_MS = 250;
const IDLE_EVERY = 20; // idle: read once every 20 ticks = 5 s

let dir: string | null = null;
let tick = 0;
let showRecent = false; // the Recent list starts folded
let wasRunning = false;

/** Read every job file; keep running ones (in start order) and those finished recently (newest first). */

async function poll($: Engine): Promise<void> {
  if (!dir) return;
  let entries: { name: string; kind: string }[] = [];
  try {
    entries = await $.fs.list(dir);
  } catch {
    return; // no jobs folder yet: nothing has run on this machine
  }
  const now = Date.now();
  const list: Job[] = [];
  for (const e of entries) {
    if (e.kind !== "file" || !e.name.endsWith(".json")) continue;
    try {
      const j = JSON.parse(String(await $.fs.read(`${dir}/${e.name}`))) as Job;
      if (j.state === "running" || now - Date.parse(j.updated) < RECENT_MS) list.push(j);
    } catch {
      /* half-written or just removed */
    }
  }
  // running first in the order they started, so a progress update never moves a row (sorting by `updated` made
  // running jobs swap places on every update); then finished, newest first. Same order as tools/render/jobs.mjs.
  const t = (x: string | undefined) => Date.parse(x ?? "") || 0;
  list.sort((a, b) => {
    const ra = a.state === "running";
    const rb = b.state === "running";
    if (ra !== rb) return ra ? -1 : 1;
    const d = ra ? t(a.started) - t(b.started) : t(b.updated) - t(a.updated);
    return d || String(a.id).localeCompare(String(b.id));
  });
  await update($, jobs, () => list);
  const running = list.filter((j) => view(j, now) === "running");
  // status line: the first running job, compact
  if (running.length) {
    const j = running[0]!;
    $.ui.status(
      `${j.name}${j.percent != null ? ` ${Math.round(j.percent)} %` : ""}${j.etaSec != null ? ` · ${eta(j.etaSec)}` : ""}${running.length > 1 ? ` (+${running.length - 1})` : ""}`,
    );
  } else $.ui.status(undefined);
  // a job just started: show the pane
  if (running.length && !wasRunning) void openPane($);
  if (!running.length && wasRunning) $.ui.toast("Explainer Studio: job finished");
  wasRunning = running.length > 0;
}

export const register: Register = (on) => {
  on("session.start", async ($, e, next) => {
    const home = (await $.env.get("USERPROFILE")) || (await $.env.get("HOME"));
    dir = home ? `${String(home).replace(/\\/g, "/")}/.explainer-studio/jobs` : null;
    await $.command.register({ name: "jobs", description: "Show Explainer Studio's job progress pane" });
    await poll($);
    $.clock.every(FAST_MS, () => {
      tick++;
      if (wasRunning || tick % IDLE_EVERY === 0) return poll($);
    });
    return next(e);
  });

  on("command.run", { command: "jobs" }, async ($) => {
    await poll($);
    await openPane($);
    return { text: "Explainer jobs pane opened." };
  });

  // a slim row above the message box while a job runs, visible with the pane closed; pressing it opens the pane
  on("ui.render", { component: "AbovePrompt" }, async ($, e, next) => {
    const now = Date.now();
    const running = (await read($, jobs)).filter((j) => j.state === "running");
    if (!running.length) return next(e);
    const { Box, Text, Button } = $.ui.resolve(e);
    const j = running[0]!;
    const v = view(j, now);
    const c = v === "stalled" ? "yellow" : "claude";
    const cols = e.viewport?.columns ?? 80;
    const tail = `${j.percent != null ? ` ${Math.round(j.percent)}%` : ""}${v === "stalled" ? "  stalled" : eta(j.etaSec) ? `  ${eta(j.etaSec)}` : ""}${running.length > 1 ? `  (+${running.length - 1})` : ""}`;
    const bw = Math.max(6, Math.min(20, cols - 4 - Math.min(j.name.length, 24) - tail.length));
    return (
      <Box>
        <Button key="open-jobs" onPress={() => openPane($)}>
          <Text bold color={c}>
            {v === "stalled" ? "⏸" : SPIN[tick % SPIN.length]}{" "}
          </Text>
          <Text bold wrap="truncate-end">
            {j.name.length > 24 ? `${j.name.slice(0, 23)}…` : j.name}{" "}
          </Text>
          <Text mono wrap="clip" color={c}>
            {j.percent != null ? bar(j.percent, bw) : slide(bw, tick)}
          </Text>
          <Text bold color={c}>
            {j.percent != null ? ` ${Math.round(j.percent)}%` : ""}
          </Text>
          <Text dimColor wrap="truncate-end">
            {v === "stalled" ? "  stalled" : eta(j.etaSec) ? `  ${eta(j.etaSec)}` : ""}
            {running.length > 1 ? `  (+${running.length - 1})` : ""}
          </Text>
        </Button>
      </Box>
    );
  });

  on("ui.render", { component: "Pane", requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Progress } = $.ui.resolve(e) as ReturnType<typeof $.ui.resolve> & { Progress?: any };
    const list = await read($, jobs);
    const now = Date.now();
    const width = Math.max(6, Math.min(40, (e.viewport?.columns ?? 30) - 8)); // leaves room for " 100%"
    const active = list.filter((j) => j.state === "running");
    const finished = list.filter((j) => j.state !== "running");
    return (
      <Box flexDirection="column">
        {active.length === 0 && <Text dimColor>No Explainer Studio jobs running. Renders, previews, voicing and ad renders show here.</Text>}
        {active.map((j) => {
          const v = view(j, now);
          return (
            <Box key={j.id} flexDirection="column" marginBottom={1}>
              <Text bold wrap="truncate-end" color={v === "stalled" ? "yellow" : undefined}>
                <Text bold color={v === "stalled" ? "yellow" : "claude"}>
                  {v === "stalled" ? "⏸" : SPIN[tick % SPIN.length]}{" "}
                </Text>
                {j.name}
                {j.project ? `  · ${j.project}` : ""}
              </Text>
              {/* the app's own bar always fits the pane; with no percent it shows its "working" animation */}
              {Progress ? (
                <Progress label={j.name} value={j.percent ?? undefined} max={100} color={v === "stalled" ? "yellow" : "claude"} />
              ) : (
                <Box flexDirection="row">
                  <Text mono wrap="clip" color={v === "stalled" ? "yellow" : "claude"}>
                    {j.percent != null ? bar(j.percent, width) : slide(width, tick)}
                  </Text>
                  <Text>{j.percent != null ? ` ${Math.round(j.percent)}%` : ""}</Text>
                </Box>
              )}
              <Text dimColor wrap="truncate-end">
                {[j.step, j.detail, v === "stalled" ? `stalled since ${hhmm(j.updated)} (asleep or stuck)` : eta(j.etaSec)].filter(Boolean).join(" · ")}
              </Text>
            </Box>
          );
        })}
        {finished.length > 0 && (
          <Button
            key="recent"
            onPress={() => {
              showRecent = !showRecent;
              return update($, jobs, (l) => [...l]); // redraw
            }}
          >
            <Text dimColor>
              {showRecent ? "▾" : "▸"} Recent ({finished.length})
            </Text>
          </Button>
        )}
        {showRecent &&
          finished.slice(0, 8).map((j) => (
            <Text key={j.id} color={j.state === "failed" ? "red" : "green"}>
              {j.state === "failed" ? "✖" : "✔"} {j.name} · {j.state} {hhmm(j.updated)}
              {j.state === "failed" && j.detail ? ` · ${j.detail}` : ""}
            </Text>
          ))}
      </Box>
    );
  });
};
