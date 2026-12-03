import { atom, read, update } from "claude-code";
import type { Engine, Register } from "claude-code";

import type { Job } from "../types";

// Explainer Studio writes one small JSON file per long job (render, preview, voicing, ad render, queue) to
// ~/.explainer-studio/jobs/, about once a second (tools/render/jobs.mjs). This pane reads them every 2 s and draws a
// bar per running job; stalled (no update for 2 min: a sleeping laptop) and failed jobs are flagged; jobs that
// finished in the last 6 h are listed below. It opens by itself when a job starts; /jobs opens it any time.
const PANE = "explainer-jobs";
const STALL_MS = 2 * 60 * 1000;
const RECENT_MS = 6 * 60 * 60 * 1000;
const jobs = atom({ plugin: "explainer-jobs", key: "jobs" } as const, [], { shape: "jobs-1" });

const eta = (sec: number | null) =>
  sec == null || !Number.isFinite(sec) || sec < 0 ? "" : sec < 60 ? `~${Math.max(1, Math.round(sec))} s left` : sec < 5940 ? `~${Math.round(sec / 60)} min left` : `~${(sec / 3600).toFixed(1)} h left`;
const bar = (pct: number, width: number) => {
  const n = Math.round((Math.max(0, Math.min(100, pct)) / 100) * width);
  return `${"█".repeat(n)}${"░".repeat(width - n)}`;
};
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
const view = (j: Job, now: number) => (j.state === "running" && now - Date.parse(j.updated) > STALL_MS ? "stalled" : j.state);

let dir: string | null = null;
let wasRunning = false;

/** Read every job file; keep running ones and those finished recently, newest first. */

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
  list.sort((a, b) => (a.state === "running") !== (b.state === "running") ? (a.state === "running" ? -1 : 1) : Date.parse(b.updated) - Date.parse(a.updated));
  await update($, jobs, () => list);
  const running = list.filter((j) => view(j, now) === "running");
  // status line: the first running job, compact
  if (running.length) {
    const j = running[0];
    $.ui.status(`${j.name}${j.percent != null ? ` ${Math.round(j.percent)} %` : ""}${j.etaSec != null ? ` · ${eta(j.etaSec)}` : ""}${running.length > 1 ? ` (+${running.length - 1})` : ""}`);
  } else $.ui.status(undefined);
  // a job just started: show the pane
  if (running.length && !wasRunning) void $.ui.open({ id: PANE, title: "Explainer jobs" });
  if (!running.length && wasRunning) $.ui.toast("Explainer Studio: job finished");
  wasRunning = running.length > 0;
}

export const register: Register = (on) => {
  on("session.start", async ($, e, next) => {
    const home = (await $.env.get("USERPROFILE")) || (await $.env.get("HOME"));
    dir = home ? `${String(home).replace(/\\/g, "/")}/.explainer-studio/jobs` : null;
    await $.command.register({ name: "jobs", description: "Show Explainer Studio's job progress pane" });
    await poll($);
    $.clock.every(2000, () => poll($));
    return next(e);
  });

  on("command.run", { command: "jobs" }, async ($) => {
    await poll($);
    await $.ui.open({ id: PANE, title: "Explainer jobs" });
    return { text: "Explainer jobs pane opened." };
  });

  on("ui.render", { component: "Pane", requestId: PANE }, async ($, e) => {
    const { Box, Text, Progress } = $.ui.resolve(e) as ReturnType<typeof $.ui.resolve> & { Progress?: any };
    const list = await read($, jobs);
    const now = Date.now();
    const width = Math.max(10, Math.min(40, (e.viewport?.columns ?? 50) - 12));
    const active = list.filter((j) => j.state === "running");
    const finished = list.filter((j) => j.state !== "running");
    return (
      <Box flexDirection="column">
        {list.length === 0 && <Text dimColor>No Explainer Studio jobs running. Renders, previews, voicing and ad renders show here.</Text>}
        {active.map((j) => {
          const v = view(j, now);
          return (
            <Box flexDirection="column" marginBottom={1}>
              <Text bold color={v === "stalled" ? "yellow" : undefined}>
                {j.name}
                {j.project ? `  · ${j.project}` : ""}
              </Text>
              {Progress ? (
                <Progress label={j.name} value={j.percent ?? undefined} max={100} color={v === "stalled" ? "yellow" : undefined} />
              ) : (
                <Text color={v === "stalled" ? "yellow" : "cyan"}>
                  {bar(j.percent ?? 0, width)} {j.percent != null ? `${Math.round(j.percent)} %` : ""}
                </Text>
              )}
              <Text dimColor>
                {[j.step, j.detail, v === "stalled" ? `stalled since ${hhmm(j.updated)} (asleep or stuck)` : eta(j.etaSec)].filter(Boolean).join(" · ")}
              </Text>
            </Box>
          );
        })}
        {finished.length > 0 && <Text dimColor>Recent</Text>}
        {finished.slice(0, 8).map((j) => (
          <Text color={j.state === "failed" ? "red" : "green"}>
            {j.state === "failed" ? "✖" : "✔"} {j.name} · {j.state} {hhmm(j.updated)}
            {j.state === "failed" && j.detail ? ` · ${j.detail}` : ""}
          </Text>
        ))}
      </Box>
    );
  });
};
