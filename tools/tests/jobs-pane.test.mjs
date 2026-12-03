// tools/setup/jobs-pane.mjs: setup installs the jobs pane on a fresh machine, and does nothing when it is there.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { desktopClaude, jobsPaneSteps } from "../setup/jobs-pane.mjs";

const root = "C:/explainer-studio";
const installed = "Installed plugins:\n\n  ❯ explainer-jobs@explainer-studio\n    Version: 0.10.1\n";
const known = "Configured marketplaces:\n\n  ❯ claude-plugins-official\n    Source: GitHub\n\n  ❯ explainer-studio\n    Source: Folder\n";
const other = "Configured marketplaces:\n\n  ❯ claude-plugins-official\n    Source: GitHub\n";

describe("jobs pane install", () => {
  it("adds the marketplace and installs the pane for the user on a fresh machine", () => {
    assert.deepEqual(jobsPaneSteps("No plugins installed.", other, root), [
      ["plugin", "marketplace", "add", root],
      ["plugin", "install", "explainer-jobs@explainer-studio", "--scope", "user"],
    ]);
  });
  it("doesn't add the marketplace twice", () => {
    assert.deepEqual(jobsPaneSteps("", known, root), [["plugin", "install", "explainer-jobs@explainer-studio", "--scope", "user"]]);
  });
  it("does nothing when the pane is installed", () => {
    assert.deepEqual(jobsPaneSteps(installed, known, root), []);
  });
});

describe("the desktop app's Claude Code", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "cc-"));
  after(() => fs.rmSync(base, { recursive: true, force: true }));
  const exe = (v, build) => {
    const d = path.join(base, "Claude-Data", "claude_abc", "claude-code", v, build);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "claude.exe"), "");
    return path.join(d, "claude.exe");
  };
  it("is found, newest version first (2.1.10 is newer than 2.1.9)", () => {
    assert.equal(desktopClaude(base), null);
    exe("2.1.9", "a1");
    const newest = exe("2.1.10", "b2");
    assert.equal(desktopClaude(base), newest);
  });
  it("is null without the app", () => {
    assert.equal(desktopClaude(path.join(base, "nothing")), null);
    assert.equal(desktopClaude(""), null); // no LOCALAPPDATA (macOS, Linux)
  });
});
