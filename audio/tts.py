"""
Explainer Studio narration tool (local, CPU). Engines: Kokoro (in-process, fast) or Chatterbox / Qwen3-TTS /
VoxCPM (each in its own venv under audio/engines/<engine>/.venv, run as one batch per call so the model loads once).

  python tts.py <script.md|txt> --out <dir> --profile <project>/voice.json      (the project's chosen voice)
  python tts.py <script> --out <dir> [--engine kokoro|chatterbox|qwen3tts|voxcpm] [--voice …] [--speed 0.92]
  python tts.py <script> --out <dir> --compare am_onyx,am_michael,...           (Kokoro voice auditions)

Voice profile (JSON, lives in the PROJECT so the choice isn't hidden in tool defaults):
  {"engine": "chatterbox", "voice": null, "speed": 1.0, "pauseScale": 1.3,
   "options": {"exaggeration": 0.45, "cfg_weight": 0.4}}
  Kokoro: "voice" = name or blend, "speed" < 1 slows (in the model). Other engines: "speed" < 1 slows by a
  pitch-preserving time-stretch at assembly (Rubber Band) — the cached takes are reused, so tuning pace is instant,
  BUT the listener heard echo in Chatterbox stretched to 0.92 (my measurements missed it): keep speed 1.0 and slow
  the pace with pauseScale and shorter sentences instead. Stretching prints a warning.
  Chatterbox: emotion via exaggeration; cfg_weight barely changes pace (measured 213 → 210 wpm for 0.4 → 0.3);
  "voice" = optional reference clip you have the rights to.
  CLI flags override the profile.

Script format (plain text, written for the ear):
  # comment                     ignored
  ## scene: <id>                starts a scene (its start/end time lands in manifest.json)
  [beat]                        short pause (0.45 s)
  [pause 1.5]                   explicit pause in seconds
  blank line                    paragraph pause (0.75 s)
  Sentences end with . ? or !   each sentence is synthesised separately, then joined with
                                controlled gaps → consistent rhythm.

Outputs in --out:
  narration.wav     mono 24 kHz
  narration.srt     subtitles: ≤ 42 chars × 2 lines, ≤ 20 cps (audio/subs.py; re-timed per word by words.py)
  manifest.json     every sentence + scene with start/end seconds → drives the Remotion timeline
  cache/            per-sentence clips keyed by (engine, voice, speed, options, spoken text): edits only
                    re-voice the sentences that changed.

Pronunciation: audio/pronunciations.json — [[regex, spoken replacement], ...] applied to the SPOKEN
text only (subtitles keep the written form).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import soxr

import subs
from jobs import Job, eta_from

HERE = Path(__file__).resolve().parent
sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles default to cp1252
SR = 24000
SENTENCE_GAP = 0.32
PARAGRAPH_GAP = 0.75
BEAT = 0.45

_kokoro = None
ENGINES = ("kokoro", "chatterbox", "qwen3tts", "voxcpm")


def kokoro():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro  # imported lazily: other engines don't need it

        _kokoro = Kokoro(str(HERE / "models" / "kokoro-v1.0.onnx"), str(HERE / "models" / "voices-v1.0.bin"))
    return _kokoro


def voice_style(spec: str):
    """'am_onyx' or a blend 'am_onyx:60,am_michael:40'."""
    if ":" not in spec:
        return spec
    parts = [p.split(":") for p in spec.split(",")]
    total = sum(float(w) for _, w in parts)
    return sum(kokoro().get_voice_style(n) * (float(w) / total) for n, w in parts)


def load_pronunciations() -> list[tuple[re.Pattern, str]]:
    f = HERE / "pronunciations.json"
    if not f.exists():
        return []
    return [(re.compile(p), r) for p, r in json.loads(f.read_text(encoding="utf8"))]


def _octet(d: str) -> str:
    # 192 → "one ninety-two", 105 → "one oh five", 10 → "10", 0 → "zero"
    if d == "0":
        return "zero"
    if len(d) == 3:
        return f"{d[0]} oh {d[2]}" if d[1] == "0" else f"{d[0]} {d[1:]}"
    return d


IP4 = re.compile(r"\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b")


def spoken(text: str, rules) -> str:
    text = IP4.sub(lambda m: " dot ".join(_octet(g) for g in m.groups()), text)
    for pat, rep in rules:
        text = pat.sub(rep, text)
    return text


def trim(audio: np.ndarray, thresh=0.004, pad=0.03) -> np.ndarray:
    idx = np.where(np.abs(audio) > thresh)[0]
    if len(idx) == 0:
        return audio
    a = max(0, idx[0] - int(pad * SR))
    b = min(len(audio), idx[-1] + int(pad * 2 * SR))
    return audio[a:b]


SENT_SPLIT = re.compile(r"(?<=[.?!])[\"”’)]?\s+(?=[A-Z0-9\"“‘(\[])")


def parse(script: str):
    """→ list of events: ('scene', id) | ('pause', sec) | ('say', sentence)"""
    events = []
    para: list[str] = []

    def flush():
        if not para:
            return
        text = " ".join(para)
        para.clear()
        # split on inline pause markers, keep them
        for chunk in re.split(r"(\[beat\]|\[pause [\d.]+\])", text):
            chunk = chunk.strip()
            if not chunk:
                continue
            if chunk == "[beat]":
                events.append(("pause", BEAT))
            elif chunk.startswith("[pause"):
                events.append(("pause", float(chunk[7:-1])))
            else:
                for s in SENT_SPLIT.split(chunk):
                    if s.strip():
                        events.append(("say", s.strip()))
        events.append(("pause", PARAGRAPH_GAP))

    for raw in script.splitlines():
        line = raw.strip()
        if line.startswith("## scene:"):
            flush()
            events.append(("scene", line.split(":", 1)[1].strip()))
        elif line.startswith("#"):
            continue
        elif not line:
            flush()
        else:
            para.append(line)
    flush()
    return events


def cache_key(engine: str, voice: str | None, speed: float, options: dict, text: str) -> str:
    # Kokoro keys keep their old form so existing caches stay valid
    tag = f"{voice}|{speed}|{text}" if engine == "kokoro" else f"{engine}|{voice}|{speed}|{json.dumps(options, sort_keys=True)}|{text}"
    return hashlib.sha1(tag.encode()).hexdigest()[:16]


def synth_kokoro(text: str, voice: str, speed: float, f: Path) -> None:
    a, sr = kokoro().create(text, voice=voice_style(voice), speed=speed, lang="en-us")
    assert sr == SR
    sf.write(f, trim(a.astype(np.float32)), SR)


def synth_batch(engine: str, voice: str | None, options: dict, jobs: list[tuple[str, Path]], cache: Path) -> None:
    """Voice every uncached sentence in ONE worker process inside the engine's venv (model loads once)."""
    # EXPLAINER_ENGINE_VENV: try an engine upgrade in a separate venv without touching the working one
    venv = Path(os.environ["EXPLAINER_ENGINE_VENV"]) if os.environ.get("EXPLAINER_ENGINE_VENV") else HERE / "engines" / engine / ".venv"
    py = venv / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    if not py.exists():
        raise SystemExit(f"engine '{engine}' is not installed: {venv} missing (see audio/engines/README.md)")
    raw = cache / "_raw"
    raw.mkdir(exist_ok=True)

    def finish(f: Path) -> None:  # engine-rate take in _raw → trimmed take at SR in the cache
        a, sr = sf.read(raw / f.name, dtype="float32", always_2d=True)
        a = a.mean(axis=1)
        if sr != SR:
            a = soxr.resample(a, sr, SR)
        sf.write(f, trim(a.astype(np.float32)), SR)
        (raw / f.name).unlink()

    # Resume: takes a crashed or interrupted run already finished (the worker writes each one atomically)
    resumed = [f for _, f in jobs if (raw / f.name).exists()]
    for f in resumed:
        finish(f)
    if resumed:
        print(f"  resumed {len(resumed)} sentence(s) voiced by an earlier, interrupted run", flush=True)
    jobs = [(t, f) for t, f in jobs if not f.exists()]
    if not jobs:
        return
    spec = {"engine": engine, "voice": voice, "options": options,
            "jobs": [{"text": t, "out": str(raw / f.name), "seed": int(f.stem[:8], 16)} for t, f in jobs]}
    jf = raw / "jobs.json"
    jf.write_text(json.dumps(spec), encoding="utf8")
    print(f"  {engine}: {len(jobs)} new sentence(s) — loading the model (minutes on CPU)…", flush=True)
    # the worker writes each finished take into _raw atomically: count them for the job panel while it runs
    proc = subprocess.Popen([str(py), str(HERE / "engines" / "worker.py"), str(jf)])
    t0, names = time.monotonic(), {f.name for _, f in jobs}
    while proc.poll() is None:
        time.sleep(2)
        n = sum(1 for x in raw.iterdir() if x.name in names)
        progress(n, len(jobs), time.monotonic() - t0)
    if proc.returncode != 0:
        raise subprocess.CalledProcessError(proc.returncode, proc.args)
    for _, f in jobs:
        finish(f)


