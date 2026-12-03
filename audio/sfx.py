"""
Explainer Studio SFX synthesiser — procedural, royalty-free, deterministic (seeded).

  python sfx.py --out <dir>            write every sound as <name>.wav (48 kHz mono)
  python sfx.py --out <dir> --reel     also write reel.wav: each sound announced by Kokoro, then played

House rule (docs/guide/styles/branch-dark.md): 80% subtle (whoosh, tick, hum, riser, blip), 20% punchy (impact, storm, error).
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 48000
rng = np.random.default_rng(7)
sys.stdout.reconfigure(encoding="utf-8")


def t(sec):
    return np.arange(int(sec * SR)) / SR


def env(n, attack, release, curve=2.0):
    """attack/release in seconds, smooth power curves."""
    e = np.ones(n)
    a = max(1, int(attack * SR))
    r = max(1, int(release * SR))
    e[:a] = np.linspace(0, 1, a) ** curve
    e[-r:] = np.minimum(e[-r:], np.linspace(1, 0, r) ** curve)
    return e


def onepole_lp(x, cutoff):
    """one-pole low-pass; cutoff may be an array (Hz). Constant cutoffs use scipy (vectorised, ~100x faster)."""
    if np.ndim(cutoff) == 0:
        from scipy.signal import lfilter

        a1 = float(np.exp(-2 * np.pi * cutoff / SR))
        return lfilter([1 - a1], [1, -a1], x)
    cutoff = np.broadcast_to(cutoff, x.shape)
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    s = 0.0
    for i in range(len(x)):
        s = (1 - a[i]) * x[i] + a[i] * s
        y[i] = s
    return y


def shaped_noise(dur, center, width_oct=0.8, tilt=0.0):
    """Noise whose spectrum is a smooth band around center(t) Hz (log-Gaussian, width in octaves).
    STFT overlap-add with random phases: steep, hiss-free bands at numpy speed."""
    n = int(dur * SR)
    N, hop = 2048, 512
    win = np.hanning(N)
    f = np.fft.rfftfreq(N, 1 / SR)
    f[0] = 1.0
    out = np.zeros(n + N)
    frames = n // hop + 1
    for k in range(frames):
        tk = k * hop / SR
        c = center(tk) if callable(center) else center
        mag = np.exp(-0.5 * (np.log2(f / c) / width_oct) ** 2) * (f / c) ** tilt
        spec = mag * np.exp(1j * rng.uniform(0, 2 * np.pi, len(f)))
        out[k * hop : k * hop + N] += np.fft.irfft(spec) * win
    return out[:n]


def bandpass(x, lo, hi):
    return onepole_lp(x, hi) - onepole_lp(x, lo)


def norm(x, peak=0.8):
    m = np.max(np.abs(x)) or 1
    return x * (peak / m)


def reverb(x, size=0.35, mix=0.25):
    """cheap stereo-less reverb: a few damped comb taps."""
    out = x.copy()
    for d, g in [(0.029, 0.5), (0.037, 0.45), (0.041, 0.4), (0.053, 0.35)]:
        k = int(d * SR / size * 0.35)
        y = np.zeros(len(x) + k * 8)
        for j in range(1, 8):
            y[j * k : j * k + len(x)] += x * (g**j)
        out = np.pad(out, (0, len(y) - len(out)))
        out += onepole_lp(y, 3500) * mix
    return out


# ---------- subtle (the 80%) ----------
def whoosh_soft(dur=1.1):
    n = int(dur * SR)
    x = shaped_noise(dur, lambda tk: 500 + 1700 * np.sin(np.pi * tk / dur) ** 2, 0.7)
    return norm(x * env(n, dur * 0.55, dur * 0.45, 1.6), 0.5)


def whoosh_camera(dur=2.2):
    n = int(dur * SR)
    x = shaped_noise(dur, lambda tk: 220 + 520 * np.sin(np.pi * tk / dur) ** 1.5, 0.9)
    return norm(x * env(n, dur * 0.5, dur * 0.5, 1.3), 0.45)


def tick_label(dur=0.09):
    tt = t(dur)
    x = np.sin(2 * np.pi * 2900 * tt) * np.exp(-tt * 70) + 0.4 * np.sin(2 * np.pi * 5200 * tt) * np.exp(-tt * 120)
    return norm(x, 0.35)


def click_soft(dur=0.06):
    tt = t(dur)
    x = onepole_lp(rng.standard_normal(len(tt)), 4000) * np.exp(-tt * 110)
    return norm(x, 0.35)


def blip_data(dur=0.22, f=1320):
    tt = t(dur)
    x = np.sin(2 * np.pi * f * tt + 2 * np.sin(2 * np.pi * 7 * tt)) * env(len(tt), 0.005, 0.18)
    return norm(reverb(x, mix=0.18), 0.35)


def hum_signal(dur=2.5):
    tt = t(dur)
    base = 110
    x = sum(np.sin(2 * np.pi * base * k * tt + k) / k**1.4 for k in range(1, 7))
    x *= 0.8 + 0.2 * np.sin(2 * np.pi * 0.7 * tt)
    x = onepole_lp(x, 900)
    return norm(x * env(len(tt), 0.5, 0.8), 0.3)


def riser_airy(dur=2.6):
    n = int(dur * SR)
    x = shaped_noise(dur, lambda tk: 350 * (12 ** (tk / dur)), 0.6) * np.linspace(0, 1, n) ** 2.2
    tone = np.sin(2 * np.pi * np.cumsum(np.geomspace(220, 880, n)) / SR) * np.linspace(0, 1, n) ** 3 * 0.25
    return norm((x + tone) * env(n, 0.02, 0.06), 0.45)


def packet_travel(dur=1.4):
    """soft 'zip' that rises as a packet moves along a cable."""
    n = len(t(dur))
    f = np.geomspace(500, 1600, n)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR)
    shimmer = shaped_noise(dur, lambda tk: 1800 + 1800 * tk / dur, 0.5) * 0.4
    return norm((tone * 0.4 + shimmer) * env(n, 0.25, 0.4, 1.5), 0.35)


def arrive_chime(dur=1.2):
    tt = t(dur)
    x = sum(np.sin(2 * np.pi * f * tt) * np.exp(-tt * d) for f, d in [(880, 4), (1320, 5), (1760, 7)])
    return norm(reverb(x, mix=0.3), 0.4)


# ---------- punchy (the 20%) ----------
def impact_deep(dur=2.0):
    tt = t(dur)
    f = 38 + 70 * np.exp(-tt * 9)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 2.2)
    crack = onepole_lp(rng.standard_normal(len(tt)), 2500) * np.exp(-tt * 40) * 0.6
    return norm(reverb(body + crack, size=0.6, mix=0.35), 0.9)


def error_buzz(dur=0.5):
    tt = t(dur)
    x = np.sign(np.sin(2 * np.pi * 110 * tt)) * 0.5 + np.sin(2 * np.pi * 116 * tt) * 0.5
    x = onepole_lp(x, 1400) * env(len(tt), 0.01, 0.12)
    gate = (np.sin(2 * np.pi * 9 * tt) > -0.3).astype(float)
    return norm(x * gate, 0.55)


def storm_swell(dur=3.0):
    """broadcast storm: many overlapping blips accelerating."""
    n = len(t(dur))
    out = np.zeros(n)
    times = np.cumsum(np.geomspace(0.25, 0.012, 120))
    times = times[times < dur - 0.3]
    for k, s in enumerate(times):
        b = blip_data(0.18, f=900 + (k * 37) % 900)
        i = int(s * SR)
        out[i : i + len(b)] += b[: n - i]
    out += norm(shaped_noise(dur, lambda tk: 300 * (10 ** (tk / dur)), 0.9), 0.3) * np.linspace(0, 1, n) ** 2
    return norm(out * env(n, 0.05, 0.2), 0.85)


# ---------- added 2026-11-26 (ideas from claude-animation-skills audio.py, MIT; re-implemented) ----------
def _bp(x, lo, hi, order=2):
    from scipy.signal import butter, lfilter

    b, a = butter(order, [lo / (SR / 2), min(hi / (SR / 2), 0.99)], "band")
    return lfilter(b, a, x)


def thud(dur=0.45):
    tt = t(dur)
    f = 70 * (1 + 1.5 * np.exp(-tt * 30))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 12) + onepole_lp(rng.standard_normal(len(tt)), 900) * np.exp(-tt * 40) * 0.6
    return norm(x, 0.7)


def clang(dur=1.2):
    """metal hit: inharmonic partials + bright click + body thud"""
    tt = t(dur)
    x = sum(a * np.sin(2 * np.pi * 520 * r * tt + k) * np.exp(-tt * d) for k, (r, a, d) in enumerate([(1, 1, 5), (2.76, 0.6, 7), (5.4, 0.4, 10), (8.9, 0.25, 14), (1.5, 0.5, 6)]))
    x = x * 0.5 + _bp(rng.standard_normal(len(tt)), 2000, 9000) * np.exp(-tt * 60) * 0.5
    th = thud()
    x[: len(th)] += th[: len(x)] * 0.5
    return norm(reverb(x, mix=0.2), 0.7)


def pop(dur=0.12):
    tt = t(dur)
    f = 900 * np.exp(-tt * 18) + 300
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 38), 0.5)


def boing(dur=0.6):
    tt = t(dur)
    f = 220 * (1 + 0.35 * np.sin(2 * np.pi * 9 * tt) * np.exp(-tt * 4))
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 5), 0.5)


def tweet(dur=0.35):
    tt = t(dur)
    f = 2600 + 1400 * np.sin(2 * np.pi * 12 * tt) * np.exp(-tt * 3)
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(tt), 0.01, 0.2), 0.35)


def scribble(dur=0.35):
    """pen / chalk stroke: band-limited noise with a jittery amplitude"""
    tt = t(dur)
    x = _bp(rng.standard_normal(len(tt)), 1800, 6500) * (0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 23 * tt)))
    return norm(x * env(len(tt), 0.02, 0.08), 0.3)


def sparkle(dur=1.2):
    """cluster of tiny high chimes"""
    out = np.zeros(int(dur * SR))
    for k in range(9):
        f0 = 2200 + (k * 397) % 2400
        tt = t(0.4)
        c = np.sin(2 * np.pi * f0 * tt) * np.exp(-tt * 14)
        i = int((k * 0.09 + rng.uniform(0, 0.03)) * SR)
        out[i : i + len(c)] += c[: len(out) - i]
    return norm(reverb(out, mix=0.3), 0.35)


def waves(dur=4.0):
    n = int(dur * SR)
    x = shaped_noise(dur, 500, 1.4) * (0.55 + 0.45 * np.sin(2 * np.pi * np.arange(n) / SR / 3.2) ** 2)
    return norm(x * env(n, 0.6, 0.9), 0.35)


def heartbeat(dur=1.6):
    out = np.zeros(int(dur * SR))
    for at, g in [(0.0, 1.0), (0.22, 0.7), (0.8, 1.0), (1.02, 0.7)]:
        tt = t(0.25)
        b = np.sin(2 * np.pi * 55 * tt) * np.exp(-tt * 18) * g
        i = int(at * SR)
        out[i : i + len(b)] += b[: len(out) - i]
    return norm(out, 0.6)


SOUNDS = {
    "thud": (thud, "punchy"),
    "clang": (clang, "punchy"),
    "pop": (pop, "subtle"),
    "boing": (boing, "subtle"),
    "tweet": (tweet, "subtle"),
    "scribble": (scribble, "subtle"),
    "sparkle": (sparkle, "subtle"),
    "waves": (waves, "subtle"),
    "heartbeat": (heartbeat, "punchy"),
    "whoosh-soft": (whoosh_soft, "subtle"),
    "whoosh-camera": (whoosh_camera, "subtle"),
    "tick-label": (tick_label, "subtle"),
    "click-soft": (click_soft, "subtle"),
    "blip-data": (blip_data, "subtle"),
    "hum-signal": (hum_signal, "subtle"),
    "riser-airy": (riser_airy, "subtle"),
    "packet-travel": (packet_travel, "subtle"),
    "arrive-chime": (arrive_chime, "subtle"),
    "impact-deep": (impact_deep, "punchy"),
    "error-buzz": (error_buzz, "punchy"),
    "storm-swell": (storm_swell, "punchy"),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--reel", action="store_true")
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    clips = {}
    for name, (fn, kind) in SOUNDS.items():
        x = fn().astype(np.float32)
        sf.write(a.out / f"{name}.wav", x, SR)
        clips[name] = (x, kind)
        print(f"  ✓ {name} ({kind})")
    if a.reel:
        sys.path.insert(0, str(Path(__file__).parent))
        import tts  # noqa: E402

        parts = []
        for name, (x, kind) in clips.items():
            say, _ = tts.kokoro().create(f"{name.replace('-', ' ')}. {kind}.", voice="am_michael", speed=1.0, lang="en-us")
            say = np.interp(np.arange(0, len(say), 24000 / SR), np.arange(len(say)), say)  # 24k → 48k
            parts += [say * 0.6, np.zeros(int(0.35 * SR)), x, np.zeros(int(0.9 * SR))]
        sf.write(a.out / "reel.wav", np.concatenate(parts).astype(np.float32), SR)
        print(f"✔ reel {a.out / 'reel.wav'}")


if __name__ == "__main__":
    main()
