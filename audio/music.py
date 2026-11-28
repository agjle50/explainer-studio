"""
Explainer Studio music composer — original, royalty-free underscore in the spirit of
Kurzgesagt / Branch Education: warm synth pads, plucky arpeggios, soft bells, sub bass,
gentle pulse. Fully procedural (numpy), deterministic (seeded), any length.

  python music.py --out <dir> --demo                  three 60 s audition cues
  python music.py --out <dir> --cue curiosity --seconds 840 [--bpm 96] [--key D]

Cues (presets):
  curiosity   bright plucked arpeggio + pads + bells, light pulse   (Kurzgesagt-ish)
  underscore  minimal: warm pad, slow pulse, sparse bells — sits under narration (Branch-ish)
  wonder      electric-piano chords + pads + airy swell at the midpoint

Arrangement is sectioned (intro → main → breath → main → outro) and loops seamlessly for long
videos. Output: 48 kHz stereo WAV, peak −3 dBFS (final loudness is set in the mix).
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import fftconvolve

SR = 48000
sys.stdout.reconfigure(encoding="utf-8")

NOTE = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def hz(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


# ---------------- instruments (mono float arrays) ----------------
def env_adsr(n, a, d, s, r, sr=SR):
    a, d, r = int(a * sr), int(d * sr), int(r * sr)
    e = np.full(n, s, np.float64)
    a = min(a, n)
    e[:a] = np.linspace(0, 1, a, endpoint=False) if a else e[:a]
    d = min(d, n - a)
    if d > 0:
        e[a : a + d] = np.linspace(1, s, d, endpoint=False)
    if r > 0:
        r = min(r, n)
        e[-r:] *= np.linspace(1, 0, r) ** 1.5
    return e


def saw_stack(f, n, voices=5, detune=0.12, harmonics=14, bright=0.55, rng=None):
    """Band-limited detuned saw stack (additive), spectrally tilted → warm pad source."""
    rng = rng or np.random.default_rng(0)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for v in range(voices):
        cents = (v - (voices - 1) / 2) * detune / max(1, voices - 1) * 2 * 100
        fv = f * 2 ** (cents / 1200)
        ph = rng.uniform(0, 2 * np.pi)
        for k in range(1, harmonics + 1):
            if fv * k > 9000:
                break
            out += np.sin(2 * np.pi * fv * k * t + ph * k) * (1 / k) * np.exp(-(k - 1) * (1 - bright) * 0.45)
    return out / voices


def pad(midis, dur, rng, bright=0.5, attack=1.2, release=1.8):
    n = int((dur + release) * SR)
    x = sum(saw_stack(hz(m), n, rng=rng, bright=bright) for m in midis) / max(1, len(midis))
    return x * env_adsr(n, attack, 0.5, 0.85, release)


def pluck(midi, dur=0.6, bright=0.8, rng=None):
    """Synth pluck: two detuned saws with a fast-closing spectral tilt + short decay."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(midi)
    x = np.zeros(n)
    for k in range(1, 18):
        if f * k > 12000:
            break
        decay = 7 + k * 2.2 * (1.2 - bright)
        x += (np.sin(2 * np.pi * f * k * t) + 0.6 * np.sin(2 * np.pi * f * 1.004 * k * t)) / k * np.exp(-t * decay)
    return x * env_adsr(n, 0.003, 0.05, 0.9, 0.08) * 0.5


def bell(midi, dur=3.0):
    """FM bell / celesta-ish: carrier with 3.5× modulator, index decaying."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(midi)
    idx = 2.2 * np.exp(-t * 3.0)
    x = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t * 1.6)
    x += 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 3)
    return x * env_adsr(n, 0.002, 0.0, 1.0, 0.2) * 0.35


def epiano(midi, dur=2.5, vel=0.7):
    """Soft FM electric piano (tine-like)."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(midi)
    idx = (1.6 * vel) * np.exp(-t * 2.5) + 0.2
    x = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t)) * np.exp(-t * 0.9)
    x += 0.15 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 6)
    return x * env_adsr(n, 0.004, 0.0, 1.0, 0.25) * 0.4 * vel