JOB: Job | None = None


def progress(done: int, total: int, elapsed: float) -> None:
    """Voicing progress for the job panel (audio/jobs.py); best effort, never stops voicing."""
    if JOB and total:
        JOB.update(step="voicing", percent=100 * done / total, detail=f"{done}/{total} sentences", etaSec=eta_from(elapsed, done / total))


def read_script(path: Path) -> str:
    """Plain narration text, or a video script .md: only its ```narration fenced blocks are voiced."""
    text = path.read_text(encoding="utf8")
    if path.suffix.lower() == ".md":
        blocks = re.findall(r"```narration\s*\n(.*?)```", text, re.S)
        if not blocks:
            raise SystemExit(f"{path}: no ```narration blocks found")
        text = "\n\n".join(blocks)
    return text


# Broadcast-style voice chain (docs/guide/CRAFT.md §10): rumble out, sibilance tamed, level evened. Gentle on purpose;
# the final loudness is mastered by render.mjs. Judged by ear (Claude can't hear): opt-in via voice.json "polish".
POLISH = "highpass=f=80:poles=2,deesser=i=0.35:m=0.5:f=0.5,acompressor=threshold=-20dB:ratio=2:attack=8:release=160:makeup=1:knee=4,alimiter=limit=0.89:level=false"


