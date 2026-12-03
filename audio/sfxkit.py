"""
es sfx: a studio-grade sound-effects synthesiser that an agent drives with numbers, not ears.

  es sfx list                              every preset, one line each (category, what it's for)
  es sfx make whoosh --out w.wav           render a preset (--dur --pitch --seed --variants N --set key=value)
  es sfx recipe whoosh > my.json           print a preset as an editable recipe ...
  es sfx make my.json --out mine.wav       ... and render your own sound from layers (docs/guide/SFX-TOOLKIT.md)
  es sfx measure a.wav [b.wav ...]         loudness, true peak, length, brightness, hit time, stereo, problems
  es sfx look a.wav [b.wav] --out s.png    spectrogram + waveform image, so an agent can *see* a sound
  es sfx pack motion [--per 4]             generate the motion-graphics library into assets/sfx/lib/motion-*

48 kHz, 64-bit float inside, 24-bit stereo WAV out. Free and offline: no model, no network, no credits. Every sound
is seeded, so the same recipe + seed gives the same bytes on every machine (that's why the pack isn't in git).
"""

from __future__ import annotations

import argparse
import json
import struct
import sys
import zlib
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 48000
ROOT = Path(__file__).resolve().parent.parent
LIB = ROOT / "assets" / "sfx" / "lib"


class RecipeError(ValueError):
    pass


def db(v):
    return 10.0 ** (np.asarray(v, float) / 20.0)


def to_db(v, floor=-120.0):
    return float(max(floor, 20.0 * np.log10(max(float(v), 1e-12))))


# ---- parameter curves ----------------------------------------------------------------------------------------------
_EASE = {
    "lin": lambda f: f,
    "in": lambda f: f**3,
    "out": lambda f: 1 - (1 - f) ** 3,
    "inout": lambda f: np.where(f < 0.5, 4 * f**3, 1 - (-2 * f + 2) ** 3 / 2),
    "expo": lambda f: np.where(f <= 0, 0.0, 2.0 ** (10 * f - 10)),
}


def curve(spec, n: int, log: bool = False, scale: float = 1.0) -> np.ndarray:
    """A parameter over n samples. 5 | [a, b, c] (evenly spaced) | [[sec, v], ...] | {"pts": any of those, "ease": in|out|inout|expo}.
    log=True interpolates in log space (pitches and cut-offs glide the way ears hear them)."""
    ease = "lin"
    if isinstance(spec, dict):
        ease = spec.get("ease", "lin")
        if ease not in _EASE:
            raise RecipeError(f"unknown ease {ease!r} (in, out, inout, expo, lin)")
        spec = spec["pts"]
    if np.isscalar(spec):
        return np.full(n, float(spec) * scale)
    spec = list(spec)
    if not spec:
        raise RecipeError("empty curve")
    if isinstance(spec[0], (list, tuple)):
        ts = np.array([p[0] for p in spec], float) * SR
        vs = np.array([p[1] for p in spec], float)
    else:
        vs = np.array(spec, float)
        ts = np.linspace(0, max(n - 1, 1), len(vs))
    vs = vs * scale
    if len(vs) == 1:
        return np.full(n, vs[0])
    x = np.arange(n, dtype=float)
    i = np.clip(np.searchsorted(ts, x, side="right") - 1, 0, len(ts) - 2)
    f = np.clip((x - ts[i]) / np.maximum(ts[i + 1] - ts[i], 1e-9), 0, 1)
    f = _EASE[ease](f)
    v0, v1 = vs[i], vs[i + 1]
    if log:
        lo0, lo1 = np.log(np.maximum(v0, 1e-6)), np.log(np.maximum(v1, 1e-6))
        return np.exp(lo0 + (lo1 - lo0) * f)
    return v0 + (v1 - v0) * f


def envelope(spec, n: int) -> np.ndarray:
    """{"a": attack s, "ca": attack curve (1 linear, >1 slow start), "hold": s, "decay": s to -60 dB (percussive),
    "r": release s, "cr": release curve}  or  [[sec, dB], ...] breakpoints."""
    if spec is None:
        spec = {}
    if isinstance(spec, list):
        return db(curve(spec, n))
    a = max(1, int(spec.get("a", 0.004) * SR))
    r = max(1, int(spec.get("r", 0.01) * SR))
    e = np.ones(n)
    if "decay" in spec:
        tt = np.arange(n) / SR - spec.get("a", 0.004) - spec.get("hold", 0.0)
        e = np.exp(-6.9078 * np.maximum(tt, 0) / max(spec["decay"], 1e-4))
    a, r = min(a, n), min(r, n)
    e[:a] *= np.linspace(0, 1, a) ** spec.get("ca", 1.0)
    e[n - r :] *= np.linspace(1, 0, r) ** spec.get("cr", 2.0)
    return e


# ---- sources ---------------------------------------------------------------------------------------------------------
def colored_noise(n: int, color: str, rng) -> np.ndarray:
    slopes = {"white": 0, "pink": -1, "brown": -2, "blue": 1, "violet": 2}
    if color not in slopes:
        raise RecipeError(f"unknown noise color {color!r} ({', '.join(slopes)})")
    w = rng.standard_normal(n)
    if slopes[color] == 0:
        return w / (np.std(w) + 1e-12)
    W = np.fft.rfft(w)
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = f[1] if n > 2 else 1.0
    W *= (np.maximum(f, 20.0) / 1000.0) ** (slopes[color] / 2)
    x = np.fft.irfft(W, n)
    return x / (np.std(x) + 1e-12)


