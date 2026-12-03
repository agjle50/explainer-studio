"""
Motion checker for ad pages (es ad-lint): the motion-design rules as measurements, so an agent that sees stills can
check playback.

  python lint_motion.py page.html [--gpu] [--fps 12]      render a fast low-res pass, then check it
  python lint_motion.py video.mp4                          check a rendered video

Checks (each with the times it happens):
  ✖ still      0.4 s or more with nothing moving (rule: something is always moving; a slow push is enough)
  ✖ dissolve   frames that are a see-through blend of the shot before and after (rule: transform, never dissolve)
  ✖ fade       a dip through black or white between shots
  ✖ cut        a hard cut: one frame to a different picture with nothing carrying the eye
  ⚠ centre     the motion sits away from the centre crosshair for a while (rule: keep the action dead centre)
Exit 1 if anything is ✖. Needs ffmpeg and numpy; the page render uses scripts/render.mjs.
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

W, H = 240, 136  # analysis size: plenty for motion, fast


def frames_of(video: Path) -> tuple[np.ndarray, float]:
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate", "-of", "json", str(video)],
        capture_output=True,
        text=True,
        check=True,
    )
    num, den = json.loads(probe.stdout)["streams"][0]["avg_frame_rate"].split("/")
    fps = float(num) / float(den or 1)
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(video), "-vf", f"scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        capture_output=True,
        check=True,
    ).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32), fps


def _runs(mask: np.ndarray, min_len: int) -> list[tuple[int, int]]:
    out, start = [], None
    for i, m in enumerate(list(mask) + [False]):
        if m and start is None:
            start = i
        elif not m and start is not None:
            if i - start >= min_len:
                out.append((start, i))
            start = None
    return out


def analyze(f: np.ndarray, fps: float, still_sec: float = 0.4) -> list[dict]:
    """f: (n, h, w) grey frames 0..255. Returns findings [{kind, start, end, level, note}]."""
    n = len(f)
    found = []
    if n < 3:
        return found
    d = np.abs(np.diff(f, axis=0))  # (n-1, h, w)
    motion = d.mean(axis=(1, 2))  # per step
    # ---- stillness: how far edges move per frame (pixel change / edge contrast), so a slow push on a nearly empty
    # end card still counts as moving (~0.04 px/frame) while a frozen frame reads ~0
    edges = np.array([(np.abs(np.diff(x, axis=0)).mean() + np.abs(np.diff(x, axis=1)).mean()) / 2 for x in f[1:]])
    shift = motion / np.maximum(edges, 0.05)
    still = _runs((shift < 0.01) & (motion < 0.12), max(2, int(round(still_sec * fps))))
    for a, b in still:
        found.append({"kind": "still", "level": "✖", "start": a / fps, "end": (b + 1) / fps, "note": "nothing moves: add a slow push or drift"})
    # ---- cuts: ONE step changes most of the picture, the steps either side are quiet. A grow-to-fill or a morph ramps
    # up and down over several frames instead (5 → 26 → 113 → 57 → 1), so it isn't a cut.
    for i in range(1, n - 2):
        if motion[i] > 28 and max(motion[i - 1], motion[i + 1]) < 0.15 * motion[i]:
            changed = (d[i] > 30).mean()
            if changed > 0.5:
                found.append({"kind": "cut", "level": "✖", "start": i / fps, "end": (i + 1) / fps, "note": f"hard cut ({changed:.0%} of the frame jumps): transform into the next shot"})
    # ---- dissolve / fade: frame t is a least-squares blend a*A + (1-a)*B of frames k before and after
    k = max(2, int(round(0.2 * fps)))
    k2 = max(k, int(round(0.5 * fps)))  # a dip is judged against the shots either side, past the fade itself
    blend = np.zeros(n, bool)
    dips = []
    for t in range(k, n - k):
        A, B, X = f[t - k], f[t + k], f[t]
        D = A - B
        span = np.abs(D).mean()
        if span < 12:  # A and B nearly the same picture: nothing to dissolve between
            continue
        a = float(np.sum((X - B) * D) / np.sum(D * D))
        res = np.abs(X - (a * A + (1 - a) * B)).mean() / span
        if 0.2 < a < 0.8 and res < 0.12:
            blend[t] = True
    for t in range(k2, n - k2):  # fade through black/white: far darker/brighter than the shots either side
        mx, ma, mb = f[t].mean(), f[t - k2].mean(), f[t + k2].mean()
        if (mx < 12 and min(ma, mb) > 30) or (mx > 243 and max(ma, mb) < 225):
            dips.append(t)
    blend[[t for t in range(n) if any(abs(t - d) <= k2 for d in dips)]] = False  # a fade is reported as a fade
    for a, b in _runs(blend, 2):
        found.append({"kind": "dissolve", "level": "✖", "start": a / fps, "end": b / fps, "note": "cross dissolve: one shot shows through the other; morph a shape into the next shot instead"})
    for a, b in _runs(np.isin(np.arange(n), dips), 1):
        found.append({"kind": "fade", "level": "✖", "start": a / fps, "end": b / fps, "note": "dip through black/white between shots: transform instead"})
    # ---- centre: where the motion is (energy-weighted), judged over half-second windows (a pause in one frame
    # doesn't reset it)
    ys, xs = np.mgrid[0 : f.shape[1], 0 : f.shape[2]]
    win = max(2, int(round(0.5 * fps)))
    E = d.sum(axis=(1, 2))
    EX = (d * xs).sum(axis=(1, 2))
    EY = (d * ys).sum(axis=(1, 2))
    box = np.ones(win)
    Ew, EXw, EYw = (np.convolve(v, box, "valid") for v in (E, EX, EY))
    moving = np.convolve(motion, box, "valid") / win > 0.1
    cx = EXw / np.maximum(Ew, 1e-9) / (f.shape[2] - 1)
    cy = EYw / np.maximum(Ew, 1e-9) / (f.shape[1] - 1)
    off = moving & (np.hypot((cx - 0.5) * 2, (cy - 0.5) * 2) > 0.45)
    for a, b in _runs(off, 1):
        found.append({"kind": "centre", "level": "⚠", "start": a / fps, "end": (b + win) / fps, "note": "the motion is away from the centre: keep the subject on the crosshair"})
    return sorted(found, key=lambda x: x["start"])


def main(argv=None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", type=Path)
    ap.add_argument("--gpu", action="store_true")
    ap.add_argument("--fps", type=int, default=12)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    if not a.input.exists():
        print(f"✖ not found: {a.input}")
        return 2
    tmp = None
    video = a.input
    if a.input.suffix.lower() in (".html", ".htm"):
        tmp = Path(tempfile.mkdtemp(prefix="ad-lint-"))
        video = tmp / "lint.mp4"
        cmd = ["node", str(Path(__file__).with_name("render.mjs")), "video", str(a.input), str(video), "--fps", str(a.fps), "--scale", "0.25"]
        r = subprocess.run(cmd + (["--gpu"] if a.gpu else []), capture_output=True, text=True)
        if r.returncode != 0 or not video.exists():
            print(f"✖ couldn't render {a.input.name} for checking:\n{(r.stdout + r.stderr)[-800:]}")
            return 2
    try:
        f, fps = frames_of(video)
        found = analyze(f, fps)
    finally:
        if tmp:
            shutil.rmtree(tmp, ignore_errors=True)
    if a.json:
        print(json.dumps({"seconds": round(len(f) / fps, 2), "findings": found}))
    else:
        for x in found:
            print(f"{x['level']} {x['kind']:<8} {x['start']:.2f}–{x['end']:.2f}s  {x['note']}")
        bad = sum(x["level"] == "✖" for x in found)
        warn = len(found) - bad
        print(("✖" if bad else "✔") + f" motion: {len(f) / fps:.1f}s checked · {bad} problem(s), {warn} warning(s)")
    return 1 if any(x["level"] == "✖" for x in found) else 0


if __name__ == "__main__":
    sys.exit(main())
