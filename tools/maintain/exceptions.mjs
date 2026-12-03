// Reviewed security exceptions (tools/maintain/security-exceptions.json): a known advisory the user agreed to accept,
// with the reason it can't reach us. es audit shows an accepted advisory as a warning, never as clean, and treats it as
// open again (a failure) the moment its reason may no longer hold:
//   - the package's version in the lockfile changed (the exception names one exact version),
//   - a watched package changed in the lockfile, or a newer release of it is out (the fix may now be possible),
//   - the review is older than maxDays (default 90): someone has to look again.
// Pure functions; the audit does the reading, the network and the printing.
import fs from "node:fs";

export const DEFAULT_MAX_DAYS = 90;

export function loadExceptions(file) {
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, "utf8")).exceptions ?? [];
}

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[-_.]+/g, "-");

// "name==1.2.3" lines → Map(normalised name → version)
export function lockPins(text) {
  const m = new Map();
  for (const l of String(text).split(/\r?\n/)) {
    const x = /^([A-Za-z0-9_.-]+)==([^\s;#]+)/.exec(l.trim());
    if (x) m.set(norm(x[1]), x[2]);
  }
  return m;
}

// why an exception no longer applies, or null while it still does
export function expiredWhy(e, pins, latest = {}, today = new Date()) {
  const have = pins.get(norm(e.package));
  if (have !== e.version) return `${e.package} is ${have ?? "gone"} in the lock, the exception covers ${e.version}: re-check`;
  for (const w of e.watch ?? []) {
    const v = pins.get(norm(w.package));
    if (v !== w.version) return `${w.package} is ${v ?? "gone"} in the lock (exception written for ${w.version}): re-check`;
    const l = latest[norm(w.package)];
    if (l && l !== w.version) return `${w.package} ${l} is out (exception written for ${w.version}): try it, then remove or renew the exception`;
  }
  const days = (today - new Date(e.reviewed)) / 864e5;
  if (!(days <= (e.maxDays ?? DEFAULT_MAX_DAYS))) return `reviewed ${e.reviewed}, over ${e.maxDays ?? DEFAULT_MAX_DAYS} days ago: review it again`;
  return null;
}

// pip-audit JSON for one lockfile → { open, accepted, expired }; each advisory counted once (by id), aliases matched
export function judge(lock, lockText, audit, exceptions, latest = {}, today = new Date()) {
  const pins = lockPins(lockText);
  const mine = exceptions.filter((e) => e.lock === lock);
  const expired = [];
  const live = mine.filter((e) => {
    const why = expiredWhy(e, pins, latest, today);
    if (why) expired.push(why);
    return !why;
  });
  const open = new Map();
  const accepted = new Map();
  for (const d of audit.dependencies ?? [])
    for (const v of d.vulns ?? []) {
      const ids = [v.id, ...(v.aliases ?? [])];
      const ok = live.some((e) => norm(e.package) === norm(d.name) && e.version === d.version && ids.some((i) => (e.ids ?? []).includes(i)));
      (ok ? accepted : open).set(v.id, { package: d.name, version: d.version, id: v.id, fix: v.fix_versions ?? [] });
    }
  return { open: [...open.values()], accepted: [...accepted.values()], expired };
}