def sub(midi, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * hz(midi) * t) * env_adsr(n, 0.08, 0.2, 0.8, 0.4) * 0.5


def soft_kick(dur=0.5):
    t = np.arange(int(dur * SR)) / SR
    f = 50 + 60 * np.exp(-t * 25)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * 0.6


def tick(rng, dur=0.06):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    spec = np.fft.rfft(noise)
    fr = np.fft.rfftfreq(n, 1 / SR)
    spec *= np.exp(-0.5 * (np.log2(np.maximum(fr, 1) / 8000) / 0.5) ** 2)
    return np.fft.irfft(spec, n) * np.exp(-t * 80) * 0.25


# ---- instruments added 2026-11-26 (ideas from claude-animation-skills audio.py, MIT; re-implemented, vectorised) ----
def ks_pluck(midi, dur=0.8, bright=0.5, seed=0):
    """Karplus–Strong plucked string, vectorised one period at a time (fast in numpy)."""
    rng = np.random.default_rng(seed)
    f = hz(midi)
    p = max(2, int(round(SR / f)))
    n = int(dur * SR)
    buf = rng.uniform(-1, 1, p)
    # pre-brighten / darken the excitation
    buf = np.convolve(buf, [bright, 1 - bright], mode="same")
    out = np.empty(((n // p) + 2) * p)
    k = 0
    while k * p < n:
        out[k * p : (k + 1) * p] = buf
        buf = 0.996 * 0.5 * (buf + np.roll(buf, -1))
        k += 1
    return out[:n] * env_adsr(n, 0.002, 0.0, 1.0, 0.05) * 0.6


def pizz(midi, dur=0.45):
    """pizzicato string: short bright pluck with a body resonance"""
    x = ks_pluck(midi, dur, bright=0.35, seed=int(midi))
    t = np.arange(len(x)) / SR
    return x * np.exp(-t * 6)


def glock(midi, dur=1.4):
    """glockenspiel: bright inharmonic bar partials"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(midi)
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) for r, a, d in [(1, 1, 3.5), (2.76, 0.35, 7), (5.4, 0.15, 12)])
    return x * env_adsr(n, 0.001, 0.0, 1.0, 0.1) * 0.3


def reed(midi, dur=0.5):
    """soft reed (clarinet-ish): odd harmonics + a little breath"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(midi) * (1 + 0.004 * np.sin(2 * np.pi * 5 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(k * ph) / k for k in (1, 3, 5, 7))
    return x * env_adsr(n, 0.04, 0.05, 0.8, 0.12) * 0.25


def strings(midis, dur, rng=None, attack=0.6):
    """string section: detuned saw stack with vibrato, slow bow attack"""
    rng = rng or np.random.default_rng(5)
    n = int((dur + 0.8) * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for m in midis:
        for v, cents in enumerate((-7, 0, 7)):
            f = hz(m) * 2 ** (cents / 1200) * (1 + 0.003 * np.sin(2 * np.pi * (5.0 + v * 0.3) * t + v))
            ph = 2 * np.pi * np.cumsum(f) / SR + rng.uniform(0, 6.28)
            for k in range(1, 11):
                if hz(m) * k > 9000:
                    break
                x += np.sin(k * ph) / k * np.exp(-(k - 1) * 0.3)
    return x / (3 * max(1, len(midis))) * env_adsr(n, attack, 0.3, 0.85, 0.8)


# ---------------- mixing helpers ----------------
def place(buf, x, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= buf.shape[0]:
        return
    j = min(buf.shape[0], i + len(x))
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[i:j, 0] += x[: j - i] * gain * l
    buf[i:j, 1] += x[: j - i] * gain * r


def reverb(x, rt60=2.6, mix=0.28, seed=3):
    """Stereo convolution reverb with decorrelated exponentially decaying noise IRs."""
    rng = np.random.default_rng(seed)
    n = int(rt60 * SR)
    t = np.arange(n) / SR
    decay = np.exp(-6.9 * t / rt60)
    out = np.zeros_like(x)
    for ch in range(2):
        ir = rng.standard_normal(n) * decay
        # darken the tail
        spec = np.fft.rfft(ir)
        fr = np.fft.rfftfreq(n, 1 / SR)
        ir = np.fft.irfft(spec / (1 + (fr / 4500) ** 2), n)
        ir /= np.sqrt(np.sum(ir**2))
        out[:, ch] = fftconvolve(x[:, ch], ir)[: len(x)]
    return x * (1 - mix) + out * mix * 1.4


def delay(x, time, fb=0.35, mix=0.3):
    d = int(time * SR)
    y = x.copy()
    for k in range(1, 5):
        g = (fb**k) * mix
        sh = d * k
        if sh >= len(x):
            break
        # ping-pong: swap channels on odd taps
        src = x[:, ::-1] if k % 2 else x
        y[sh:] += src[: len(x) - sh] * g
    return y


# ---------------- harmony ----------------
PROGRESSIONS = {
    # degrees as (root offset from key, chord intervals) — lydian/major colours, no drama
    "curiosity": [(0, [0, 4, 7, 11, 14]), (9, [0, 3, 7, 10]), (5, [0, 4, 7, 11]), (7, [0, 4, 7, 9])],  # Imaj9 – vi7 – IVmaj7 – V6
    "underscore": [(0, [0, 7, 11, 14]), (5, [0, 7, 11, 16]), (9, [0, 7, 10, 14]), (5, [0, 4, 7, 14])],  # open voicings
    "wonder": [(0, [0, 4, 7, 14]), (7, [0, 5, 7, 14]), (9, [0, 3, 7, 14]), (5, [0, 4, 7, 11, 18])],  # I – Vsus – vi add9 – IV(#11)
    "playful": [(0, [0, 4, 7]), (5, [0, 4, 7]), (7, [0, 4, 7, 10]), (0, [0, 4, 7, 9])],  # I – IV – V7 – I6: bright, light
}


def compose(cue="curiosity", seconds=60.0, bpm=96, key="D", seed=1):
    rng = np.random.default_rng(seed)
    beat = 60 / bpm
    bar = beat * 4
    root = 48 + NOTE[key]  # C3-based
    prog = PROGRESSIONS[cue]
    nbars = int(np.ceil(seconds / bar))
    total = nbars * bar + 4
    buf = np.zeros((int(total * SR), 2))
    pads = np.zeros_like(buf)
    plk = np.zeros_like(buf)

    # sections (in bars, loop of 32 bars): intro 0-3, main 4-15, breath 16-19, main 20-27, outro 28-31
    def section(b):
        p = b % 32
        if nbars - b <= 4:
            return "outro"
        if p < 4 and b < 4:
            return "intro"
        if 16 <= p < 20:
            return "breath"
        return "main"

    for b in range(nbars):
        t0 = b * bar
        deg, chord = prog[(b // 2) % len(prog)]  # 2 bars per chord
        base = root + deg
        sec = section(b)
        # pads every chord change
        if b % 2 == 0:
            notes = [base + 12 + c for c in chord]
            place(pads, pad(notes, bar * 2, rng, bright=0.45 if cue != "curiosity" else 0.55), t0, 0.55 if sec != "intro" else 0.45)
            place(buf, sub(base - 12, bar * 2), t0, 0.5 if sec in ("main",) else 0.25)
        # instruments
        if cue == "curiosity" and sec in ("main", "breath"):
            arp = [base + 24 + c for c in chord] + [base + 36 + chord[0]]
            pattern = [0, 2, 1, 3, 2, 4, 1, 3]  # 8th notes
            for i in range(8):
                n = arp[pattern[i] % len(arp)]
                place(plk, pluck(n, 0.5, bright=0.7), t0 + i * beat / 2, 0.32 if sec == "main" else 0.18, pan=(-0.35 if i % 2 else 0.35))
            if b % 4 == 0:
                place(buf, bell(base + 36 + chord[-1], 3.5), t0 + beat * 2, 0.22, pan=0.2)
        if cue == "underscore":
            if sec != "intro":
                for i in range(4):  # one soft pluck per beat, low and muted
                    place(plk, pluck(base + 24 + chord[i % len(chord)], 0.45, bright=0.35), t0 + i * beat, 0.16, pan=(-0.25 if i % 2 else 0.25))
            if b % 4 == 2:
                place(buf, bell(base + 36 + chord[1], 4.0), t0 + beat, 0.16, pan=-0.2)
        if cue == "wonder":
            if b % 2 == 0 and sec != "intro":
                for k, c in enumerate(chord[:4]):
                    place(buf, epiano(base + 24 + c, bar * 2, vel=0.6), t0 + k * 0.03, 0.42, pan=(k - 1.5) * 0.15)
            if sec == "main":
                for i in (0, 3, 6):
                    place(plk, pluck(base + 36 + chord[(b + i) % len(chord)], 0.6, bright=0.5), t0 + i * beat / 2, 0.14, pan=0.3)
        if cue == "playful":
            # pizzicato walking pattern + glockenspiel sparkle + a soft reed line + string bed
            if b % 2 == 0:
                place(pads, strings([base + 12 + c for c in chord], bar * 2, rng), t0, 0.35)
            if sec != "intro":
                for i, deg in enumerate([0, 2, 1, 2, 0, 2, 1, 3]):
                    place(plk, pizz(base + 24 + chord[deg % len(chord)], 0.4), t0 + i * beat / 2, 0.42, pan=(-0.3 if i % 2 else 0.3))
            if sec == "main" and b % 2 == 1:
                for i, deg in enumerate([2, 1, 0]):
                    place(buf, glock(base + 48 + chord[deg % len(chord)], 1.2), t0 + i * beat, 0.25, pan=0.25)
            if sec == "breath" and b % 2 == 0:
                place(buf, reed(base + 24 + chord[-1], bar * 1.5), t0 + beat, 0.4, pan=-0.2)
        # light pulse (main only): soft kick on 1 and 3, ticks on offbeats — Branch/Kurzgesagt "movement"
        if sec == "main" and cue in ("curiosity", "wonder", "playful"):
            for i in (0, 2):
                place(buf, soft_kick(), t0 + i * beat, 0.35)
            for i in range(4):
                place(buf, tick(rng), t0 + i * beat + beat / 2, 0.5, pan=0.15)
        if sec == "main" and cue == "underscore" and b % 2 == 0:
            place(buf, soft_kick(), t0, 0.22)

    # airy swell for 'wonder' at the midpoint
    if cue == "wonder":
        mid = (nbars // 2) * bar
        n = int(bar * 2 * SR)
        noise = rng.standard_normal(n)
        spec = np.fft.rfft(noise)
        fr = np.fft.rfftfreq(n, 1 / SR)
        spec *= np.exp(-0.5 * (np.log2(np.maximum(fr, 1) / 3000) / 1.2) ** 2)
        sw = np.fft.irfft(spec, n) * np.linspace(0, 1, n) ** 2
        place(buf, sw / np.max(np.abs(sw)) * 0.15, mid - bar * 2, 1.0)

    mix = buf + reverb(pads, rt60=3.2, mix=0.35) + delay(plk, beat * 0.75, fb=0.38, mix=0.35)
    mix = reverb(mix, rt60=2.0, mix=0.18, seed=9)
    mix = mix[: int((seconds + 2.5) * SR)]
    fade = int(3.0 * SR)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.6
    mix[: int(0.05 * SR)] *= np.linspace(0, 1, int(0.05 * SR))[:, None]
    peak = np.max(np.abs(mix)) or 1
    return (mix / peak * 0.707).astype(np.float32)  # −3 dBFS


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--cue", default="curiosity", choices=list(PROGRESSIONS))
    ap.add_argument("--seconds", type=float, default=60)
    ap.add_argument("--bpm", type=float, default=96)
    ap.add_argument("--key", default="D")
    ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    jobs = [("curiosity", 96, "D"), ("underscore", 84, "F"), ("wonder", 76, "A")] if a.demo else [(a.cue, a.bpm, a.key)]
    for cue, bpm, key in jobs:
        x = compose(cue, a.seconds, bpm, key, a.seed)
        f = a.out / f"{cue}-{int(a.seconds)}s.wav"
        sf.write(f, x, SR)
        print(f"  ✓ {f}  ({len(x) / SR:.1f} s, {bpm} bpm, key {key})")


if __name__ == "__main__":
    main()
