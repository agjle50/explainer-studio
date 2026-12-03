"""
Voice lab: design a project's narration voice WITH the user (docs/guide/VOICE-DESIGN.md). There is no default voice.

  es voice-lab knobs [engine]                      every knob: range, what it does to the sound (no audio)
  es voice-lab phrases                             "deeper", "warmer", "calmer" … → which knob, per engine
  es voice-lab engines [--lines <script.md> --n 4] the same lines in every installed engine: one take each
  es voice-lab try --engine qwen3tts --voice ryan --set tone.pitch=-1.5 --set options.instruct="deep, slow"
                   [--from 03] [--label deeper]    one new take; --from starts from take 03's settings
  es voice-lab add <file> --engine elevenlabs --voice <id> --set options.stability=0.4 [--label steven]
                                                   a take made elsewhere (the ElevenLabs connector)
  es voice-lab list                                every take's settings card
  es voice-lab save 05 --to voice.json --why "deep, calm, close"   the chosen take becomes the project's voice

All takes live in --lab (default samples/voice-lab): NN-label.wav, loudness-matched (−20 LUFS) so a louder take
never wins just by being louder, plus lab.json with every setting. Every take prints its card: the full settings and
what changed from the take it started from, so the user sees exactly which knob made which difference.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))  # es runs Python with -I
import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
import soxr  # noqa: E402

from sfxkit import SR, lufs  # noqa: E402
import analyze  # noqa: E402  (librosa: every take is measured, so "deeper" is a number, not a guess)
from tts import TONE  # noqa: E402

TARGET_LUFS = -20.0
SAMPLE = [  # judged in previews: a question, a number, a list, an emphasis, a soft ending
    "If you ask most people where a text message goes after they hit send, they point up.",
    "In fact, more than ninety-nine percent of it travels through cables on the ocean floor.",
    "Copper, then steel, then plastic: each layer protects the glass inside.",
    "It's a really nice picture. But it's almost completely wrong.",
]

# Every knob, per engine: (key, range or values, what it does). "voice" and "options.*" go to the engine; tone.* and
# pauseScale are the framework's and work for every engine.
KNOBS: dict[str, list[tuple[str, str, str]]] = {
    "kokoro": [
        ("voice", "a preset or a blend 'am_onyx:60,bm_george:40'",
         "who speaks. am_ American man, af_ American woman, bm_/bf_ British; blends mix two timbres smoothly"),
        ("speed", "0.8 – 1.2", "speaking rate, made inside the model (no echo): 0.9 calmer, 1.1 brisker"),
    ],
    "chatterbox": [
        ("voice", "a WAV path (10–20 s, a voice you have the rights to) or none",
         "the timbre comes from this reference clip: a deeper, warmer clip gives a deeper, warmer voice. None = its own voice"),
        ("options.exaggeration", "0.25 – 0.9 (0.5 neutral)",
         "emotion and emphasis: 0.3 calm and even, 0.45 natural documentary, 0.7+ dramatic (can rush)"),
        ("options.cfg_weight", "0.2 – 0.8", "how closely it follows the reference's style; barely changes pace (measured 213 → 210 wpm for 0.4 → 0.3)"),
        ("options.temperature", "0.5 – 1.0 (0.8)", "variation: lower = steadier, the same read each time; higher = livelier, less predictable"),
        ("speed", "keep 1.0", "slowing Chatterbox means time-stretching it, and you heard echo at 0.92: use pauseScale instead"),
    ],
    "qwen3tts": [
        ("voice", "ryan, aiden (English); vivian, serena, uncle_fu, dylan, eric (Chinese), ono_anna (Japanese), sohee (Korean)",
         "the built-in speaker: its timbre and accent"),
        ("options.instruct", "plain words",
         "how to deliver it, in words: 'deep, low and slow', 'warm and close, like a late-night radio host', 'bright and upbeat'. The most direct knob there is"),
    ],
    "elevenlabs": [
        ("voice", "a voice id (creative_list_voices: search 'deep', 'warm narrator' …)", "who speaks: the biggest change of all"),
        ("options.model", "eleven_v4, eleven_multilingual_v2, eleven_flash_v2_5 (≈ half the credits)", "quality, speed and price"),
        ("options.stability", "0 – 1", "low = more expressive and varied; high = steady, can turn monotone. 0.4–0.6 for narration"),
        ("options.similarity_boost", "0 – 1", "how close to the original voice; very high can copy its recording flaws"),
        ("options.style", "0 – 1", "exaggerates the voice's own style; 0 for steady narration"),
        ("options.speed", "0.7 – 1.2", "speaking rate, made by ElevenLabs (no echo)"),
    ],
}
COMMON = [
    ("pauseScale", "0.8 – 1.6 (1.0)", "space between sentences and paragraphs: 1.3 unhurried, 0.9 tight. Never stretches the voice"),
    *[(f"tone.{k}", f"{lo:+g} – {hi:+g}", what) for k, (lo, hi, what) in TONE.items()],
    ("polish", "true / false", "broadcast chain after tone: rumble cut, de-essing, gentle compression (even level)"),
]

# What the user says → which knob does it. The agent learns this map, and so does the user.
PHRASES = [
    ("deeper / lower", "tone.pitch −1 to −2 (any engine) · qwen: instruct 'deep, low voice' · kokoro: a deeper preset or blend · chatterbox: a deeper reference clip · elevenlabs: a deeper voice"),
    ("lighter / higher", "tone.pitch +1 to +2 · a lighter voice or speaker"),
    ("warmer / fuller / more body", "tone.warmth +2 to +4 · qwen: 'warm' in instruct"),
    ("clearer / crisper / closer", "tone.presence +1 to +3 · polish on"),
    ("less harsh / softer", "tone.presence −1 to −3"),
    ("calmer / more even", "chatterbox: exaggeration ↓ (0.3) · elevenlabs: stability ↑ · qwen: 'calm, unhurried'"),
    ("more energy / more emotion", "chatterbox: exaggeration ↑ (0.6) · elevenlabs: stability ↓, style ↑ · qwen: 'enthusiastic'"),
    ("slower / more space", "pauseScale ↑ (1.3) · kokoro / elevenlabs: speed 0.9 · qwen: 'slow' · shorter sentences in the script"),
    ("faster / tighter", "pauseScale ↓ (0.9) · kokoro / elevenlabs: speed 1.1"),
    ("the same every time", "chatterbox: temperature ↓ · elevenlabs: stability ↑"),
    ("less robotic", "chatterbox: temperature ↑ a little, exaggeration ~0.5 · elevenlabs: stability ↓ · try another engine"),
    ("British / American", "the voice or speaker: bm_/bf_ vs am_/af_ (kokoro), another voice id (elevenlabs)"),
]

START = {  # where an engine round starts, said out loud on the card: a starting point to move from, not a default
    "kokoro": {"voice": "am_onyx", "speed": 1.0},
    "chatterbox": {"voice": None, "options": {"exaggeration": 0.45, "cfg_weight": 0.4}},
    "qwen3tts": {"voice": "ryan", "options": {"instruct": "Calm, warm, unhurried documentary narrator. Clear and engaging, natural rhythm."}},
}


def installed(engine: str) -> bool:
    if engine == "kokoro":
        return (HERE / "models" / "kokoro-v1.0.onnx").exists()
    return (HERE / "engines" / engine / ".venv").exists()


def settings_of(take: dict) -> dict:
    return {k: take[k] for k in ("engine", "voice", "speed", "pauseScale", "options", "tone", "polish") if k in take}


def flat(d: dict, pre: str = "") -> dict:
    out = {}
    for k, v in d.items():
        if isinstance(v, dict):
            out.update(flat(v, f"{pre}{k}."))
        else:
            out[f"{pre}{k}"] = v
    return out


def apply_sets(base: dict, sets: list[str]) -> dict:
    """--set key=value, dotted keys into options/tone. Numbers and true/false become JSON values."""
    s = json.loads(json.dumps(base))
    for item in sets:
        if "=" not in item:
            raise SystemExit(f"✖ --set needs key=value, got {item!r}")
        k, v = item.split("=", 1)
        try:
            val = json.loads(v)
        except ValueError:
            val = v
        parts = k.split(".")
        if parts[0] not in ("voice", "speed", "pauseScale", "options", "tone", "polish") or (parts[0] in ("options", "tone") and len(parts) != 2):
            raise SystemExit(f"✖ unknown knob {k!r}: es voice-lab knobs lists them")
        if parts[0] == "tone" and parts[1] not in TONE:
            raise SystemExit(f"✖ unknown tone knob {parts[1]!r}: {', '.join(TONE)}")
        if len(parts) == 2:
            s.setdefault(parts[0], {})[parts[1]] = val
        else:
            s[parts[0]] = val
    return s


def changes(old: dict, new: dict) -> list[str]:
    a, b = flat(settings_of(old)), flat(settings_of(new))
    return [f"{k} {a.get(k, '–')} → {b.get(k, '–')}" for k in sorted(set(a) | set(b)) if a.get(k) != b.get(k)]


def card(t: dict, prev: dict | None = None) -> str:
    s = settings_of(t)
    head = f"{t['n']} {t['label']:<14} {s['engine']} · voice {s.get('voice') or '(its own)'}"
    rows = [head]
    if s.get("speed", 1.0) != 1.0:
        rows.append(f"     speed {s['speed']}")
    if s.get("pauseScale", 1.0) != 1.0:
        rows.append(f"     pauseScale {s['pauseScale']}")
    for k, v in (s.get("options") or {}).items():
        rows.append(f"     {k} {json.dumps(v, ensure_ascii=False)}")
    tone = {k: v for k, v in (s.get("tone") or {}).items() if v}
    if tone:
        rows.append("     tone " + " · ".join(f"{k} {v:+g}" for k, v in tone.items()))
    if s.get("polish"):
        rows.append("     polish on")
    if prev is not None:
        ch = changes(prev, t)
        rows.append(f"     changed from {prev['n']}: " + ("; ".join(ch) if ch else "nothing (another take)"))
    if t.get("made") == "connector":
        spent = f" · {t['credits']} credits" if t.get("credits") else ""
        rows.append(f"     made with the ElevenLabs connector{spent}")
    if t.get("measured"):
        rows.append("     measured " + analyze.voice_line(t["measured"], (prev or {}).get("measured")))
    rows.append(f"     → {t['file']} ({t['seconds']:.1f} s)")
    return "\n".join(rows)


class Lab:
    def __init__(self, d: Path):
        self.dir = d
        self.file = d / "lab.json"
        self.data = json.loads(self.file.read_text("utf8")) if self.file.exists() else {"lines": None, "takes": []}

    def save(self) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        with open(self.file, "w", encoding="utf8", newline="\n") as f:
            f.write(json.dumps(self.data, indent=2, ensure_ascii=False) + "\n")

    def take(self, n: str) -> dict:
        for t in self.data["takes"]:
            if t["n"] == n.zfill(2):
                return t
        raise SystemExit(f"✖ no take {n} in {self.file} (es voice-lab list)")

    def next_n(self) -> str:
        return f"{len(self.data['takes']) + 1:02d}"

    def lines_script(self) -> Path:
        f = self.dir / "lines.md"
        if not f.exists():
            self.set_lines(SAMPLE)
        return f

    def set_lines(self, lines: list[str]) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        self.data["lines"] = lines
        with open(self.dir / "lines.md", "w", encoding="utf8", newline="\n") as f:
            f.write("# voice lab\n\n```narration\n## scene: lab\n" + "\n".join(lines) + "\n```\n")

    def add(self, settings: dict, label: str, audio: Path, made: str = "local", extra: dict | None = None, prev: dict | None = None) -> dict:
        n = self.next_n()
        name = f"{n}-{''.join(c if c.isalnum() or c in '-_' else '-' for c in label)[:24]}.wav"
        secs = match_loudness(audio, self.dir / name)
        y, sr = analyze.load(self.dir / name)
        t = {"n": n, "label": label, **settings, "file": str((self.dir / name).as_posix()), "seconds": secs, "made": made,
             "from": prev["n"] if prev else None, "measured": analyze.voice(y, sr), **(extra or {})}
        self.data["takes"].append(t)
        self.save()
        print(card(t, prev))
        return t


def match_loudness(src: Path, dst: Path) -> float:
    """Copy src to dst at −20 LUFS (true peak kept under −1 dBFS): takes compare on sound, not on level."""
    a, sr = sf.read(str(src), dtype="float64", always_2d=True)
    a = a.mean(axis=1)
    if sr != SR:
        a = soxr.resample(a, sr, SR)
    gain = 10 ** ((TARGET_LUFS - lufs(a)) / 20)
    a = a * gain
    peak = float(np.max(np.abs(a))) or 1.0
    if peak > 0.89:
        a *= 0.89 / peak
    sf.write(str(dst), a.astype(np.float32), SR, subtype="PCM_24")
    return len(a) / SR


def voice_take(lab: Lab, settings: dict, label: str, prev: dict | None = None) -> dict:
    """Voice the lab's lines with these settings through tts.py (its cache makes repeat settings instant)."""
    if not installed(settings["engine"]):
        raise SystemExit(f"✖ {settings['engine']} is not installed: node tools/setup/setup.mjs --engine {settings['engine']}")
    work = lab.dir / "work" / lab.next_n()
    work.mkdir(parents=True, exist_ok=True)
    prof = work / "voice.json"
    prof.write_text(json.dumps(settings), encoding="utf8")
    print(f"  voicing {settings['engine']} …", flush=True)
    r = subprocess.run([sys.executable, "-I", str(HERE / "tts.py"), str(lab.lines_script()), "--out", str(work), "--profile", str(prof)],
                       capture_output=True, text=True, encoding="utf8", errors="replace")
    if r.returncode != 0:  # the engine's own output only when it failed: brief by default
        raise SystemExit(f"✖ {settings['engine']} take failed (exit {r.returncode}):\n{(r.stdout + r.stderr)[-1500:]}")
    return lab.add(settings, label, work / "narration.wav", prev=prev)


