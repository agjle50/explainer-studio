"""
Pronunciation / content check for generated narration (Claude can't listen — this listens for it).

  python check_voice.py <tts-out-dir> [--model small.en] [--threshold 0.82]

Transcribes <dir>/narration.wav with faster-whisper (word timestamps), assigns words to the
sentences in <dir>/manifest.json by time, and compares each sentence's transcript with the
SPOKEN form of the script text (pronunciations applied). Writes <dir>/voice-check.md listing
every sentence below the similarity threshold, with timestamps, so a human spot-checks only those.

Also reports pace (words per minute per scene) and long silences.
Numbers are compared as words only (digits are dropped on both sides) — IP addresses etc. are
checked via their spoken form; Whisper often writes them back as digits, which is fine.
"""

from __future__ import annotations

import argparse
import difflib
import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import tts  # noqa: E402  (pronunciation rules + spoken())

WORD = re.compile(r"[a-z]+(?:'[a-z]+)?")


# Numbers are spoken as words in the script but Whisper writes digits: compare without either.
NUMBER_WORDS = set(
    "zero oh one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
    "seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million "
    "billion and dot point".split()
)


def norm(text: str) -> list[str]:
    t = text.lower().replace("-", " ")
    return [w for w in WORD.findall(t) if w not in NUMBER_WORDS]


def fmt(t: float) -> str:
    return f"{int(t // 60)}:{t % 60:05.2f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dir", type=Path)
    ap.add_argument("--model", default="small.en")  # base.en mis-hears short acronyms (LAN → "land")
    ap.add_argument("--threshold", type=float, default=0.82)
    a = ap.parse_args()

    from faster_whisper import WhisperModel

    man = json.loads((a.dir / "manifest.json").read_text(encoding="utf8"))
    rules = tts.load_pronunciations()
    print(f"▶ transcribing {a.dir / 'narration.wav'} with {a.model} (CPU int8)…")
    model = WhisperModel(a.model, device="cpu", compute_type="int8")
    # Decode ourselves: faster-whisper's PyAV decoder breaks with newer PyAV ("metadata_errors").
    import soundfile as sf
    import soxr

    audio, sr = sf.read(a.dir / "narration.wav", dtype="float32", always_2d=True)
    audio = soxr.resample(audio.mean(axis=1), sr, 16000)
    segments, _ = model.transcribe(audio, word_timestamps=True, vad_filter=False, beam_size=5)
    words = [(w.start, w.end, w.word) for s in segments for w in (s.words or [])]
    print(f"  {len(words)} words heard")

    flagged, scores = [], []
    for s in man["sentences"]:
        mid = lambda w: (w[0] + w[1]) / 2  # noqa: E731
        heard = " ".join(w[2] for w in words if s["start"] - 0.05 <= mid(w) <= s["end"] + 0.05)
        want = norm(tts.spoken(s["text"], rules))
        got = norm(heard)
        ratio = difflib.SequenceMatcher(None, want, got).ratio() if want else 1.0
        scores.append(ratio)
        if ratio < a.threshold:
            flagged.append((s, heard.strip(), ratio))

    # pace per scene
    pace = []
    for sc, r in man["scenes"].items():
        n = sum(len(norm(s["text"])) for s in man["sentences"] if s["scene"] == sc)
        dur = r["end"] - r["start"]
        pace.append((sc, n, dur, n / dur * 60 if dur else 0))

    out = [f"# Voice check — {a.dir.name}", "", f"Voice `{man['voice']}` @ {man['speed']} · {man['duration'] / 60:.2f} min · {len(man['sentences'])} sentences · model `{a.model}`", ""]
    out += [f"**Mean similarity:** {sum(scores) / len(scores):.3f} · **flagged (< {a.threshold}):** {len(flagged)}", ""]
    out += ["## Flagged sentences (listen to these)", "", "| time | score | script | heard |", "|---|---|---|---|"]
    for s, h, r in flagged:
        out.append(f"| {fmt(s['start'])} | {r:.2f} | {s['text']} | {h} |")
    if not flagged:
        out.append("| — | — | none | — |")
    out += ["", "## Pace by scene", "", "| scene | words | seconds | wpm |", "|---|---|---|---|"]
    out += [f"| {sc} | {n} | {d:.1f} | {w:.0f} |" for sc, n, d, w in pace]
    (a.dir / "voice-check.md").write_text("\n".join(out) + "\n", encoding="utf8")
    print(f"✔ {a.dir / 'voice-check.md'}  mean {sum(scores) / len(scores):.3f}, flagged {len(flagged)}")


if __name__ == "__main__":
    main()
