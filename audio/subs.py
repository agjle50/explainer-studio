"""
Subtitles (SRT) that follow broadcast rules (docs/guide/CRAFT.md §11):
  ≤ 42 characters per line, ≤ 2 lines per cue, ≤ 20 characters per second (spaces + punctuation count),
  ≥ 5/6 s on screen (20 frames @ 24 fps), ≤ 7 s, ≥ 2 frames between cues, lines broken at grammar
  boundaries (after punctuation, before conjunctions/prepositions), never mid-phrase if avoidable.

Timing comes from word timings (manifest sentences[i].words from audio/words.py) when present, otherwise
from the sentence span, split in proportion to characters.

  python subs.py <tts-out-dir> [--fps 24]      → rewrites <dir>/narration.srt from manifest.json
  import subs; subs.build(manifest_sentences, fps) → SRT text   (used by tts.py and words.py)
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

MAX_LINE = 42
MAX_LINES = 2
MAX_CPS = 20.0
MIN_DUR = 5 / 6
MAX_DUR = 7.0
# words a line should not END with (break before them instead)
WEAK_END = set("a an the and or but nor so of to in on at by for with from into onto over under than as if that which who whose your our its their this these those is are was were be".split())


def fmt(t: float) -> str:
    ms = max(0, int(round(t * 1000)))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def _words_of(sentence: dict) -> list[dict]:
    """[{w, s, e}] — real word timings, or synthetic ones spread over the sentence by character count."""
    if sentence.get("words"):
        return [dict(w) for w in sentence["words"]]
    toks = sentence["text"].split()
    total = sum(len(t) + 1 for t in toks) or 1
    span = sentence["end"] - sentence["start"]
    out, t = [], sentence["start"]
    for tok in toks:
        d = span * (len(tok) + 1) / total
        out.append({"w": tok, "s": t, "e": t + d})
        t += d
    return out


def _break_score(words: list[dict], i: int) -> float:
    """How good it is to end a chunk after words[i] (higher = better)."""
    w = words[i]["w"]
    nxt = words[i + 1]["w"] if i + 1 < len(words) else ""
    score = 0.0
    if re.search(r"[.!?]$", w):
        score += 4
    elif re.search(r"[,;:—–)]$", w):
        score += 2.5
    if re.sub(r"\W", "", w.lower()) in WEAK_END and not re.search(r"[,;:.!?]$", w):
        score -= 3
    if nxt and re.sub(r"\W", "", nxt.lower()) in {"and", "but", "or", "so", "because", "which", "that", "when", "while", "where"}:
        score += 1.5
    if nxt and i + 1 < len(words) and words[i + 1]["s"] - words[i]["e"] > 0.25:  # a real pause in the voice
        score += 2
    return score


def _lines(text_words: list[str]) -> list[str] | None:
    """Split words into ≤ 2 lines of ≤ 42 chars, balanced, at the best grammar break. None if impossible."""
    text = " ".join(text_words)
    if len(text) <= MAX_LINE:
        return [text]
    best, best_cost = None, 1e9
    for k in range(1, len(text_words)):
        a, b = " ".join(text_words[:k]), " ".join(text_words[k:])
        if len(a) > MAX_LINE or len(b) > MAX_LINE:
            continue
        cost = abs(len(a) - len(b)) * 0.15
        last = re.sub(r"\W", "", text_words[k - 1].lower())
        punct = re.search(r"[,;:.!?]$", text_words[k - 1])
        if last in WEAK_END and not punct:  # "…watch this," IS a natural break; "…watch the" is not
            cost += 6
        if punct:
            cost -= 4
        if cost < best_cost:
            best, best_cost = [a, b], cost
    return best


def _chunks(words: list[dict]) -> list[list[dict]]:
    """Greedy-with-lookahead grouping of one sentence's words into cues that fit 2×42 and the cps limit."""
    out, i = [], 0
    while i < len(words):
        best_j, best_score = None, -1e9
        for j in range(i, len(words)):
            group = words[i : j + 1]
            if _lines([w["w"] for w in group]) is None:
                break
            chars = len(" ".join(w["w"] for w in group))
            dur = max(group[-1]["e"] - group[0]["s"], 1e-3)
            fits_cps = chars / max(dur, MIN_DUR) <= MAX_CPS * 1.15
            score = _break_score(words, j) + chars * 0.08 + (0 if fits_cps else -5) + (6 if j == len(words) - 1 else 0)
            if score >= best_score:
                best_j, best_score = j, score
        if best_j is None:  # a single word longer than a line: put it alone
            best_j = i
        out.append(words[i : best_j + 1])
        i = best_j + 1
    return out