def _polyblep(t, dt):
    y = np.zeros_like(t)
    m = t < dt
    x = t[m] / dt[m]
    y[m] = x + x - x * x - 1
    m = t > 1 - dt
    x = (t[m] - 1) / dt[m]
    y[m] = x * x + x + x + 1
    return y


def osc(wave: str, freq: np.ndarray, rng, pw: float = 0.5, pm=None) -> np.ndarray:
    """Band-limited oscillator (PolyBLEP saw/square) with a gliding frequency array; pm = phase modulation (cycles)."""
    ph = (rng.random() + np.cumsum(freq) / SR) % 1.0
    if pm is not None:
        ph = (ph + pm) % 1.0
    dt = np.clip(np.abs(freq) / SR, 1e-9, 0.5)
    if wave == "sine":
        return np.sin(2 * np.pi * ph)
    if wave == "saw":
        return 2 * ph - 1 - _polyblep(ph, dt)
    if wave in ("square", "pulse"):
        return np.where(ph < pw, 1.0, -1.0) + _polyblep(ph, dt) - _polyblep((ph - pw) % 1.0, dt)
    if wave == "tri":
        return 2 * np.abs(2 * ph - 1) - 1
    raise RecipeError(f"unknown wave {wave!r} (sine, tri, saw, square, pulse)")


def _pan(x: np.ndarray, pan) -> np.ndarray:
    """Constant-power pan of a mono signal: -1 left, 0 centre, 1 right (pan may be an array)."""
    th = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(th), x * np.sin(th)], axis=1)


def _decorrelate(x: np.ndarray, rng) -> np.ndarray:
    """A phase-scrambled copy (same spectrum, ~uncorrelated): velvet-noise FIR, 25 ms."""
    L = int(0.025 * SR)
    h = np.zeros(L)
    idx = rng.choice(L, 24, replace=False)
    h[idx] = rng.choice([-1.0, 1.0], 24) * np.exp(-np.sort(idx) / L * 3)
    h /= np.sqrt(np.sum(h**2))
    return signal.fftconvolve(x, h)[: len(x)]


def src_noise(L, n, rng, sc):
    st = []
    for _ch in range(2):
        x = colored_noise(n, L.get("color", "white"), rng)
        if "band" in L:
            b = L["band"]
            fc = curve(b["freq"], n, log=True, scale=sc)
            x = stft_gain(x, lambda f, idx, fc=fc, w=b.get("oct", 1.0) / 2: np.exp(-0.5 * (np.log2(np.maximum(f, 1)[None, :] / fc[idx][:, None]) / w) ** 2))
            x /= np.std(x) + 1e-12
        st.append(x)
    w = L.get("width", 0.5)  # noise is naturally wide: independent channels, mixed toward the middle by width
    mid, side = (st[0] + st[1]) / 2, (st[0] - st[1]) / 2
    return np.stack([mid + side * w, mid - side * w], axis=1) / np.sqrt(0.5 + 0.5 * w * w)


def src_tone(L, n, rng, sc):
    f = curve(L.get("freq", 440), n, log=True, scale=sc)
    if "vibrato" in L:
        v = L["vibrato"]
        lfo = np.sin(2 * np.pi * np.cumsum(curve(v.get("rate", 6), n)) / SR)
        f = f * 2.0 ** (curve(v.get("depth", 0.3), n) * lfo / 12)
    pm = None
    if "fm" in L:
        m = L["fm"]
        pm = curve(m.get("index", 1.0), n) * np.sin(2 * np.pi * np.cumsum(f * m.get("ratio", 2.0)) / SR) / (2 * np.pi)
    wave = L.get("wave", "sine")
    if "partials" in L:  # additive: [[ratio, amp, decay s], ...] (bells, metal, glass: inharmonic ratios)
        tt = np.arange(n) / SR
        x = np.zeros(n)
        for p in L["partials"]:
            ratio, amp = p[0], p[1]
            dec = p[2] if len(p) > 2 else 1e9
            fr = f * ratio
            x += amp * osc("sine", np.where(fr < SR / 2 - 500, fr, 0), rng, pm=pm) * np.exp(-6.9078 * tt / dec)
        return _pan(x, 0)
    u = L.get("unison")
    if not u:
        return _pan(osc(wave, f, rng, L.get("pw", 0.5), pm), 0)
    voices, det, spread = int(u.get("voices", 3)), u.get("detune", 12), u.get("spread", 0.8)
    out = np.zeros((n, 2))
    for k in range(voices):
        pos = 0 if voices == 1 else k / (voices - 1) * 2 - 1
        out += _pan(osc(wave, f * 2.0 ** (pos * det / 1200), rng, L.get("pw", 0.5), pm), pos * spread)
    return out / np.sqrt(voices)


