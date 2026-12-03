// Reviewed security exceptions: an accepted advisory is accepted only while its reason still holds.
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { judge, loadExceptions, lockPins } from "../maintain/exceptions.mjs";

const LOCK = "audio/engines/x/requirements.lock";
const lockText = "transformers==4.57.3\nqwen-tts==0.1.1\nPillow==13.0.0\n";
const ex = (over = {}) => ({
  lock: LOCK,
  package: "transformers",
  version: "4.57.3",
  ids: ["PYSEC-1"],
  watch: [{ package: "qwen-tts", version: "0.1.1" }],
  reviewed: "2026-12-01",
  ...over,
});
const audit = (vulns, name = "transformers", version = "4.57.3") => ({ dependencies: [{ name, version, vulns }] });
const v1 = { id: "PYSEC-1", aliases: ["CVE-1"], fix_versions: ["5.0.0"] };
const today = new Date("2026-12-03");

describe("security exceptions", () => {
  it("accepts a listed advisory, by id or by alias, and counts a repeated id once", () => {
    const j = judge(LOCK, lockText, audit([v1, { ...v1, fix_versions: ["5.3.0"] }]), [ex()], {}, today);
    assert.equal(j.accepted.length, 1);
    assert.equal(j.open.length, 0);
    const byAlias = judge(LOCK, lockText, audit([{ id: "GHSA-9", aliases: ["PYSEC-1"] }]), [ex()], {}, today);
    assert.equal(byAlias.accepted.length, 1);
  });
  it("an advisory not on the list stays open", () => {
    const j = judge(LOCK, lockText, audit([v1, { id: "PYSEC-2", aliases: [] }]), [ex()], {}, today);
    assert.deepEqual(
      j.open.map((v) => v.id),
      ["PYSEC-2"],
    );
  });
  it("applies only to its own lockfile and its exact version", () => {
    assert.equal(judge("other.lock", lockText, audit([v1]), [ex()], {}, today).open.length, 1);
    const newer = judge(LOCK, lockText.replace("4.57.3", "4.58.0"), audit([v1], "transformers", "4.58.0"), [ex()], {}, today);
    assert.equal(newer.open.length, 1);
    assert.match(newer.expired[0], /4\.58\.0 in the lock/);
  });
  it("expires when the watched package changes or a newer release is out", () => {
    const changed = judge(LOCK, lockText.replace("qwen-tts==0.1.1", "qwen-tts==0.2.0"), audit([v1]), [ex()], {}, today);
    assert.equal(changed.open.length, 1);
    const released = judge(LOCK, lockText, audit([v1]), [ex()], { "qwen-tts": "0.1.2" }, today);
    assert.equal(released.open.length, 1);
    assert.match(released.expired[0], /0\.1\.2 is out/);
    assert.equal(judge(LOCK, lockText, audit([v1]), [ex()], { "qwen-tts": "0.1.1" }, today).open.length, 0);
  });
  it("expires when the review is too old", () => {
    const old = judge(LOCK, lockText, audit([v1]), [ex({ reviewed: "2026-08-01" })], {}, today);
    assert.equal(old.open.length, 1);
    assert.match(old.expired[0], /review it again/);
    assert.equal(judge(LOCK, lockText, audit([v1]), [ex({ reviewed: "not a date" })], {}, today).open.length, 1);
  });
  it("reads lock pins with normalised names", () => {
    assert.equal(lockPins("Qwen_TTS==0.1.1\n# c\n").get("qwen-tts"), "0.1.1");
  });
  it("the real exceptions file parses and every entry has a reason, ids, a review date and the user's agreement", () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
    const all = loadExceptions(path.join(root, "tools", "maintain", "security-exceptions.json"));
    for (const e of all) {
      assert.ok(e.reason && e.ids?.length && e.reviewed && e.agreed && e.lock && e.version, JSON.stringify(e).slice(0, 80));
      for (const id of e.ids) assert.ok(e.why?.[id], `no reason for ${id}`);
    }
  });
});
