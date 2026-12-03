// es audit compares itself with the previous full audit: did a step get slower (performance), did what an agent
// has to read get bigger (usage)? ~/.explainer-studio/audit/trend.json keeps the last full run's numbers.
import fs from "node:fs";
import path from "node:path";

/**
 * Entries that grew past both limits: more than `pct` % AND more than `min` (seconds or bytes), so noise on a tiny
 * step never warns. → [{ key, before, after, pct }]
 */
export function regressions(before = {}, after = {}, { pct = 30, min = 0 } = {}) {
  const out = [];
  for (const [key, b] of Object.entries(before)) {
    const v = after[key];
    if (typeof b !== "number" || typeof v !== "number" || b <= 0) continue;
    const grew = ((v - b) / b) * 100;
    if (grew > pct && v - b > min) out.push({ key, before: b, after: v, pct: Math.round(grew) });
  }
  return out;
}

/**
 * Seconds left in an audit, from the previous full run's step times: every step that hasn't finished yet (the one
 * running included). null without a previous run, so the caller falls back to its own estimate.
 */
export function etaFrom(prevTimes, done) {
  if (!prevTimes) return null;
  const left = Object.entries(prevTimes).filter(([k, v]) => !done.has(k) && typeof v === "number");
  return left.length ? Math.round(left.reduce((t, [, v]) => t + v, 0)) : null;
}

export const trendFile = (dir) => path.join(dir, "trend.json");

export function loadTrend(dir) {
  try {
    return JSON.parse(fs.readFileSync(trendFile(dir), "utf8"));
  } catch {
    return null;
  }
}

export function saveTrend(dir, data) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(trendFile(dir), `${JSON.stringify({ ...data, at: new Date().toISOString() }, null, 2)}\n`);
}
