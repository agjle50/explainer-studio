"""Live job progress for the Claude app's job panel: the Python side of tools/render/jobs.mjs (same file format).

One small JSON file per job in ~/.explainer-studio/jobs/<id>.json (EXPLAINER_JOBS_DIR overrides), written atomically
and at most about once a second. With EXPLAINER_JOB set (a preview or queue job started this), it updates that job's
entry and leaves the final state to its owner. Progress is best effort: an error here never stops voicing.
"""
from __future__ import annotations

import atexit
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path


def jobs_dir() -> Path:
    return Path(os.environ.get("EXPLAINER_JOBS_DIR") or Path.home() / ".explainer-studio" / "jobs")


def _safe(s: str) -> str:
    return re.sub(r"[^\w.-]+", "_", s)[:80]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def eta_from(elapsed_s: float, fraction: float) -> float | None:
    """Seconds left from progress so far, none until 1 % done (same rule as tools/render/jobs.mjs)."""
    return elapsed_s * (1 - fraction) / fraction if 0.01 <= fraction < 1 else None


def _owner_pid() -> int:
    """The process that owns a joined job (EXPLAINER_JOB_PID); a child that ends early must not look like the job dying."""
    try:
        return int(os.environ.get("EXPLAINER_JOB_PID", "")) or os.getpid()
    except ValueError:
        return os.getpid()


class Job:
    def __init__(self, name: str, project: str | None = None):
        joined = os.environ.get("EXPLAINER_JOB")
        self.owner = not joined
        self.id = joined or f"{_safe(name)}-{int(time.time() * 1000):x}"
        self.file = jobs_dir() / f"{_safe(self.id)}.json"
        self.entry = None
        if joined:
            try:
                self.entry = json.loads(self.file.read_text(encoding="utf8"))
            except (OSError, ValueError):
                self.entry = None
        if not self.entry:
            self.entry = {"id": self.id, "name": name, "project": project, "step": None, "stepIndex": None, "steps": None,
                          "percent": None, "detail": None, "etaSec": None, "started": _now(), "updated": _now(),
                          "state": "running", "pid": _owner_pid() if joined else os.getpid()}
        self.entry["state"] = "running"
        self._last = 0.0
        self._put(True)
        if self.owner:
            os.environ["EXPLAINER_JOB"] = self.id
            os.environ["EXPLAINER_JOB_PID"] = str(os.getpid())
            atexit.register(lambda: self.entry["state"] == "running" and self.fail("ended early"))

    def _put(self, force: bool = False) -> None:
        t = time.monotonic()
        if not force and t - self._last < 0.25:  # 4 writes a second, like tools/render/jobs.mjs
            return
        self._last = t
        self.entry["updated"] = _now()
        try:
            self.file.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.file.with_name(f"{self.file.name}.{os.getpid()}.part")
            tmp.write_text(json.dumps(self.entry), encoding="utf8")
            os.replace(tmp, self.file)
        except OSError:
            pass

    def update(self, **patch) -> None:
        force = "step" in patch and patch["step"] != self.entry.get("step")
        self.entry.update(patch)
        self._put(force)

    def _finish(self, state: str, detail=None) -> None:
        if self.owner:
            self.entry.update(state=state, etaSec=None)
            if state == "done":
                self.entry["percent"] = 100
            if detail is not None:
                self.entry["detail"] = detail
        self._put(True)

    def done(self, detail=None) -> None:
        self._finish("done", detail)

    def fail(self, detail=None) -> None:
        self._finish("failed", detail)
