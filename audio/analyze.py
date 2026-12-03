"""Audio analysis with librosa: the framework's one way to turn sound into numbers (docs/maintain/PHILOSOPHY.md §2).

  es analyze beats <music.wav> [--fps 24] [--out beats.json]   tempo, beats, downbeats, onsets (seconds + frames)
  es analyze voice <take.wav>                                   pitch, pitch range, brightness, pauses, pace
  es analyze sfx <sound.wav>                                    onset (sync point), attack (es sfx measure: loudness, brightness)
  es beats <music.wav> …                                        = es analyze beats

The agent can't hear: these numbers are how "deeper", "slower", "on the beat" or "the whoosh lands late" are checked.
Every function takes mono float samples and a sample rate, so other tools (voice lab, sfx measure) call them directly.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

AN_SR = 22050  # analysis rate: librosa's default, plenty for beats, pitch and brightness


def _librosa():
    import librosa  # imported on first use: it takes a few seconds, and most tools never need it

    return librosa


def load(path: str | Path, sr: int = AN_SR) -> tuple[np.ndarray, int]:
    lr = _librosa()
    y, s = lr.load(str(path), sr=sr, mono=True)
    return y.astype(np.float32), int(s)


MAX_BPM = 140.0  # explainer beds sit at 60–140 BPM; above that the tracker has usually locked onto half-beats


def halve(tempo: float, bframes: np.ndarray, strength: np.ndarray) -> tuple[float, np.ndarray]:
    """Above MAX_BPM: half the tempo and every other beat, keeping the phase whose beats have the stronger onsets."""
    if tempo <= MAX_BPM or tempo / 2 < 60 or len(bframes) < 2:
        return tempo, bframes
    k = int(np.argmax([strength[0::2].sum(), strength[1::2].sum()]))
    return tempo / 2, bframes[k::2]


def downbeat_phase(strength: np.ndarray) -> int:
    """Which of every 4 beats is the downbeat: the phase whose beats have the strongest onsets (0 with < 4 beats)."""
    return int(np.argmax([strength[k::4].sum() for k in range(4)])) if len(strength) >= 4 else 0


def beats(y: np.ndarray, sr: int, fps: float = 24.0, bpm: float | None = None) -> dict:
    """Tempo (BPM), beat times, downbeats (every 4th beat, phase chosen where the onsets are strongest) and onsets.
    Times in seconds and in video frames at `fps`, so scene code can cut and accent on them. `bpm`: the known tempo
    (our own composer's beds: music.py --bpm), which removes the half/double-tempo guess."""
    lr = _librosa()
    env = lr.onset.onset_strength(y=y, sr=sr)
    tempo, bframes = lr.beat.beat_track(onset_envelope=env, sr=sr, units="frames", **({"bpm": bpm} if bpm else {}))
    tempo = float(np.atleast_1d(tempo)[0])
    if not bpm:
        tempo, bframes = halve(tempo, bframes, env[np.clip(bframes, 0, len(env) - 1)] if len(bframes) else np.array([]))
    bt = lr.frames_to_time(bframes, sr=sr)
    strength = env[np.clip(bframes, 0, len(env) - 1)] if len(bframes) else np.array([])
    phase = downbeat_phase(strength)
    down = bt[phase::4]
    on = lr.onset.onset_detect(onset_envelope=env, sr=sr, units="time")
    fr = lambda ts: [int(round(t * fps)) for t in ts]  # noqa: E731
    return {
        "tempo": round(tempo, 2),
        "fps": fps,
        "beats": [round(float(t), 3) for t in bt],
        "beatFrames": fr(bt),
        "downbeats": [round(float(t), 3) for t in down],
        "downbeatFrames": fr(down),
        "onsets": [round(float(t), 3) for t in on],
        "onsetFrames": fr(on),
        "seconds": round(len(y) / sr, 3),
    }


def voice(y: np.ndarray, sr: int) -> dict:
    """A narration take in numbers: median pitch (Hz), pitch range (semitones, 10th–90th percentile), brightness
    (median spectral centroid of voiced frames, Hz), pauses (% of the take below −35 dB of its loud parts) and pace
    (sound onsets per second of speech: compare takes with it; it is not a syllable count). Deeper = lower pitch_hz; warmer/darker = lower bright_hz."""
    lr = _librosa()
    hop = 256
    f0, vflag, _ = lr.pyin(y, fmin=50.0, fmax=500.0, sr=sr, hop_length=hop)
    f0v = f0[vflag & np.isfinite(f0)] if f0 is not None else np.array([])
    rms = lr.feature.rms(y=y, frame_length=2 * hop, hop_length=hop)[0]  # short window: pauses aren't smeared shut
    ref = np.percentile(rms, 95) + 1e-12
    quiet = rms < ref * 10 ** (-35 / 20)
    cent = lr.feature.spectral_centroid(y=y, sr=sr, hop_length=hop)[0]
    n = min(len(cent), len(vflag))
    vc = cent[:n][vflag[:n]] if n else np.array([])
    on = lr.onset.onset_detect(y=y, sr=sr, hop_length=hop, units="time")
    speech_s = max(1e-6, float((~quiet).sum() * hop / sr))
    midi = lr.hz_to_midi(f0v) if len(f0v) else np.array([])
    return {
        "pitch_hz": round(float(np.median(f0v)), 1) if len(f0v) else None,
        "range_st": round(float(np.percentile(midi, 90) - np.percentile(midi, 10)), 1) if len(midi) else None,
        "bright_hz": int(np.median(vc)) if len(vc) else int(np.median(cent)),
        "pauses_pct": round(100.0 * float(quiet.mean()), 1),
        "pace": round(len(on) / speech_s, 2),
        "seconds": round(len(y) / sr, 3),
    }


def sfx(y: np.ndarray, sr: int) -> dict:
    """A sound effect's timing: onset (s, the perceived start: line this up with the motion) and attack (ms from onset
    to the loudest point). Loudness, peak and brightness are es sfx measure's (audio/sfxkit.py): one meter each."""
    lr = _librosa()
    hop = 128
    env = lr.onset.onset_strength(y=y, sr=sr, hop_length=hop)
    on = lr.onset.onset_detect(onset_envelope=env, sr=sr, hop_length=hop, units="time", backtrack=True)
    rms = lr.feature.rms(y=y, hop_length=hop)[0]
    peak_t = float(np.argmax(rms) * hop / sr)
    t0 = float(on[0]) if len(on) else 0.0
    return {
        "onset_s": round(t0, 3),
        "attack_ms": int(max(0.0, peak_t - t0) * 1000),
        "seconds": round(len(y) / sr, 3),
    }


def voice_line(m: dict, prev: dict | None = None) -> str:
    """One readable line for a take's card, with the change from the take it came from."""
    def d(k, unit, fmt="{:+g}"):
        if not prev or prev.get(k) is None or m.get(k) is None:
            return ""
        return f" ({fmt.format(round(m[k] - prev[k], 1))}{unit})"

    p = f"pitch {m['pitch_hz']} Hz{d('pitch_hz', ' Hz')}" if m.get("pitch_hz") else "pitch –"
    return (
        f"{p} · range {m.get('range_st', '–')} st · bright {m['bright_hz']} Hz{d('bright_hz', ' Hz')}"
        f" · pauses {m['pauses_pct']} %{d('pauses_pct', ' %')} · pace {m['pace']}/s{d('pace', '/s')}"
    )


def main(argv=None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(prog="es analyze", description=__doc__.split("\n")[0])
    ap.add_argument("kind", choices=["beats", "voice", "sfx"])
    ap.add_argument("file")
    ap.add_argument("--fps", type=float, default=24.0)
    ap.add_argument("--bpm", type=float, help="beats: the known tempo (removes the half/double guess)")
    ap.add_argument("--out", help="beats: write the JSON here (default: <file>.beats.json beside the audio)")
    ap.add_argument("--json", action="store_true", help="print the numbers as JSON")
    a = ap.parse_args(argv)
    f = Path(a.file)
    if not f.is_file():
        print(f"✖ no audio file {a.file!r}")
        return 2
    y, sr = load(f)
    if a.kind == "beats":
        m = beats(y, sr, a.fps, a.bpm)
        out = Path(a.out) if a.out else f.with_suffix(".beats.json")
        out.write_text(json.dumps(m, indent=1) + "\n", encoding="utf8")
        print(f"✔ {m['tempo']} BPM · {len(m['beats'])} beats · {len(m['downbeats'])} downbeats · {len(m['onsets'])} onsets → {out}")
        return 0
    m = voice(y, sr) if a.kind == "voice" else sfx(y, sr)
    if a.json:
        print(json.dumps(m))
    elif a.kind == "voice":
        print(f"✔ {f.name}: {voice_line(m)}")
    else:
        print(f"✔ {f.name}: onset {m['onset_s']} s · attack {m['attack_ms']} ms")
    return 0


if __name__ == "__main__":
    sys.exit(main())
