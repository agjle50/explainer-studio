"""Ambience beds: seamless stereo loops that make a place sound like a place (synthesised, deterministic, royalty-free).

  python audio/ambience.py                  write every bed to assets/sfx/ambience/<bed>.wav (40 s, 48 kHz stereo)
  python audio/ambience.py --only underwater

Use in a video with the kit's <Ambience bed="underwater" from={…} to={…} /> (docs/guide/SOUND.md). Beds are mixed low
under the narration; each is RMS-normalised to the same level so switching places doesn't jump in volume.
Loops are seamless: the last seconds are cross-faded (equal power) into the start.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sfx  # noqa: E402  (shared DSP helpers: shaped_noise, onepole_lp, env, SR)

SR = sfx.SR
LOOP = 40.0
XF = 4.0
OUT = Path(__file__).resolve().parent.parent / "assets" / "sfx" / "ambience"


def _rng(seed: int) -> np.random.Generator:
    sfx.rng = np.random.default_rng(seed)  # shaped_noise draws its phases from sfx.rng
    return np.random.default_rng(seed + 1000)


def _t(dur: float) -> np.ndarray:
    return np.arange(int(dur * SR)) / SR


def _slow(r: np.random.Generator, dur: float, rate: float, depth: float) -> np.ndarray:
    """smooth random modulation (sum of a few slow sines with random phases), mean 1."""
    tt = _t(dur)
    m = sum(np.sin(2 * np.pi * rate * k * tt + r.uniform(0, 6.28)) / k for k in (1, 1.618, 2.414))
    return 1 + depth * m / 1.8


def _pair(make) -> np.ndarray:
    """stereo from two decorrelated renders, partly blended so it's wide but not hollow."""
    left, right = make(0), make(1)
    return np.stack([0.75 * left + 0.25 * right, 0.25 * left + 0.75 * right], axis=1)


def ocean_surface(dur: float) -> np.ndarray:
    def ch(c: int) -> np.ndarray:
        r = _rng(11 + c)
        tt = _t(dur)
        swell = np.zeros_like(tt)
        at = r.uniform(0, 2)
        while at < dur:  # each wave its own period, size and length
            p = r.uniform(5.5, 9.5)
            w = np.exp(-0.5 * ((tt - at - p * 0.45) / (p * 0.18)) ** 2) * r.uniform(0.5, 1.0)
            swell += w
            at += p
        body = sfx.shaped_noise(dur, 380, 1.6, -0.4) * (0.15 + swell)
        foam = sfx.shaped_noise(dur, 3200, 1.0) * np.clip(swell - 0.35, 0, None) ** 1.5
        return body + foam * 0.8

    return _pair(ch)


def underwater(dur: float) -> np.ndarray:
    def ch(c: int) -> np.ndarray:
        r = _rng(21 + c)
        rumble = sfx.shaped_noise(dur, 110, 1.3) * _slow(r, dur, 0.05, 0.6)
        out = rumble
        # bubbles: short rising sine chirps, muffled, random times and sizes
        for _ in range(int(dur * 0.9)):
            t0 = r.uniform(0, dur - 0.3)
            d = r.uniform(0.04, 0.12)
            n = int(d * SR)
            f0 = r.uniform(380, 900)
            tc = np.arange(n) / SR
            chirp = np.sin(2 * np.pi * (f0 * tc + f0 * 2.5 * tc**2 / d)) * np.exp(-tc / (d * 0.35))
            i = int(t0 * SR)
            out[i : i + n] += chirp * r.uniform(0.006, 0.025)
        return sfx.onepole_lp(out, 1400)

    return _pair(ch)


def city_night(dur: float) -> np.ndarray:
    def ch(c: int) -> np.ndarray:
        r = _rng(31 + c)
        tt = _t(dur)
        traffic = sfx.shaped_noise(dur, 180, 1.8, -0.3) * _slow(r, dur, 0.04, 0.35)
        hum = 0.012 * (np.sin(2 * np.pi * 50 * tt) + 0.5 * np.sin(2 * np.pi * 100 * tt + 1))
        out = traffic + hum
        # a few distant cars passing: a band of noise that swells, its pitch sliding down as it passes
        for k in range(3):
            t0 = (k + r.uniform(0.1, 0.8)) * dur / 3
            pdur = r.uniform(5, 8)
            pass_env = np.exp(-0.5 * ((tt - t0) / (pdur / 5)) ** 2)
            center = lambda tk, t0=t0, pdur=pdur: 520 - 180 * np.tanh((tk - t0) / (pdur / 4))  # noqa: E731
            car = sfx.shaped_noise(dur, center, 0.7)
            pan = 0.5 + 0.5 * np.tanh((tt - t0) / (pdur / 3)) * (1 if (k + c) % 2 else -1)
            out += car * pass_env * pan * r.uniform(0.25, 0.45)
        return out

    return _pair(ch)


