"""
Word-level timings + fast pronunciation check for a voiced video (NVIDIA Parakeet TDT 0.6B via sherpa-onnx, CPU).

  audio/.venv/Scripts/python.exe audio/words.py <tts-out-dir> [--threshold 0.82]

Reads <dir>/narration.wav + manifest.json (from tts.py). Each sentence's audio slice is recognised on its
own (robust for long narrations), its words are matched to the script words (spelling from the script,
timing from the audio) and written back into manifest.json as sentences[i].words = [{"w","s","e"}]
(seconds, absolute). Also writes <dir>/words.json (flat list), rebuilds <dir>/narration.srt with word-exact
timing (audio/subs.py rules) and <dir>/voice-check.md (sentences whose
transcript doesn't match the spoken text — the same report check_voice.py makes, ~10x faster).

Adapted from claude-animation-skills kit/words.py (MIT, Artem Novitckii): recogniser setup and the
script-respelling idea; per-sentence slicing, manifest integration and the check report are ours.
"""

from __future__ import annotations

import argparse
import difflib
import glob
import json
import re
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import soxr

sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import tts  # noqa: E402  (pronunciations → spoken form)
import subs  # noqa: E402  (SRT rebuilt from word timings)

SR = 16000
NUM = set(
    "zero oh one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen "
    "eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion and dot point".split()
)


def recognizer():
    import sherpa_onnx

    d = glob.glob(str(HERE / "models" / "sherpa-onnx-nemo-parakeet*"))
    if not d:
        sys.exit("Parakeet model missing: run  node tools/setup/setup.mjs  (it downloads audio/models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8)")
    d = d[0]
    return sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=f"{d}/encoder.int8.onnx", decoder=f"{d}/decoder.int8.onnx", joiner=f"{d}/joiner.int8.onnx",
        tokens=f"{d}/tokens.txt", model_type="nemo_transducer", num_threads=4,
    )


def recognise(rec, a: np.ndarray) -> list[list]:
    """[[word, start_seconds], ...] as heard in this slice."""
    s = rec.create_stream()
    s.accept_waveform(SR, a)
    rec.decode_stream(s)
    r = s.result
    words: list[list] = []
    for tok, ts in zip(r.tokens, r.timestamps):
        if tok.startswith((" ", "▁")) or not words:
            words.append([tok.strip(" ▁"), float(ts)])
        else:
            words[-1][0] += tok
    return [w for w in words if w[0]]


norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())  # noqa: E731


def follow_script(heard: list[list], script_words: list[str], dur: float) -> list[float]:
    """start time for every script word: matched words take the heard time, the rest are interpolated."""
    sm = difflib.SequenceMatcher(a=[norm(w) for w in script_words], b=[norm(w[0]) for w in heard], autojunk=False)
    start: list[float | None] = [None] * len(script_words)
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            start[blk.a + k] = heard[blk.b + k][1]
    n = len(script_words)
    for i in range(n):
        if start[i] is None:
            lo = next((j for j in range(i - 1, -1, -1) if start[j] is not None), None)
            hi = next((j for j in range(i + 1, n) if start[j] is not None), None)
            lo_t = start[lo] if lo is not None else 0.0
            hi_t = start[hi] if hi is not None else dur
            lo_i = lo if lo is not None else -1
            hi_i = hi if hi is not None else n
            start[i] = lo_t + (hi_t - lo_t) * (i - lo_i) / (hi_i - lo_i)
    return [float(x) for x in start]


def words_only(t: str) -> list[str]:
    return [w for w in re.findall(r"[a-z]+(?:'[a-z]+)?", t.lower().replace("-", " ")) if w not in NUM]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dir", type=Path)
    ap.add_argument("--threshold", type=float, default=0.82)
    a = ap.parse_args()
    man_p = a.dir / "manifest.json"
    man = json.loads(man_p.read_text(encoding="utf8"))
    audio, sr = sf.read(a.dir / "narration.wav", dtype="float32", always_2d=True)
    audio = soxr.resample(audio.mean(axis=1), sr, SR)
    rules = tts.load_pronunciations()
    rec = recognizer()
    t0 = time.time()
    flat, flagged, scores = [], [], []
    for k, s in enumerate(man["sentences"]):
        a0, a1 = max(0.0, s["start"] - 0.05), s["end"] + 0.08
        seg = audio[int(a0 * SR) : int(a1 * SR)]
        heard = recognise(rec, seg)
        sw = s["text"].split()
        starts = follow_script(heard, sw, a1 - a0)
        ws = []
        for i, w in enumerate(sw):
            st = round(a0 + starts[i], 3)
            en = round(a0 + (starts[i + 1] if i + 1 < len(sw) else (a1 - a0)), 3)
            ws.append({"w": w, "s": st, "e": round(min(en, st + 1.2), 3)})
        s["words"] = ws
        flat.extend(ws)
        ratio = difflib.SequenceMatcher(None, words_only(tts.spoken(s["text"], rules)), words_only(" ".join(h[0] for h in heard))).ratio()
        scores.append(ratio)
        if ratio < a.threshold:
            flagged.append((s, " ".join(h[0] for h in heard), ratio))
        if k % 25 == 0:
            print(f"\r  {k + 1}/{len(man['sentences'])} sentences", end="", flush=True)
    print()
    man_p.write_text(json.dumps(man, indent=2), encoding="utf8")
    (a.dir / "words.json").write_text(json.dumps(flat), encoding="utf8")
    srt = subs.build(man["sentences"])
    (a.dir / "narration.srt").write_text(srt, encoding="utf8")
    sub_issues = subs.lint(srt)
    fmt = lambda t: f"{int(t // 60)}:{t % 60:05.2f}"  # noqa: E731
    out = [f"# Voice check (Parakeet) — {a.dir.name}", "", f"mean similarity {sum(scores) / len(scores):.3f} · flagged (< {a.threshold}): {len(flagged)}", "",
           "| time | score | script | heard |", "|---|---|---|---|"]
    out += [f"| {fmt(s['start'])} | {r:.2f} | {s['text']} | {h} |" for s, h, r in flagged] or ["| — | — | none | — |"]
    (a.dir / "voice-check.md").write_text("\n".join(out) + "\n", encoding="utf8")
    # machine-readable twin for audio/revoice.py (automatic re-takes of misheard sentences)
    vc = {"threshold": a.threshold, "sentences": [{"text": s["text"], "score": round(r, 3)} for s, r in zip(man["sentences"], scores)]}
    (a.dir / "voice-check.json").write_text(json.dumps(vc, indent=1), encoding="utf8")
    print(f"✔ {len(flat)} word timings → manifest.json + words.json + narration.srt ({srt.count(' --> ')} word-timed cues{', ' + str(len(sub_issues)) + ' rule warnings' if sub_issues else ''}) · voice-check.md: mean {sum(scores) / len(scores):.3f}, flagged {len(flagged)} · {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