def _time(groups: list[list[dict]], gap: float) -> list[dict]:
    """Cue timings for word groups: minimum duration (borrow from the following silence, then the silence before), cps,
    max duration, the gap between cues."""
    cues = [{"text": "\n".join(_lines([w["w"] for w in g]) or [" ".join(w["w"] for w in g)]), "s": g[0]["s"], "e": g[-1]["e"]} for g in groups]
    for k, c in enumerate(cues):
        nxt = cues[k + 1]["s"] - gap if k + 1 < len(cues) else c["e"] + 2
        chars = len(c["text"].replace("\n", " "))
        want = max(MIN_DUR, chars / MAX_CPS, c["e"] - c["s"])
        c["e"] = min(c["s"] + min(want, MAX_DUR), max(nxt, c["e"]))
        if k + 1 < len(cues) and cues[k + 1]["s"] - c["e"] < gap:
            c["e"] = cues[k + 1]["s"] - gap
    # a cue the next one squeezes (a fast word, then speech at once) still gets its minimum time, from the silence
    # BEFORE it: it appears a little ahead of the word
    for k, c in enumerate(cues):
        if c["e"] - c["s"] < MIN_DUR:
            prev = cues[k - 1]["e"] + gap if k else 0.0
            c["s"] = max(prev, min(c["s"], c["e"] - MIN_DUR))
    return cues


def build(sentences: list[dict], fps: int = 24) -> str:
    gap = 2 / fps
    groups = [g for s in sentences for g in _chunks(_words_of(s))]
    cues = _time(groups, gap)
    # still too short to read (no silence on either side: e.g. "Yes." with speech right before and after): merge it
    # into the neighbour it fits with (2 lines of 42), the next one first, and time again. Each merge removes a cue.
    while True:
        short = [k for k, c in enumerate(cues) if c["e"] - c["s"] < MIN_DUR - 0.01]
        for k in short:
            for j in (k + 1, k - 1):
                if 0 <= j < len(groups) and _lines([w["w"] for w in groups[min(j, k)] + groups[max(j, k)]]) is not None:
                    groups[min(j, k)] = groups[min(j, k)] + groups[max(j, k)]
                    del groups[max(j, k)]
                    break
            else:
                continue
            break
        else:
            break  # nothing left to merge
        cues = _time(groups, gap)
    return "\n".join(f"{i + 1}\n{fmt(c['s'])} --> {fmt(c['e'])}\n{c['text']}\n" for i, c in enumerate(cues))


def lint(srt: str, fps: int = 24) -> list[str]:
    """Rule violations in an SRT (used by tests and words.py)."""
    issues = []
    blocks = [b for b in srt.strip().split("\n\n") if b.strip()]
    prev_end = -1.0
    to_s = lambda x: int(x[:2]) * 3600 + int(x[3:5]) * 60 + int(x[6:8]) + int(x[9:12]) / 1000  # noqa: E731
    for b in blocks:
        lines = b.split("\n")
        a, z = lines[1].split(" --> ")
        s, e = to_s(a), to_s(z)
        text = lines[2:]
        if len(text) > MAX_LINES:
            issues.append(f"{lines[0]}: {len(text)} lines")
        for t in text:
            if len(t) > MAX_LINE:
                issues.append(f"{lines[0]}: line of {len(t)} chars")
        # short is a problem only if there was room before it (the first cue's room starts at 0:00, not "unlimited")
        if e - s < MIN_DUR - 0.01 and e - s < (s - prev_end if prev_end >= 0 else s):
            issues.append(f"{lines[0]}: {e - s:.2f} s on screen")
        if s - prev_end < 2 / fps - 0.005 and prev_end >= 0:
            issues.append(f"{lines[0]}: gap {s - prev_end:.3f} s")
        prev_end = e
    return issues


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("dir", type=Path)
    ap.add_argument("--fps", type=int, default=24)
    a = ap.parse_args()
    man = json.loads((a.dir / "manifest.json").read_text(encoding="utf8"))
    srt = build(man["sentences"], a.fps)
    (a.dir / "narration.srt").write_text(srt, encoding="utf8")
    issues = lint(srt, a.fps)
    timed = "word" if any(s.get("words") for s in man["sentences"]) else "sentence"
    print(f"✔ {a.dir / 'narration.srt'}: {srt.count(' --> ')} cues ({timed}-timed){'' if not issues else f', {len(issues)} rule warnings: ' + '; '.join(issues[:5])}")


if __name__ == "__main__":
    main()
