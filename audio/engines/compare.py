"""
Whisper check of engine auditions: transcribe each wav and compare with the source text.
Run with the main audio venv (it has faster-whisper):
  audio/.venv/Scripts/python.exe audio/engines/compare.py <text.txt> <wav> [<wav> ...]
"""

import difflib
import re
import sys
from pathlib import Path

import soundfile as sf
import soxr

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench import paragraphs  # noqa: E402

NUM = set("zero oh one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand and dot point".split())


def words(t):
    return [w for w in re.findall(r"[a-z]+(?:'[a-z]+)?", t.lower().replace("-", " ")) if w not in NUM]


def main():
    from faster_whisper import WhisperModel

    text = " ".join(paragraphs(Path(sys.argv[1])))
    m = WhisperModel("small.en", device="cpu", compute_type="int8")
    for wav in sys.argv[2:]:
        a, sr = sf.read(wav, dtype="float32", always_2d=True)
        a = soxr.resample(a.mean(axis=1), sr, 16000)
        segs, _ = m.transcribe(a, beam_size=5)
        heard = " ".join(s.text for s in segs)
        r = difflib.SequenceMatcher(None, words(text), words(heard)).ratio()
        print(f"{Path(wav).name}: similarity {r:.3f}")


if __name__ == "__main__":
    main()