_STRETCHER = None


def stretch(a: np.ndarray, tempo: float) -> np.ndarray:
    """Change speaking speed without changing pitch (tempo < 1 = slower). Rubber Band (speech settings) when
    ffmpeg has it, else atempo. Pure function of the input → deterministic, safe to apply on every assembly."""
    global _STRETCHER
    if _STRETCHER is None:
        filters = subprocess.run(["ffmpeg", "-hide_banner", "-filters"], capture_output=True, text=True).stdout
        _STRETCHER = "rubberband" if " rubberband " in filters else "atempo"
    af = f"rubberband=tempo={tempo}:transients=mixed:detector=soft:formant=preserved:pitchq=quality" if _STRETCHER == "rubberband" else f"atempo={tempo}"
    r = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0", "-af", af, "-f", "f32le", "pipe:1"],
                       input=np.ascontiguousarray(a, dtype=np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32).copy()


def polish(src: Path, dst: Path) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", POLISH, "-c:a", "pcm_s16le", str(dst)], check=True)


def render(script_path: Path, out: Path, voice: str, speed: float, engine: str = "kokoro", options: dict | None = None, polished: bool = False):
    out.mkdir(parents=True, exist_ok=True)
    cache = out / "cache"
    cache.mkdir(exist_ok=True)
    rules = load_pronunciations()
    events = parse(read_script(script_path))

    pieces: list[np.ndarray] = []
    t = 0.0
    sentences, scenes = [], {}
    scene = None
    last_was_say = False
    # Lint: Kokoro garbles one-word sentences ("On." → "Oned", "LAN." → "land"). See docs/maintain/LESSONS.md.
    lonely = [v for k, v in events if k == "say" and len(re.findall(r"[A-Za-z0-9']+", v)) == 1]
    if lonely:
        print(f"⚠ {len(lonely)} one-word sentence(s) — Kokoro often garbles these; give each a phrase: {', '.join(repr(x) for x in lonely[:12])}")
    # 1) voice what isn't cached yet (Kokoro per sentence; other engines in one batch)
    options = options or {}
    # takes.json {"<sentence text>": n}: n > 0 voices that sentence again with a different seed (audio/revoice.py
    # picks the take the recogniser understood best). Take 0 keeps the original cache key, so old caches stay valid.
    takes_p = out / "takes.json"
    takes = json.loads(takes_p.read_text(encoding="utf8")) if takes_p.exists() else {}
    keyed = {}
    for kind, val in events:
        if kind == "say":
            sp = spoken(val, rules)
            take = int(takes.get(val, 0))
            # non-Kokoro engines have no speed control: their cache holds the natural take and the tempo is
            # applied at assembly (stretch), so changing the pace costs seconds, not a multi-hour re-voice
            key = cache_key(engine, voice, speed if engine == "kokoro" else 1.0, options, sp + (f"\x00take{take}" if take else ""))
            keyed[val] = (sp, cache / f"{key}.wav")
    todo, seen = [], set()
    for sp, f in keyed.values():
        if not f.exists() and f not in seen:
            seen.add(f)
            todo.append((sp, f))
    print(f"  {len(keyed)} sentences, {len(todo)} to voice with {engine}")
    if todo:
        if engine == "kokoro":
            t0 = time.monotonic()
            for k, (sp, f) in enumerate(todo):
                synth_kokoro(sp, voice, speed, f)
                print(f"\r  {k + 1}/{len(todo)} voiced", end="", flush=True)
                progress(k + 1, len(todo), time.monotonic() - t0)
            print()
        else:
            synth_batch(engine, voice, options, todo, cache)

    # 2) assemble with controlled gaps
    done = 0
    for kind, val in events:
        if kind == "scene":
            if scene:
                scenes[scene]["end"] = round(t, 3)
            scene = val
            scenes[scene] = {"start": round(t, 3)}
            last_was_say = False
        elif kind == "pause":
            pieces.append(np.zeros(int(val * SR), np.float32))
            t += val
            last_was_say = False
        else:
            if last_was_say:
                pieces.append(np.zeros(int(SENTENCE_GAP * SR), np.float32))
                t += SENTENCE_GAP
            a, _ = sf.read(keyed[val][1], dtype="float32")
            if engine != "kokoro" and abs(speed - 1.0) > 1e-3:
                a = stretch(a, speed)
            sentences.append({"i": len(sentences), "scene": scene, "text": val, "start": round(t, 3), "end": round(t + len(a) / SR, 3)})
            pieces.append(a)
            t += len(a) / SR
            last_was_say = True
            done += 1
    if scene:
        scenes[scene]["end"] = round(t, 3)

    audio = np.concatenate(pieces) if pieces else np.zeros(1, np.float32)
    peak = float(np.max(np.abs(audio))) or 1.0
    audio = audio * (0.89 / peak)  # ≈ −1 dBFS peak; loudness is finalised in the mix
    if polished:
        sf.write(out / "narration.raw.wav", audio, SR)
        polish(out / "narration.raw.wav", out / "narration.wav")
    else:
        sf.write(out / "narration.wav", audio, SR)

    srt = subs.build(sentences)
    (out / "narration.srt").write_text(srt, encoding="utf8")
    cues = srt.count(" --> ")
    manifest = {"sampleRate": SR, "engine": engine, "voice": voice, "speed": speed, "options": options, "polish": polished, "pauses": {"sentence": SENTENCE_GAP, "paragraph": PARAGRAPH_GAP, "beat": BEAT}, "duration": round(t, 3), "scenes": scenes, "sentences": sentences}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf8")
    print(f"✔ {out / 'narration.wav'}  {t / 60:.2f} min, {len(sentences)} sentences, {cues} subtitle cues (run words.py for word-exact timing)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("script", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--profile", type=Path, help="the project's voice.json (engine, voice, speed, pauseScale, options)")
    ap.add_argument("--engine", choices=ENGINES)
    ap.add_argument("--voice")
    ap.add_argument("--speed", type=float)
    ap.add_argument("--compare", help="Kokoro: comma list of voice specs (use ; between blend specs)")
    ap.add_argument("--polish", action="store_true", help="apply the voice chain (HPF, de-ess, gentle compression); raw kept as narration.raw.wav")
    ap.add_argument("--pause-scale", type=float, help="multiply every pause (sentence gap, paragraph, [beat]); 1.25 = more relaxed pacing")
    a = ap.parse_args()
    global JOB
    JOB = Job(f"{a.script.stem} voicing", project=a.out.resolve().parent.parent.name)
    prof = json.loads(a.profile.read_text(encoding="utf8")) if a.profile else {}
    engine = a.engine or prof.get("engine", "kokoro")
    voice = a.voice or prof.get("voice") or ("am_onyx" if engine == "kokoro" else None)
    speed = a.speed if a.speed is not None else float(prof.get("speed", 0.92 if engine == "kokoro" else 1.0))
    pause = a.pause_scale if a.pause_scale is not None else float(prof.get("pauseScale", 1.0))
    options = prof.get("options", {})
    global SENTENCE_GAP, PARAGRAPH_GAP, BEAT
    SENTENCE_GAP, PARAGRAPH_GAP, BEAT = SENTENCE_GAP * pause, PARAGRAPH_GAP * pause, BEAT * pause
    print(f"▶ {engine} · voice {voice} · speed {speed} · pauses ×{pause}{' · ' + json.dumps(options) if options else ''}")
    if engine != "kokoro" and abs(speed - 1.0) > 1e-3:
        print(f"  ⚠ speed {speed} time-stretches the {engine} voice: at 0.92 the listener heard echo. Prefer speed 1.0 + pauseScale.")
    if a.compare:
        for spec in a.compare.split(";") if ";" in a.compare else a.compare.split(","):
            name = spec.replace(":", "").replace(",", "+")
            print(f"▶ {spec}")
            render(a.script, a.out / name, spec, speed)
    else:
        render(a.script, a.out, voice, speed, engine, options, bool(prof.get("polish", False)) or a.polish)
    JOB.done()


if __name__ == "__main__":
    sys.exit(main())
