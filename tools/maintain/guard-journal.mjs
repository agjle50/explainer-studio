// The test guard's safety net (tools/maintain/test-guard.mjs --mutate). Before it breaks a file on purpose, the
// original goes into a journal; after the tests, the file is put back and the journal removed. A run that is killed
// hard (TerminateProcess, a closed terminal: no signal handler runs) leaves the journal behind, and the next guard run
// (es check runs one) restores the file from it, so a deliberate bug can never stay in the code.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const journalPath = () => process.env.EXPLAINER_GUARD_JOURNAL || path.join(os.homedir(), ".explainer-studio", "test-guard-restore.json");

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};

/** Record the original before mutating `file`. */
export function remember(file, content, j = journalPath()) {
  fs.mkdirSync(path.dirname(j), { recursive: true });
  fs.writeFileSync(j, JSON.stringify({ pid: process.pid, file, content }));
}

/** The file is back: drop the journal. */
export function forget(j = journalPath()) {
  fs.rmSync(j, { force: true });
}

/**
 * Put back a file a dead guard run left mutated. Returns the restored path, or null. A journal whose guard is still
 * running (another `es check` during an audit) is left alone: that run restores its own file.
 */
export function recover(j = journalPath(), isAlive = alive) {
  let rec;
  try {
    rec = JSON.parse(fs.readFileSync(j, "utf8"));
  } catch {
    return null; // none (or unreadable: nothing safe to do)
  }
  if (rec.pid !== process.pid && isAlive(rec.pid)) return null;
  let now = null;
  try {
    now = fs.readFileSync(rec.file, "utf8");
  } catch {
    /* the file is gone: write it back */
  }
  if (now !== rec.content) fs.writeFileSync(rec.file, rec.content);
  forget(j);
  return now !== rec.content ? rec.file : null;
}