def server_room(dur: float) -> np.ndarray:
    def ch(c: int) -> np.ndarray:
        r = _rng(41 + c)
        tt = _t(dur)
        fans = sfx.shaped_noise(dur, 900, 1.6, -0.2) * (1 + 0.06 * np.sin(2 * np.pi * (28.0 + c) * tt))
        hum = 0.05 * sum(np.sin(2 * np.pi * f * tt + r.uniform(0, 6.28)) / (i + 1) for i, f in enumerate((60, 120, 180, 240)))
        out = fans * 0.6 + hum
        for _ in range(int(dur * 0.6)):  # tiny relay / disk ticks
            i = int(r.uniform(0, dur - 0.02) * SR)
            n = int(0.004 * SR)
            out[i : i + n] += r.normal(0, 1, n) * np.exp(-np.arange(n) / (n * 0.2)) * 0.05
        return out

    return _pair(ch)


def wind(dur: float) -> np.ndarray:
    def ch(c: int) -> np.ndarray:
        r = _rng(51 + c)
        gust = _slow(r, dur, 0.07, 0.8)
        m = _slow(r, dur, 0.05, 0.5)
        center = lambda tk: 380 + 260 * (m[min(int(tk * SR), len(m) - 1)] - 1)  # noqa: E731
        return sfx.shaped_noise(dur, center, 0.9) * np.clip(gust, 0.15, None)

    return _pair(ch)


def space(dur: float) -> np.ndarray:
    def ch(c: int) -> np.ndarray:
        r = _rng(61 + c)
        tt = _t(dur)
        drone = sum(np.sin(2 * np.pi * (f + 0.07 * (c + 1) * k) * tt + r.uniform(0, 6.28)) * a for k, (f, a) in enumerate(((55, 1), (82.5, 0.6), (110, 0.45), (164.8, 0.2))))
        drone = drone * _slow(r, dur, 0.03, 0.35)
        air = sfx.shaped_noise(dur, 2400, 1.2) * 0.25 * _slow(r, dur, 0.05, 0.6)
        return drone * 0.25 + air

    return _pair(ch)


def room_tone(dur: float) -> np.ndarray:
    def ch(c: int) -> np.ndarray:
        r = _rng(71 + c)
        tt = _t(dur)
        air = sfx.shaped_noise(dur, 260, 2.2, -0.6)
        fridge = 0.03 * (np.sin(2 * np.pi * 100 * tt) + 0.4 * np.sin(2 * np.pi * 200 * tt + 0.7)) * _slow(r, dur, 0.02, 0.3)
        return air + fridge

    return _pair(ch)


BEDS = {
    "ocean-surface": (ocean_surface, "waves breaking and washing at a shore or on open sea"),
    "underwater": (underwater, "deep muffled rumble with small bubbles: under the sea, near cables"),
    "city-night": (city_night, "distant traffic, mains hum, a few cars passing: streets, houses at night"),
    "server-room": (server_room, "fans, electrical hum, tiny relay ticks: data centres, routers, exchanges"),
    "wind": (wind, "gusting wind: coasts, open land, towers, outdoors"),
    "space": (space, "slow deep drone with air: orbit, satellites, the whole Earth"),
    "room-tone": (room_tone, "quiet indoor air with a faint appliance hum: inside a home or office"),
}


def seamless(x: np.ndarray, loop: float, xf: float) -> np.ndarray:
    L, X = int(loop * SR), int(xf * SR)
    a = np.sin(np.linspace(0, np.pi / 2, X))[:, None]
    out = x[:L].copy()
    out[:X] = x[:X] * a + x[L : L + X] * np.cos(np.linspace(0, np.pi / 2, X))[:, None]
    return out


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("--only")
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (fn, about) in BEDS.items():
        if a.only and name != a.only:
            continue
        x = seamless(fn(LOOP + XF), LOOP, XF)
        x = x - x.mean(axis=0)
        x = x * (10 ** (-24 / 20) / (np.sqrt(np.mean(x**2)) or 1))  # RMS −24 dBFS: same level for every bed
        x = np.clip(x, -0.98, 0.98)
        sf.write(OUT / f"{name}.wav", x.astype(np.float32), SR, subtype="PCM_16")
        # seam check: the loop's last→first jump must look like any other sample step
        seam = float(np.abs(x[0] - x[-1]).max())
        step = float(np.percentile(np.abs(np.diff(x, axis=0)), 99))
        peak = float(np.abs(x).max())
        flag = "" if seam <= step and peak < 0.9 else "  ⚠ CHECK (seam or peak)"
        print(f"  ✓ {name}: seam {seam:.4f} ≤ step {step:.4f}, peak {peak:.2f}{flag} · {about}")
    print(f"✔ ambience beds → {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
