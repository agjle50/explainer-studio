"""Audition reel of the studio's sound kit, for the user to listen to (Claude can't hear).

  python audio/sound_reel.py --out <file.mp3> [--per 4] [--bed-seconds 7]

Plays every ambience bed (with its name spoken first), then `--per` sounds from each library category and the house
sounds, each announced. Stereo 48 kHz, ends as MP3 (via ffmpeg) so it's phone-friendly.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
SR = 48000


def say(text: str) -> np.ndarray:
    import tts  # noqa: E402

    x, sr = tts.kokoro().create(text, voice="am_michael", speed=1.0, lang="en-us")
    x = np.interp(np.arange(0, len(x), sr / SR), np.arange(len(x)), x)
    return np.stack([x, x], axis=1) * 0.6


def load(path: Path, seconds: float | None = None) -> np.ndarray:
    x, sr = sf.read(path, always_2d=True)
    if sr != SR:
        x = np.stack([np.interp(np.arange(0, len(x), sr / SR), np.arange(len(x)), x[:, c]) for c in range(x.shape[1])], axis=1)
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    if seconds:
        x = x[: int(seconds * SR)]
        f = np.minimum(1, np.minimum(np.arange(len(x)), np.arange(len(x))[::-1]) / (0.6 * SR))[:, None]
        x = x * f
    return x


def gap(s: float) -> np.ndarray:
    return np.zeros((int(s * SR), 2))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--per", type=int, default=4)
    ap.add_argument("--bed-seconds", type=float, default=7)
    a = ap.parse_args()
    parts = [say("Explainer studio sound kit. First, the ambience beds."), gap(0.6)]
    for bed in sorted((ROOT / "assets" / "sfx" / "ambience").glob("*.wav")):
        parts += [say(bed.stem.replace("-", " ")), gap(0.3), load(bed, a.bed_seconds), gap(0.7)]
    lib = json.loads((ROOT / "assets" / "sfx" / "lib" / "index.json").read_text("utf8"))
    cats: dict[str, list[str]] = {}
    for e in lib:
        cats.setdefault(e["category"], []).append(e["name"])
    parts += [say("Now the sound library, a few from each category."), gap(0.6)]
    for c, names in cats.items():
        step = max(1, len(names) // a.per)
        parts += [say(c.replace("-", " ")), gap(0.3)]
        for n in names[::step][: a.per]:
            parts += [load(ROOT / "assets" / "sfx" / f"{n}.wav") * 0.7, gap(0.45)]
        parts.append(gap(0.5))
    parts += [say("And the house sounds."), gap(0.4)]
    for f in sorted((ROOT / "assets" / "sfx").glob("*.wav")):
        parts += [say(f.stem.replace("-", " ")), gap(0.2), load(f) * 0.7, gap(0.6)]
    x = np.clip(np.concatenate(parts), -0.98, 0.98).astype(np.float32)
    wav = a.out.with_suffix(".wav")
    sf.write(wav, x, SR)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-b:a", "160k", str(a.out)], check=True)
    wav.unlink()
    print(f"✔ {a.out} ({len(x) / SR / 60:.1f} min)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