def knobs(engine: str | None) -> None:
    for e in [engine] if engine else KNOBS:
        if e not in KNOBS:
            raise SystemExit(f"✖ unknown engine {e}: {', '.join(KNOBS)}")
        print(f"{e}")
        for k, rng, what in KNOBS[e]:
            print(f"  {k:<26} {rng}\n  {'':<26} {what}")
    print("every engine")
    for k, rng, what in COMMON:
        print(f"  {k:<26} {rng}\n  {'':<26} {what}")


def main(argv=None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(prog="es voice-lab")
    ap.add_argument("cmd", choices=["knobs", "phrases", "engines", "try", "add", "list", "save"])
    ap.add_argument("arg", nargs="?")
    ap.add_argument("--lab", type=Path, default=Path("samples/voice-lab"))
    ap.add_argument("--lines", type=Path, help="take the preview lines from this script")
    ap.add_argument("--n", type=int, default=4, help="how many sentences of --lines")
    ap.add_argument("--engine")
    ap.add_argument("--engines", help="comma list for 'engines' (default: every installed one)")
    ap.add_argument("--voice")
    ap.add_argument("--set", action="append", default=[], metavar="KEY=VALUE")
    ap.add_argument("--from", dest="src")
    ap.add_argument("--label")
    ap.add_argument("--credits", type=int)
    ap.add_argument("--to", type=Path)
    ap.add_argument("--why", default="")
    a = ap.parse_args(argv)

    if a.cmd == "knobs":
        knobs(a.arg)
        return 0
    if a.cmd == "phrases":
        for say, how in PHRASES:
            print(f"  {say:<28} {how}")
        return 0

    lab = Lab(a.lab)
    if a.lines:
        from tts import sentence_list

        lab.set_lines(sentence_list(a.lines)[: a.n])
        lab.save()
    if a.cmd == "list":
        prev = {t["n"]: t for t in lab.data["takes"]}
        for t in lab.data["takes"]:
            print(card(t, prev.get(t.get("from"))))
        if not lab.data["takes"]:
            print("no takes yet: es voice-lab engines")
        return 0
    if a.cmd == "engines":
        want = a.engines.split(",") if a.engines else [e for e in START if installed(e)]
        print(f"lines: {' / '.join(lab.data['lines'] or SAMPLE)}")
        print("each engine starts from the settings on its card: a starting point to move from, not a default\n")
        for e in want:
            if e not in START:
                raise SystemExit(f"✖ no local starting point for {e}: {', '.join(START)} (ElevenLabs: es voice-lab add)")
            voice_take(lab, {"engine": e, **json.loads(json.dumps(START[e]))}, e)
        return 0
    if a.cmd == "try":
        prev = lab.take(a.src) if a.src else None
        base = settings_of(prev) if prev else {}
        if a.engine:
            if prev and a.engine != base.get("engine"):
                base = {}
            base["engine"] = a.engine
            base = {**json.loads(json.dumps(START.get(a.engine, {}))), **base}
        if "engine" not in base:
            raise SystemExit("✖ try needs --engine or --from <take>")
        if a.voice:
            base["voice"] = a.voice
        voice_take(lab, apply_sets(base, a.set), a.label or "take", prev)
        return 0
    if a.cmd == "add":
        if not a.arg or not Path(a.arg).exists() or not a.engine:
            raise SystemExit("✖ add needs an audio file and --engine (and --voice for elevenlabs)")
        prev = lab.take(a.src) if a.src else None
        settings = apply_sets({"engine": a.engine, "voice": a.voice}, a.set)
        made = "connector" if a.engine == "elevenlabs" else "elsewhere"
        lab.add(settings, a.label or a.engine, Path(a.arg), made, {"credits": a.credits} if a.credits else None, prev)
        return 0
    if a.cmd == "save":
        if not a.arg or not a.to:
            raise SystemExit("✖ save needs a take number and --to voice.json")
        t = lab.take(a.arg)
        prof = settings_of(t)
        prof["_note"] = f"Designed with the user in es voice-lab (take {t['n']} '{t['label']}', {t['file']}). {a.why}".strip()
        a.to.parent.mkdir(parents=True, exist_ok=True)
        with open(a.to, "w", encoding="utf8", newline="\n") as f:
            f.write(json.dumps(prof, indent=2, ensure_ascii=False) + "\n")
        print(f"✔ {a.to}: take {t['n']} is the project's voice\n" + card(t))
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