def src_grains(L, n, rng, sc):
    """Many tiny sounds: sparkle, glitter, data, crackle, ticks. density = grains/s (curve)."""
    dens = np.maximum(curve(L.get("density", 30), n), 0)
    cum = np.cumsum(dens) / SR
    k = rng.poisson(cum[-1]) if cum[-1] > 0 else 0
    times = np.searchsorted(cum, np.sort(rng.random(k) * cum[-1]))
    fc = curve(L.get("freq", 3000), n, log=True, scale=sc)
    gl0, gl1 = L.get("glen", [0.01, 0.04])
    spread, wave, pans = L.get("spread", 1.0), L.get("wave", "sine"), L.get("pan_spread", 0.9)
    out = np.zeros((n, 2))
    for t0 in times:
        g = max(8, int(rng.uniform(gl0, gl1) * SR))
        g = min(g, n - t0)
        if g < 8:
            continue
        if wave == "click":  # a tiny decaying burst (a lone sample would be all peak, no body)
            s = rng.standard_normal(g) * np.exp(-np.arange(g) / max(1.0, g / 4))
        else:
            fr = fc[t0] * 2.0 ** (spread * rng.uniform(-1, 1))
            tt = np.arange(g) / SR
            s = np.sin(2 * np.pi * min(fr, SR / 2 - 1000) * tt + rng.random() * 6.28) if wave == "sine" else rng.standard_normal(g)
            s *= np.exp(-tt / (g / SR / 3)) * np.minimum(1, np.arange(g) / max(1, int(0.0015 * SR))) if L.get("perc", True) else np.hanning(g)
        out[t0 : t0 + g] += _pan(s * rng.uniform(0.35, 1.0), rng.uniform(-pans, pans))
    return out


def src_sample(L, n, rng, sc):
    p = Path(L["file"])
    if not p.is_absolute():
        p = ROOT / p
    if not p.exists():
        raise RecipeError(f"sample not found: {p}")
    x, sr = sf.read(p, always_2d=True)
    if sr != SR:
        x = signal.resample_poly(x, SR, sr, axis=0)
    x = x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, axis=1)
    if L.get("reverse"):
        x = x[::-1]
    out = np.zeros((n, 2))
    out[: min(n, len(x))] = x[:n]
    return out


SOURCES = {"noise": src_noise, "tone": src_tone, "grains": src_grains, "sample": src_sample}


# ---- filters ---------------------------------------------------------------------------------------------------------
def rbj(kind: str, f, q=0.707, gain=0.0):
    """RBJ cookbook biquads, vectorised over f. Returns b, a with shape (..., 3), a0 = 1."""
    w = 2 * np.pi * np.clip(np.asarray(f, float), 10, SR * 0.49) / SR
    cw, sw = np.cos(w), np.sin(w)
    al = sw / (2 * q)
    A = 10 ** (gain / 40)
    one = np.ones_like(w)
    if kind == "lp":
        b, a = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2], [1 + al, -2 * cw, 1 - al]
    elif kind == "hp":
        b, a = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2], [1 + al, -2 * cw, 1 - al]
    elif kind == "bp":
        b, a = [al, 0 * w, -al], [1 + al, -2 * cw, 1 - al]
    elif kind == "notch":
        b, a = [one, -2 * cw, one], [1 + al, -2 * cw, 1 - al]
    elif kind == "peak":
        b, a = [1 + al * A, -2 * cw, 1 - al * A], [1 + al / A, -2 * cw, 1 - al / A]
    elif kind in ("lowshelf", "highshelf"):
        s = 2 * np.sqrt(A) * al
        if kind == "lowshelf":
            b = [A * ((A + 1) - (A - 1) * cw + s), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - s)]
            a = [(A + 1) + (A - 1) * cw + s, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - s]
        else:
            b = [A * ((A + 1) + (A - 1) * cw + s), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - s)]
            a = [(A + 1) - (A - 1) * cw + s, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - s]
    else:
        raise RecipeError(f"unknown filter {kind!r} (lp, hp, bp, notch, peak, lowshelf, highshelf)")
    b, a = np.stack(b, -1), np.stack(a, -1)
    return b / a[..., :1], a / a[..., :1]


NFFT, HOP = 1024, 256


def stft_gain(x: np.ndarray, gain_fn) -> np.ndarray:
    """Zero-phase, time-varying spectral gain: gain_fn(freqs, sample_index_per_frame) -> (frames, bins). No zipper noise."""
    n = len(x)
    f, t, Z = signal.stft(x, SR, window="hann", nperseg=NFFT, noverlap=NFFT - HOP)
    idx = np.clip((t * SR).astype(int), 0, n - 1)
    Z *= gain_fn(f, idx).T
    _, y = signal.istft(Z, SR, window="hann", nperseg=NFFT, noverlap=NFFT - HOP)
    out = np.zeros(n)
    out[: min(n, len(y))] = y[:n]
    return out


