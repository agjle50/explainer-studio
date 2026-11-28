"""
Automatic re-takes for misheard sentences (no human or Claude in the loop).

  audio/.venv/Scripts/python.exe audio/revoice.py <script.md> --out <tts-out-dir> --profile <voice.json> [--tries 3] [--threshold 0.82]

Loop: voice (tts.py, cached) → word check (words.py: per-sentence recognition score) → every sentence scoring below
the threshold gets a new take (takes.json: same text, different seed) → repeat, up to --tries extra takes per
sentence. At the end each sentence keeps the take the recogniser understood best (scores kept in
takes-scores.json), the narration is re-assembled from the cache and checked once more.
Only flagged sentences are re-voiced; everything else is reused from the cache.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.stdout.reconfigure(encoding="utf-8")


def run(args: list[str]) -> None:
    subprocess.run([sys.executable, *args], check=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("script", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--profile", type=Path, required=True)
    ap.add_argument("--tries", type=int, default=3)
    ap.add_argument("--threshold", type=float, default=0.82)
    a = ap.parse_args()
    takes_p = a.out / "takes.json"
    hist_p = a.out / "takes-scores.json"
    takes: dict[str, int] = json.loads(takes_p.read_text(encoding="utf8")) if takes_p.exists() else {}
    hist: dict[str, dict[str, float]] = json.loads(hist_p.read_text(encoding="utf8")) if hist_p.exists() else {}

    def voice_and_check() -> list[dict]:
        run([str(HERE / "tts.py"), str(a.script), "--out", str(a.out), "--profile", str(a.profile)])
        run([str(HERE / "words.py"), str(a.out), "--threshold", str(a.threshold)])
        vc = json.loads((a.out / "voice-check.json").read_text(encoding="utf8"))["sentences"]
        for s in vc:  # remember how well each take of each sentence was understood
            hist.setdefault(s["text"], {})[str(takes.get(s["text"], 0))] = s["score"]
        hist_p.write_text(json.dumps(hist, indent=1), encoding="utf8")
        return vc

    vc = voice_and_check()
    for attempt in range(1, a.tries + 1):
        flagged = [s for s in vc if s["score"] < a.threshold and len(hist.get(s["text"], {})) <= a.tries]
        if not flagged:
            break
        print(f"▶ re-take round {attempt}: {len(flagged)} sentence(s) below {a.threshold}")
        for s in flagged:
            takes[s["text"]] = max(int(k) for k in hist[s["text"]]) + 1
        takes_p.write_text(json.dumps(takes, indent=1), encoding="utf8")
        vc = voice_and_check()

    # keep the best take of every sentence that had more than one
    changed = False
    for text, sc in hist.items():
        best = int(max(sc, key=lambda k: sc[k]))
        if len(sc) > 1 and takes.get(text, 0) != best:
            takes[text] = best
            changed = True
    takes_p.write_text(json.dumps(takes, indent=1), encoding="utf8")
    if changed:
        vc = voice_and_check()
    bad = [s for s in vc if s["score"] < a.threshold]
    print(f"✔ revoice done · {len(bad)} sentence(s) still below {a.threshold}" + (" (listen to them: voice-check.md)" if bad else ""))


if __name__ == "__main__":
    main()