def apply_filter(x: np.ndarray, F: dict, sc: float) -> np.ndarray:
    kind, q, gain = F.get("type", "lp"), F.get("q", 0.707), F.get("gain", 0.0)
    order = max(1, int(F.get("slope", 12)) // 12)
    n = len(x)
    if np.isscalar(F.get("freq", 1000)):
        b, a = rbj(kind, F.get("freq", 1000) * sc, q, gain)
        y = x
        for _ in range(order):
            y = signal.lfilter(b, a, y, axis=0)
        return y
    fc = curve(F["freq"], n, log=True, scale=sc)

    def g(freqs, idx):
        b, a = rbj(kind, fc[idx], q, gain)
        z = np.exp(-1j * 2 * np.pi * freqs / SR)[None, :]
        H = (b[:, :1] + b[:, 1:2] * z + b[:, 2:3] * z * z) / (1 + a[:, 1:2] * z + a[:, 2:3] * z * z)
        return np.abs(H) ** order

    return np.stack([stft_gain(x[:, c], g) for c in range(x.shape[1])], axis=1)


# ---- effects ---------------------------------------------------------------------------------------------------------
def fx_drive(x, F, rng, sc):
    g, mode, mix = float(db(F.get("db", 9))), F.get("mode", "tanh"), F.get("mix", 1.0)
    up = signal.resample_poly(x, 4, 1, axis=0)  # 4x oversampled: no aliasing fizz
    if mode == "tanh":
        y = np.tanh(g * up) / np.tanh(g)
    elif mode == "soft":
        z = g * up
        y = z / (1 + np.abs(z)) * (1 + 1 / g)
    elif mode == "fold":
        y = np.sin(np.pi / 2 * g * up)
    else:
        raise RecipeError(f"unknown drive mode {mode!r} (tanh, soft, fold)")
    y = signal.resample_poly(y, 1, 4, axis=0)[: len(x)]
    return x * (1 - mix) + y * mix


def fx_crush(x, F, rng, sc):
    step = SR / F.get("rate", 12000)
    idx = np.minimum((np.floor(np.arange(len(x)) / step) * step).astype(int), len(x) - 1)
    q = 2 ** (F.get("bits", 8) - 1)
    y = np.round(x[idx] * q) / q
    return x * (1 - F.get("mix", 1.0)) + y * F.get("mix", 1.0)


def fx_delay(x, F, rng, sc):
    d, fb, mix, pp = int(F.get("time", 0.12) * SR), F.get("fb", 0.35), F.get("mix", 0.3), F.get("pingpong", True)
    wet = np.zeros_like(x)
    k, gk = 1, fb
    while gk > 1e-3 and k * d < len(x) and d > 0:
        sh = np.zeros_like(x)
        sh[k * d :] = x[: len(x) - k * d] * gk
        wet += sh[:, ::-1] if (pp and k % 2) else sh
        k, gk = k + 1, gk * fb
    return x + wet * mix


_IR_CACHE: dict = {}


def reverb_ir(size: float, damp: float, pre: float, seed: int) -> np.ndarray:
    """Stereo room impulse: early reflections + a dense tail whose highs die faster than its lows (like air and walls)."""
    key = (round(size, 3), round(damp, 3), round(pre, 4), seed)
    if key in _IR_CACHE:
        return _IR_CACHE[key]
    rng = np.random.default_rng(seed)
    n = int((size * 1.1 + pre) * SR) + 1
    tt = np.arange(n) / SR
    ir = np.zeros((n, 2))
    p0 = int(pre * SR)
    for ch in range(2):
        nz = rng.standard_normal(n)
        lo = signal.sosfilt(signal.butter(2, 500, "lp", fs=SR, output="sos"), nz)
        hi = signal.sosfilt(signal.butter(2, 4000, "hp", fs=SR, output="sos"), nz)
        mid = nz - lo - hi
        tail = lo * np.exp(-6.9 * tt / size) + mid * np.exp(-6.9 * tt / (size * 0.85)) + hi * np.exp(-6.9 * tt / max(size * damp, 0.02))
        tail *= np.minimum(1, tt / 0.012)  # the tail fades in after the early reflections
        ir[p0:, ch] = tail[: n - p0]
        for _ in range(10):  # early reflections in the first ~45 ms
            k = p0 + int(rng.uniform(0.003, 0.045) * SR)
            if k < n:
                ir[k, ch] += rng.uniform(0.3, 0.9) * rng.choice([-1, 1]) * 3
    ir /= np.sqrt(np.sum(ir**2) / 2) + 1e-12
    _IR_CACHE[key] = ir
    return ir


def fx_reverb(x, F, rng, sc):
    ir = reverb_ir(F.get("size", 1.0), F.get("damp", 0.4), F.get("pre", 0.012), int(F.get("seed", 3)))
    wet = np.stack([signal.fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in range(2)], axis=1)
    w = F.get("width", 1.0)
    m, s = (wet[:, 0] + wet[:, 1]) / 2, (wet[:, 0] - wet[:, 1]) / 2 * w
    wet = np.stack([m + s, m - s], axis=1)
    mix = F.get("mix", 0.2)
    return x * (1 - mix * 0.5) + wet * mix


def fx_comp(x, F, rng, sc):
    """Peak compressor with a soft knee; lookahead-free but click-free (gain smoothed both ways)."""
    th, ratio, knee = F.get("thresh", -18.0), F.get("ratio", 4.0), F.get("knee", 6.0)
    att, rel = max(1, int(F.get("attack", 0.003) * SR)), F.get("release", 0.12)
    lvl = 20 * np.log10(np.maximum(np.max(np.abs(x), axis=1), 1e-9))
    lvl = np.maximum(lvl, uniform_filter1d(lvl, att))  # peaks held for the attack time
    over = lvl - th
    gr = np.where(over <= -knee / 2, 0, np.where(over >= knee / 2, over * (1 - 1 / ratio), (over + knee / 2) ** 2 / (2 * knee) * (1 - 1 / ratio)))
    a = np.exp(-1 / (rel * SR))
    gr = signal.lfilter([1 - a], [1, -a], gr)
    return x * db(-gr + F.get("makeup", 0.0))[:, None]


def fx_widen(x, F, rng, sc):
    m, s = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2
    extra = signal.sosfilt(signal.butter(2, F.get("above", 350), "hp", fs=SR, output="sos"), _decorrelate(m, rng))
    s = s + extra * F.get("amount", 0.5)
    return np.stack([m + s, m - s], axis=1)


def fx_move(x, F, rng, sc):
    """Movement in space: pan (curve -1..1), distance (curve, metres) → level, air absorption and Doppler pitch."""
    n = len(x)
    mono = (x[:, 0] + x[:, 1]) / 2
    if "dist" in F:
        dist = np.maximum(curve(F["dist"], n), 0.3)
        if F.get("doppler", True):
            pos = np.arange(n) - dist / 343.0 * SR
            mono = np.interp(pos, np.arange(n), mono, left=0, right=0)
        mono = mono / dist
        air = 18000 / (1 + dist * 0.35)
        mono = apply_filter(mono[:, None], {"type": "lp", "freq": [[i / SR, air[i]] for i in range(0, n, 480)] + [[(n - 1) / SR, air[-1]]]}, 1)[:, 0]
    return _pan(mono, curve(F.get("pan", 0), n)) * np.sqrt(2)


def fx_gate(x, F, rng, sc):
    """Rhythmic chop (stutter, glitch, helicopter): square LFO with a smoothed edge."""
    ph = np.cumsum(curve(F.get("rate", 16), len(x))) / SR % 1.0
    g = (ph < F.get("duty", 0.5)).astype(float)
    g = uniform_filter1d(g, max(1, int(F.get("smooth", 0.002) * SR)))
    d = F.get("depth", 1.0)
    return x * (1 - d + d * g)[:, None]


def fx_tremolo(x, F, rng, sc):
    ph = np.cumsum(curve(F.get("rate", 8), len(x))) / SR
    d = curve(F.get("depth", 0.5), len(x))
    return x * (1 - d * (0.5 + 0.5 * np.sin(2 * np.pi * ph)))[:, None]


def fx_speed(x, F, rng, sc):
    """Play faster/slower over time (tape stop, warp, spin-up): speed curve, 1 = normal."""
    n = len(x)
    pos = np.cumsum(np.maximum(curve(F.get("speed", 1.0), n), 0)) - 1
    return np.stack([np.interp(pos, np.arange(n), x[:, c], right=0) for c in range(2)], axis=1)


def fx_reverse(x, F, rng, sc):
    return x[::-1].copy()


def fx_filter(x, F, rng, sc):
    return apply_filter(x, F, sc)


FX = {
    "drive": fx_drive,
    "crush": fx_crush,
    "delay": fx_delay,
    "reverb": fx_reverb,
    "comp": fx_comp,
    "widen": fx_widen,
    "move": fx_move,
    "gate": fx_gate,
    "tremolo": fx_tremolo,
    "speed": fx_speed,
    "reverse": fx_reverse,
    "filter": fx_filter,
}


def run_fx(x, chain, rng, sc):
    for F in chain or []:
        if F.get("type") not in FX:
            raise RecipeError(f"unknown effect {F.get('type')!r} ({', '.join(FX)})")
        x = FX[F["type"]](x, F, rng, sc)
    return x


# ---- render ---------------------------------------------------------------------------------------------------------
def _tail(recipe) -> float:
    t = 0.0
    for chain in [recipe.get("master", {}).get("fx", [])] + [L.get("fx", []) for L in recipe["layers"]]:
        for F in chain:
            if F.get("type") == "reverb":
                t = max(t, F.get("size", 1.0) * 1.1 + F.get("pre", 0.012))
            if F.get("type") == "delay":
                t = max(t, F.get("time", 0.12) * np.log(1e-3) / np.log(max(F.get("fb", 0.35), 1e-3)))
    return t


def render(recipe: dict) -> np.ndarray:
    """recipe → float64 stereo array (n, 2), mastered. See docs/guide/SFX-TOOLKIT.md for every field."""
    if not isinstance(recipe, dict) or not recipe.get("layers"):
        raise RecipeError("a recipe needs layers: [...]")
    dur = float(recipe.get("dur", 1.0))
    sc = float(recipe.get("pitch", 1.0))
    seed = int(recipe.get("seed", 1))
    tail = float(recipe.get("tail", _tail(recipe)))
    total = int((dur + tail) * SR)
    mix = np.zeros((total, 2))
    for i, L in enumerate(recipe["layers"]):
        kind = L.get("type")
        if kind not in SOURCES:
            raise RecipeError(f"layer {i}: unknown type {kind!r} ({', '.join(SOURCES)})")
        rng = np.random.default_rng([seed, i])
        at = int(L.get("at", 0.0) * SR)
        if at >= total:
            continue
        n = max(1, min(int(L.get("dur", dur - L.get("at", 0.0)) * SR), total - at))
        x = SOURCES[kind](L, n, rng, sc)
        for F in L.get("filters", []):
            x = apply_filter(x, F, sc)
        x = x * envelope(L.get("env"), n)[:, None]
        buf = np.zeros((total - at, 2))
        buf[:n] = x
        buf = run_fx(buf, L.get("fx"), rng, sc)
        if "pan" in L:
            m, s = (buf[:, 0] + buf[:, 1]) / 2, (buf[:, 0] - buf[:, 1]) / 2
            p = curve(L["pan"], len(buf))
            buf = _pan(m, p) * np.sqrt(2) + np.stack([s, -s], axis=1)
        mix[at:] += buf * float(db(L.get("gain", 0.0)))
    return master(mix, recipe.get("master", {}), np.random.default_rng([seed, 999]), sc)


def limiter(x: np.ndarray, ceiling_db: float, look: float = 0.0015) -> np.ndarray:
    """Brick-wall lookahead limiter: the gain is already down when the peak arrives (no clipping, no clicks)."""
    lim = float(db(ceiling_db))
    pk = np.max(np.abs(x), axis=1)
    need = np.minimum(1.0, lim / np.maximum(pk, 1e-12))
    w = max(1, int(look * SR))
    g = minimum_filter1d(need, 2 * w + 1)
    g = uniform_filter1d(g, w)
    g = np.minimum(g, minimum_filter1d(need, 2 * w + 1))
    return x * g[:, None]


def master(x: np.ndarray, M: dict, rng, sc) -> np.ndarray:
    x = run_fx(x, M.get("fx"), rng, sc)
    x = signal.sosfiltfilt(signal.butter(2, M.get("hp", 25), "hp", fs=SR, output="sos"), x, axis=0)  # no DC, no rumble
    if M.get("trim", True):
        e = np.max(np.abs(x), axis=1)
        above = np.nonzero(e > np.max(e) * db(-66))[0]
        if len(above):
            x = x[: min(len(x), above[-1] + int(0.02 * SR))]
    n = len(x)
    fi, fo = max(1, int(M.get("fade_in", 0.0005) * SR)), max(1, int(M.get("fade_out", 0.015) * SR))
    x[: min(fi, n)] *= np.linspace(0, 1, min(fi, n))[:, None]
    x[n - min(fo, n) :] *= (np.linspace(1, 0, min(fo, n)) ** 2)[:, None]
    ceiling = M.get("peak", -1.0)
    if M.get("loud") is not None or M.get("lufs") is not None:
        # loudness-match (loud: max momentary, the loudest 400 ms; lufs: integrated), but never limit more than
        # `max_limit` dB to get there, so a hit keeps its punch
        g = M["loud"] - loud_m(x) if M.get("loud") is not None else M["lufs"] - lufs(x)
        x = x * float(db(min(g, ceiling - true_peak_db(x) + M.get("max_limit", 2.0))))
    else:
        x = x * float(db(ceiling - true_peak_db(x)))
    for _ in range(3):  # limit to the true-peak ceiling (inter-sample peaks included)
        tp = true_peak_db(x)
        if tp <= ceiling + 0.05:
            break
        x = limiter(x, ceiling - (tp - sample_peak_db(x)) - 0.1)
    return x


# ---- measure ---------------------------------------------------------------------------------------------------------
_K_SHELF = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
_K_HP = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


def lufs(x: np.ndarray) -> float:
    """Integrated loudness, ITU-R BS.1770-4 (K-weighting, 400 ms blocks, absolute + relative gates). 48 kHz."""
    x = np.atleast_2d(x.T).T if x.ndim == 1 else x
    y = signal.lfilter(*_K_HP, signal.lfilter(*_K_SHELF, x, axis=0), axis=0)
    blk, hop = int(0.4 * SR), int(0.1 * SR)
    if len(y) < blk:
        p = np.sum(np.mean(y**2, axis=0))
        return -0.691 + 10 * np.log10(max(p, 1e-12))
    starts = range(0, len(y) - blk + 1, hop)
    pw = np.array([np.sum(np.mean(y[s : s + blk] ** 2, axis=0)) for s in starts])
    ld = -0.691 + 10 * np.log10(np.maximum(pw, 1e-12))
    g = pw[ld > -70]
    if not len(g):
        return -120.0
    rel = -0.691 + 10 * np.log10(np.mean(g)) - 10
    g = pw[(ld > -70) & (ld > rel)]
    return float(-0.691 + 10 * np.log10(np.mean(g)))


def loud_m(x: np.ndarray) -> float:
    """Max momentary loudness (EBU R128: K-weighted, 400 ms window, 10 ms steps). How loud a one-shot *feels*."""
    x = x if x.ndim == 2 else x[:, None]
    y = signal.lfilter(*_K_HP, signal.lfilter(*_K_SHELF, x, axis=0), axis=0)
    blk = int(0.4 * SR)
    if len(y) < blk:
        y = np.concatenate([y, np.zeros((blk - len(y), y.shape[1]))])
    c = np.cumsum(np.concatenate([np.zeros((1, y.shape[1])), y**2]), axis=0)
    p = np.sum((c[blk:] - c[:-blk])[:: int(0.01 * SR)], axis=1) / blk
    return float(-0.691 + 10 * np.log10(max(np.max(p), 1e-12)))


def sample_peak_db(x):
    return to_db(np.max(np.abs(x)))


def true_peak_db(x):
    return to_db(np.max(np.abs(signal.resample_poly(x, 4, 1, axis=0))))


def measure(x: np.ndarray) -> dict:
    x = x if x.ndim == 2 else np.stack([x, x], axis=1)
    mono = x.mean(axis=1)
    mag = np.abs(np.fft.rfft(mono)) ** 2  # spectral centroid (power-weighted), over the whole sound
    f = np.fft.rfftfreq(len(mono), 1 / SR)
    w = int(0.01 * SR)
    rms = np.sqrt(uniform_filter1d(mono**2, w))
    hit = int(np.argmax(rms))
    pk = rms[hit] + 1e-12
    pre = np.nonzero(rms[:hit] < pk * db(-20))[0]
    post = np.nonzero(rms[hit:] < pk * db(-40))[0]
    corr = float(np.corrcoef(x[:, 0], x[:, 1])[0, 1]) if np.std(x[:, 0]) > 1e-9 and np.std(x[:, 1]) > 1e-9 else 1.0
    return {
        "seconds": round(len(x) / SR, 3),
        "loud": round(loud_m(x), 1),
        "lufs": round(lufs(x), 1),
        "true_peak": round(true_peak_db(x), 2),
        "bright_hz": int(np.sum(f * mag) / (np.sum(mag) + 1e-20)),
        "hit": round(hit / SR, 3),
        "attack_ms": int((hit - (pre[-1] if len(pre) else 0)) / SR * 1000),
        "tail": round((post[0] if len(post) else len(rms) - hit) / SR, 3),
        "stereo_corr": round(corr, 2),
        # DC offset is a sustained shift; a click shorter than a 25 Hz cycle has a non-zero mean without being one
        "dc": round(float(np.max(np.abs(x.mean(axis=0)))), 5) if len(x) >= 0.25 * SR else 0.0,
        "clipped": int(np.sum(np.abs(x) >= 0.9999)),
    }


def measure_full(x: np.ndarray) -> dict:
    """measure() plus librosa's view (audio/analyze.py): onset = the perceived start, the point to line up with the
    motion it belongs to. For es sfx make / measure (measure() alone stays fast for tests)."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import analyze  # noqa: E402

    m = measure(x)
    mono = (x if x.ndim == 1 else x.mean(axis=1)).astype(np.float32)
    lm = analyze.sfx(mono, SR)
    return {**m, "onset": lm["onset_s"]}


def problems(m: dict) -> list[str]:
    out = []
    if m["true_peak"] > -0.5:
        out.append(f"true peak {m['true_peak']} dBTP (keep ≤ -1)")
    if m["clipped"]:
        out.append(f"{m['clipped']} clipped samples")
    if m["stereo_corr"] < -0.1:
        out.append(f"out of phase (stereo {m['stereo_corr']}): vanishes on phones/mono")
    if m["dc"] > 0.01:
        out.append(f"DC offset {m['dc']}")
    if m["lufs"] < -45:
        out.append(f"nearly silent ({m['lufs']} LUFS)")
    return out


def line(name: str, m: dict) -> str:
    return (
        f"{name}  {m['seconds']}s · {m['loud']} LU max · {m['lufs']} LUFS · {m['true_peak']} dBTP · bright {m['bright_hz'] / 1000:.1f} kHz"
        f" · hit {m['hit']}s (attack {m['attack_ms']} ms, tail {m['tail']}s) · stereo {m['stereo_corr']}"
        + (f" · onset {m['onset']}s" if "onset" in m else "")
    )


def write(path: Path, x: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(path, x, SR, subtype="PCM_24")


# ---- look: spectrogram PNG (no PIL needed) ------------------------------------------------------------------------
_STOPS = np.array([[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]], float)


def _png(rgb: np.ndarray, path: Path) -> None:
    h, w, _ = rgb.shape
    raw = b"".join(b"\x00" + rgb[r].astype(np.uint8).tobytes() for r in range(h))

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))


def picture(x: np.ndarray, width: int = 900, height: int = 220, wave_h: int = 50) -> np.ndarray:
    """Waveform strip over a log-frequency spectrogram (30 Hz bottom → 20 kHz top, 0 to -90 dB). Time runs left→right."""
    mono = x.mean(axis=1) if x.ndim == 2 else x
    hop = max(64, len(mono) // width)
    f, _t, Z = signal.stft(mono, SR, nperseg=2048, noverlap=max(0, 2048 - hop))
    S = 20 * np.log10(np.abs(Z) + 1e-9)
    S -= S.max()
    rows = np.geomspace(20000, 30, height)
    cols = np.linspace(0, S.shape[1] - 1, width)
    img = np.array([np.interp(rows, f, S[:, int(c)]) for c in cols]).T
    v = np.clip((img + 90) / 90, 0, 1) * (len(_STOPS) - 1)
    i = np.minimum(v.astype(int), len(_STOPS) - 2)
    rgb = _STOPS[i] + (_STOPS[i + 1] - _STOPS[i]) * (v - i)[..., None]
    wave = np.full((wave_h, width, 3), 18.0)
    seg = np.array_split(mono, width)
    pk = max(np.max(np.abs(mono)), 1e-9)
    for c, s in enumerate(seg):
        if len(s):
            lo, hi = int((1 - s.max() / pk) / 2 * (wave_h - 1)), int((1 - s.min() / pk) / 2 * (wave_h - 1))
            wave[lo : hi + 1, c] = (120, 200, 255)
    return np.concatenate([wave, rgb], axis=0)


# ---- CLI -------------------------------------------------------------------------------------------------------------
def _val(s: str):
    try:
        return json.loads(s)
    except json.JSONDecodeError:
        return s


def _recipe(target: str, a, seed: int) -> tuple[dict, str]:
    from sfx_presets import PRESETS

    p = Path(target)
    if target.endswith(".json"):
        if not p.exists():
            raise RecipeError(f"no such recipe file: {p}")
        r = json.loads(p.read_text("utf8"))
        if a.dur:
            r["dur"] = a.dur
        r["pitch"] = r.get("pitch", 1.0) * a.pitch
        r["seed"] = seed
        return r, p.stem
    if target not in PRESETS:
        import difflib

        close = difflib.get_close_matches(target, PRESETS, 3)
        raise RecipeError(f"no preset {target!r}" + (f"; did you mean {', '.join(close)}?" if close else "; es sfx list"))
    kw = dict(kv.split("=", 1) for kv in a.set or [])
    r = PRESETS[target]["make"](np.random.default_rng(seed), dur=a.dur, pitch=a.pitch, **{k: _val(v) for k, v in kw.items()})
    r["seed"] = seed
    return r, target


def main(argv=None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.path.insert(0, str(Path(__file__).parent))
    ap = argparse.ArgumentParser(prog="es sfx", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["list", "make", "recipe", "measure", "look", "pack"])
    ap.add_argument("args", nargs="*")
    ap.add_argument("--out", type=Path)
    ap.add_argument("--dur", type=float)
    ap.add_argument("--pitch", type=float, default=1.0)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--variants", type=int, default=1)
    ap.add_argument("--set", action="append", metavar="KEY=VALUE")
    ap.add_argument("--per", type=int, default=4)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "list":
            from sfx_presets import PRESETS

            cat = None
            for name, p in sorted(PRESETS.items(), key=lambda kv: (kv[1]["cat"], kv[0])):
                if p["cat"] != cat:
                    cat = p["cat"]
                    print(f"\n{cat}")
                print(f"  {name:<16} {p['about']}")
            print(f"\n{len(PRESETS)} presets · es sfx make <name> --out x.wav · es sfx recipe <name> to edit one")
            return 0
        if a.cmd == "recipe":
            r, _ = _recipe(a.args[0], a, a.seed)
            print(json.dumps(r, indent=1))
            return 0
        if a.cmd == "make":
            if not a.args:
                raise RecipeError("es sfx make <preset|recipe.json> --out file.wav")
            out = a.out or Path(f"{Path(a.args[0]).stem}.wav")
            bad = 0
            for v in range(a.variants):
                r, name = _recipe(a.args[0], a, a.seed + v)
                x = render(r)
                dst = out if a.variants == 1 else out.with_name(f"{out.stem}-{v + 1:02d}{out.suffix}")
                write(dst, x)
                m = measure_full(x)
                pr = problems(m)
                bad += bool(pr)
                print(("✖ " if pr else "✔ ") + line(str(dst), m) + ("".join(f"\n  ⚠ {p}" for p in pr)))
            return 1 if bad else 0
        if a.cmd == "measure":
            bad = 0
            for f in a.args:
                x, sr = sf.read(f, always_2d=True)
                if sr != SR:
                    x = signal.resample_poly(x, SR, sr, axis=0)
                x = x if x.shape[1] > 1 else np.repeat(x, 2, axis=1)
                m = measure_full(x[:, :2])
                pr = problems(m)
                bad += bool(pr)
                print(json.dumps({"file": f, **m, "problems": pr}) if a.json else ("✖ " if pr else "✔ ") + line(f, m) + "".join(f"\n  ⚠ {p}" for p in pr))
            return 1 if bad else 0
        if a.cmd == "look":
            pics = []
            for f in a.args:
                x, sr = sf.read(f, always_2d=True)
                pics += [picture(x), np.full((6, 900, 3), 60.0)]
            out = a.out or Path(Path(a.args[0]).stem + ".png")
            _png(np.concatenate(pics[:-1], axis=0), out)
            print(f"✔ {out}  (top to bottom: {', '.join(Path(f).name for f in a.args)}; each: waveform, then 30 Hz → 20 kHz, time left→right)")
            return 0
        if a.cmd == "pack":
            from sfx_presets import build_pack

            return build_pack(a.args[0] if a.args else "motion", a.per)
    except RecipeError as e:
        print(f"✖ {e}")
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
