"""
Preset sounds for `es sfx` (audio/sfxkit.py): the motion-graphics palette. Each preset is a function that returns a
recipe (plain JSON), so any of them can be printed with `es sfx recipe <name>`, edited, and rendered again.

Every preset varies with the seed (timing, pitch, colour, stereo) so `--variants 4` gives four takes that belong
together without being copies. Loudness is matched per category (pro-library practice), true peak ≤ -1 dBTP.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor

import numpy as np

PRESETS: dict[str, dict] = {}
# loudest 400 ms per category (max momentary LUFS, EBU R128): matched so sounds sit together in a mix
LUFS = {
    "motion-whoosh": -18,
    "motion-transition": -16,
    "motion-impact": -12,
    "motion-pop": -19,
    "motion-ui": -22,
    "motion-sparkle": -19,
    "motion-glitch": -17,
    "motion-stinger": -13,
}
ABOUT = {
    "motion-whoosh": "air moving: whooshes, swishes, swipes, fly-bys for anything that travels across the frame",
    "motion-transition": "shape-to-shape transforms, morphs, risers, drops, zooms, warps: the glue between shots",
    "motion-impact": "hits, thuds, booms, punches, metal slams: a shape landing, a title slamming in",
    "motion-pop": "pops, bubbles, snaps, boings, stretches: small elements appearing, bouncing, squashing",
    "motion-ui": "clicks, ticks, taps, blips, toggles, typing, counters, scans: interface and data beats",
    "motion-sparkle": "shimmer, sparkle, chimes, glints, magic: a reveal, a highlight, something special",
    "motion-glitch": "glitches, zaps, static, stutters, power up/down: digital, broken, energetic moments",
    "motion-stinger": "complete moments: logo stings, reveals, title hits, success / error, ready to drop in",
}


def R(rng, lo, hi):
    return float(rng.uniform(lo, hi))


def preset(cat: str, about: str, dur: float):
    def deco(fn):
        def make(rng, dur=None, pitch=1.0, **kw):
            d = float(dur) if dur else dur_default * R(rng, 0.9, 1.1)
            r = fn(rng, d, **kw)
            r.setdefault("dur", round(d, 4))
            r["pitch"] = pitch * r.get("pitch", 1.0)
            r.setdefault("master", {})
            r["master"].setdefault("loud", LUFS[cat])
            r["master"].setdefault("peak", -1.0)
            r["master"].setdefault("max_limit", 4.0 if cat in ("motion-impact", "motion-stinger") else 2.0)
            return r

        dur_default = dur
        PRESETS[fn.__name__.replace("_", "-")] = {"cat": cat, "about": about, "make": make, "fn": fn}
        return fn

    return deco


# ---- building blocks (each returns layers) ---------------------------------------------------------------------------
def room(size=0.5, mix=0.15, damp=0.45, pre=0.01):
    return {"type": "reverb", "size": size, "mix": mix, "damp": damp, "pre": pre}


def whoosh_layers(rng, d, lo=250, hi=2600, peak=0.55, pan=0.7, air=True, body=True, at=0.0, oct=1.3):
    p = d * peak
    s = R(rng, -1, 1) > 0 and 1 or -1
    L = [
        {
            "type": "noise",
            "color": "pink",
            "at": at,
            "dur": d,
            "band": {"freq": {"pts": [[0, lo], [p, hi], [d, lo * 1.4]], "ease": "inout"}, "oct": oct},
            "env": {"a": p, "ca": 2.2, "r": d - p, "cr": 2.5},
            "fx": [{"type": "move", "pan": {"pts": [-pan * s, pan * s], "ease": "inout"}, "dist": [[0, 3], [p, 1], [d, 3]], "doppler": False}],
        }
    ]
    if air:
        L.append(
            {
                "type": "noise",
                "color": "white",
                "at": at + p * 0.3,
                "dur": d * 0.85,
                "width": 0.9,
                "band": {"freq": [[0, hi * 2], [p * 0.7, hi * 3.2], [d * 0.85, hi * 1.6]], "oct": 0.9},
                "env": {"a": p * 0.7, "ca": 2.5, "r": d * 0.5, "cr": 3},
                "gain": -9,
            }
        )
    if body:
        L.append(
            {
                "type": "noise",
                "color": "brown",
                "at": at,
                "dur": d,
                "filters": [{"type": "lp", "freq": 260, "slope": 24}],
                "env": {"a": p, "ca": 2, "r": d - p, "cr": 2},
                "gain": -10,
            }
        )
    return L


def click(at=0.0, hp=2500, decay=0.012, gain=0.0, color="white"):
    return {
        "type": "noise",
        "color": color,
        "at": at,
        "dur": decay * 3 + 0.004,
        "width": 0.2,
        "filters": [{"type": "hp", "freq": hp, "slope": 24}],
        "env": {"a": 0.0004, "decay": decay},
        "gain": gain,
    }


def thump(at=0.0, f0=140, f1=48, glide=0.08, decay=0.35, gain=0.0, drive=None):
    L = {
        "type": "tone",
        "wave": "sine",
        "at": at,
        "dur": decay * 1.2 + 0.02,
        "freq": {"pts": [[0, f0], [glide, f1], [decay * 1.2 + 0.02, f1 * 0.92]], "ease": "out"},
        "env": {"a": 0.0015, "decay": decay},
        "gain": gain,
    }
    if drive:
        L["fx"] = [{"type": "drive", "db": drive, "mix": 0.6}]
    return L


BELL = {
    "tubular": [[1, 1, 1.0], [2.756, 0.5, 0.6], [5.404, 0.25, 0.35], [8.933, 0.12, 0.2]],
    "glass": [[1, 1, 1.0], [2.32, 0.45, 0.7], [4.25, 0.25, 0.4], [6.63, 0.12, 0.25]],
    "marimba": [[1, 1, 0.5], [3.93, 0.35, 0.12], [9.24, 0.12, 0.05]],
    "metal": [[1, 1, 1.0], [1.59, 0.7, 0.8], [2.14, 0.55, 0.6], [2.65, 0.45, 0.5], [2.92, 0.35, 0.45], [3.5, 0.3, 0.35], [4.16, 0.2, 0.3]],
}


def bell(at, f, decay=1.0, kind="tubular", gain=0.0, pan=0.0):
    parts = [[r, a, t * decay] for r, a, t in BELL[kind]]
    return {
        "type": "tone",
        "at": at,
        "dur": decay * 1.1,
        "freq": f,
        "partials": parts,
        "env": {"a": 0.0015},
        "gain": gain,
        "pan": pan,
    }


def grains(at, d, density, freq, glen=(0.01, 0.05), spread=1.0, gain=0.0, wave="sine", env=None, perc=True):
    L = {
        "type": "grains",
        "at": at,
        "dur": d,
        "density": density,
        "freq": freq,
        "glen": list(glen),
        "spread": spread,
        "wave": wave,
        "perc": perc,
        "gain": gain,
    }
    if env:
        L["env"] = env
    return L


def hit_layers(rng, at=0.0, weight=1.0, bright=1.0):
    return [
        thump(at, R(rng, 130, 170) * (1.15 - weight * 0.15), R(rng, 42, 52), 0.07, 0.25 + 0.35 * weight, 0, drive=6 + 6 * weight),
        click(at, 1800 * bright, 0.02 + 0.02 * weight, -4),
        {
            "type": "noise",
            "color": "pink",
            "at": at,
            "dur": 0.4 * weight + 0.1,
            "filters": [{"type": "lp", "freq": 900 * bright, "slope": 24}],
            "env": {"a": 0.001, "decay": 0.12 + 0.15 * weight},
            "gain": -5,
        },
    ]


# ---- whoosh ------------------------------------------------------------------------------------------------------
@preset("motion-whoosh", "the all-round whoosh: an object crossing the frame", 0.7)
def whoosh(rng, d):
    return {"layers": whoosh_layers(rng, d, R(rng, 220, 320), R(rng, 2000, 3000), R(rng, 0.45, 0.6)), "master": {"fx": [room(0.6, 0.12)]}}


@preset("motion-whoosh", "short, quick whoosh for fast cuts and snappy moves", 0.35)
def whoosh_fast(rng, d):
    return {"layers": whoosh_layers(rng, d, R(rng, 400, 600), R(rng, 3500, 4800), 0.55, oct=1.1), "master": {"fx": [room(0.4, 0.1)]}}


@preset("motion-whoosh", "big, weighty whoosh with a sub sweep: large shapes, camera moves", 1.1)
def whoosh_heavy(rng, d):
    L = whoosh_layers(rng, d, 140, R(rng, 1400, 1900), 0.55)
    L.append({"type": "tone", "wave": "sine", "dur": d, "freq": [[0, 70], [d * 0.55, 95], [d, 45]], "env": {"a": d * 0.5, "ca": 2, "r": d * 0.5}, "gain": -8})
    return {"layers": L, "master": {"fx": [{"type": "drive", "db": 4, "mix": 0.3}, room(0.9, 0.15)]}}


@preset("motion-whoosh", "soft, airy breath of a whoosh: gentle fades and floats", 0.9)
def whoosh_airy(rng, d):
    return {"layers": whoosh_layers(rng, d, 900, R(rng, 5000, 7000), 0.5, body=False, oct=1.8), "master": {"fx": [room(1.2, 0.25, 0.3)]}}


@preset("motion-whoosh", "thin, high swish: a line drawing on, a small thing flicking past", 0.28)
def swish(rng, d):
    return {
        "layers": [
            {
                "type": "noise",
                "color": "white",
                "band": {"freq": {"pts": [3000, R(rng, 7000, 9500), 4500], "ease": "inout"}, "oct": 0.8},
                "env": {"a": d * 0.5, "ca": 2, "r": d * 0.5, "cr": 2},
                "fx": [{"type": "move", "pan": [R(rng, -0.6, -0.3), R(rng, 0.3, 0.6)]}],
            }
        ],
        "master": {"fx": [room(0.3, 0.08)]},
    }


@preset("motion-whoosh", "swipe ending in a soft tick: a card or panel sliding into place", 0.32)
def swipe(rng, d):
    L = whoosh_layers(rng, d * 0.85, 600, 4200, 0.6, body=False, oct=1.0)
    L.append(click(d * 0.8, 3000, 0.01, -6))
    return {"layers": L, "master": {"fx": [room(0.3, 0.08)]}}


@preset("motion-whoosh", "fly-by with Doppler: something passes the camera close and fast", 1.4)
def fly_by(rng, d):
    mid = d * R(rng, 0.45, 0.55)
    return {
        "layers": [
            {
                "type": "noise",
                "color": "pink",
                "band": {"freq": [[0, 500], [mid, 2400], [d, 400]], "oct": 1.4},
                "fx": [{"type": "move", "pan": {"pts": [-0.9, 0.9], "ease": "inout"}, "dist": [[0, 9], [mid, 1], [d, 9]]}],
            },
            {
                "type": "tone",
                "wave": "saw",
                "freq": R(rng, 160, 220),
                "unison": {"voices": 3, "detune": 14},
                "filters": [{"type": "lp", "freq": 1600}],
                "fx": [{"type": "move", "pan": {"pts": [-0.9, 0.9], "ease": "inout"}, "dist": [[0, 9], [mid, 1], [d, 9]]}],
                "gain": -14,
            },
        ],
        "master": {"fx": [room(0.8, 0.12)]},
    }


@preset("motion-whoosh", "reverse whoosh that sucks into the cut: lead-in to a reveal or a hit", 0.8)
def whoosh_reverse(rng, d):
    L = whoosh_layers(rng, d, 300, R(rng, 2500, 3500), 0.92, oct=1.4)
    return {"layers": L, "master": {"fx": [room(0.5, 0.1)], "fade_out": 0.004}}


# ---- transition --------------------------------------------------------------------------------------------------
@preset("motion-transition", "a shape melting into the next shape: liquid tone glide + texture (the house transform)", 0.65)
def morph(rng, d):
    f0 = R(rng, 300, 420)
    up = R(rng, 1.3, 1.6)
    return {
        "layers": [
            {
                "type": "tone",
                "wave": "sine",
                "freq": {"pts": [f0, f0 * up], "ease": "inout"},
                "fm": {"ratio": R(rng, 1.4, 2.1), "index": [0.2, 2.6, 0.3]},
                "unison": {"voices": 3, "detune": 9, "spread": 0.7},
                "env": {"a": d * 0.25, "ca": 1.5, "r": d * 0.5, "cr": 2},
                "fx": [{"type": "move", "pan": {"pts": [-0.5, 0.5, 0], "ease": "inout"}}],
            },
            {"type": "noise", "color": "pink", "band": {"freq": {"pts": [600, 3200, 1400], "ease": "inout"}, "oct": 1.0}, "env": {"a": d * 0.4, "ca": 2, "r": d * 0.6}, "gain": -12},
            grains(0.0, d, [10, 70, 5], [1500, 5000], (0.008, 0.03), 0.6, -15),
        ],
        "master": {"fx": [{"type": "delay", "time": 0.09, "fb": 0.25, "mix": 0.15}, room(0.7, 0.18)]},
    }


@preset("motion-transition", "mechanical transform: ratchets + servo whir + a clunk as it locks", 0.7)
def transform(rng, d):
    return {
        "layers": [
            grains(0.0, d * 0.8, [20, 45], 1, (0.002, 0.004), 0, -4, wave="click"),
            {
                "type": "tone",
                "wave": "saw",
                "dur": d * 0.8,
                "freq": {"pts": [R(rng, 180, 240), R(rng, 420, 520)], "ease": "out"},
                "filters": [{"type": "bp", "freq": 900, "q": 1.2}],
                "env": {"a": 0.03, "r": 0.1},
                "fx": [{"type": "tremolo", "rate": 38, "depth": 0.5}],
                "gain": -10,
            },
            thump(d * 0.8, 220, 90, 0.03, 0.12, -9),
            click(d * 0.8, 1200, 0.03, -10),
        ],
        "master": {"fx": [room(0.35, 0.12)]},
    }


@preset("motion-transition", "space bending: wobbling pitch, flanged air, tape-like bend", 0.85)
def warp(rng, d):
    f = R(rng, 180, 260)
    return {
        "layers": [
            {
                "type": "tone",
                "wave": "saw",
                "freq": [f, f * 2.2, f * 0.7],
                "vibrato": {"rate": [3, 11], "depth": [0.2, 1.5]},
                "unison": {"voices": 4, "detune": 18},
                "filters": [{"type": "lp", "freq": [600, 4000, 500], "q": 2}],
                "env": {"a": d * 0.3, "ca": 2, "r": d * 0.5},
            },
            {"type": "noise", "color": "pink", "band": {"freq": [400, 3000, 300], "oct": 1.2}, "env": {"a": d * 0.4, "ca": 2, "r": d * 0.5}, "gain": -9},
        ],
        "master": {"fx": [{"type": "delay", "time": 0.004, "fb": 0.6, "mix": 0.5, "pingpong": False}, room(0.8, 0.15)]},
    }


@preset("motion-transition", "tension build that ends exactly on the cut (classic riser)", 2.0)
def riser(rng, d):
    f = R(rng, 100, 130)
    return {
        "layers": [
            {"type": "noise", "color": "pink", "band": {"freq": {"pts": [400, R(rng, 6000, 8000)], "ease": "in"}, "oct": 1.5}, "env": {"a": d, "ca": 2.5, "r": 0.01}},
            {
                "type": "tone",
                "wave": "saw",
                "freq": {"pts": [f, f * 4], "ease": "in"},
                "unison": {"voices": 5, "detune": 20},
                "filters": [{"type": "lp", "freq": {"pts": [500, 9000], "ease": "in"}, "q": 1.2}],
                "env": {"a": d, "ca": 2.0, "r": 0.01},
                "fx": [{"type": "tremolo", "rate": {"pts": [3, 18], "ease": "in"}, "depth": 0.35}],
                "gain": -6,
            },
            grains(d * 0.4, d * 0.6, {"pts": [5, 120], "ease": "in"}, {"pts": [3000, 9000], "ease": "in"}, (0.01, 0.03), 0.4, -14),
        ],
        "master": {"fx": [room(1.2, 0.2)], "fade_out": 0.006},
    }


@preset("motion-transition", "the opposite of a riser: energy falling away after a cut", 1.4)
def downer(rng, d):
    f = R(rng, 380, 460)
    return {
        "layers": [
            {"type": "noise", "color": "pink", "band": {"freq": {"pts": [7000, 300], "ease": "out"}, "oct": 1.5}, "env": {"a": 0.01, "decay": d * 0.9}},
            {
                "type": "tone",
                "wave": "saw",
                "freq": {"pts": [f, f / 5], "ease": "out"},
                "unison": {"voices": 4, "detune": 16},
                "filters": [{"type": "lp", "freq": {"pts": [8000, 400], "ease": "out"}}],
                "env": {"a": 0.005, "decay": d * 0.95},
                "gain": -6,
            },
        ],
        "master": {"fx": [room(1.0, 0.18)]},
    }


@preset("motion-transition", "deep sub drop: a scene falling into place, a big change of state", 1.6)
def sub_drop(rng, d):
    return {
        "layers": [
            {"type": "tone", "wave": "sine", "freq": {"pts": [R(rng, 85, 100), 30], "ease": "out"}, "env": {"a": 0.004, "decay": d}, "fx": [{"type": "drive", "db": 5, "mix": 0.4}]},
            click(0, 1500, 0.02, -14),
        ],
        "master": {"hp": 18},
    }


@preset("motion-transition", "zoom in: rising whoosh with a tonal pull toward the centre", 0.55)
def zoom_in(rng, d):
    L = whoosh_layers(rng, d, 300, 5000, 0.85, pan=0.15, oct=1.1)
    L.append({"type": "tone", "wave": "tri", "freq": {"pts": [300, R(rng, 1100, 1400)], "ease": "in"}, "env": {"a": d * 0.8, "ca": 2, "r": d * 0.2}, "gain": -14})
    return {"layers": L, "master": {"fx": [room(0.4, 0.1)]}}


@preset("motion-transition", "zoom out: falling whoosh opening up into space", 0.6)
def zoom_out(rng, d):
    L = whoosh_layers(rng, d, 4500, 600, 0.2, pan=0.2, oct=1.2)
    L.append({"type": "tone", "wave": "tri", "freq": {"pts": [1200, 280], "ease": "out"}, "env": {"a": 0.02, "decay": d}, "gain": -14})
    return {"layers": L, "master": {"fx": [room(1.0, 0.2)]}}


@preset("motion-transition", "reverse cymbal swell: a classic suck-in before something appears", 1.5)
def swell(rng, d):
    return {
        "layers": [
            {
                "type": "noise",
                "color": "white",
                "filters": [{"type": "hp", "freq": 4500, "slope": 24}, {"type": "peak", "freq": 8000, "q": 1, "gain": 4}],
                "env": {"a": 0.001, "decay": d},
                "fx": [{"type": "reverse"}],
            },
            {"type": "tone", "partials": BELL["metal"], "freq": R(rng, 380, 460), "env": {"a": 0.001, "decay": d}, "fx": [{"type": "reverse"}], "gain": -12},
        ],
        "tail": 0.0,
        "master": {"fade_out": 0.004, "trim": False},
    }


@preset("motion-transition", "tape stop: everything slows to a halt (pause, freeze-frame, rewind)", 0.8)
def tape_stop(rng, d):
    f = R(rng, 220, 300)
    return {
        "layers": [
            {"type": "tone", "wave": "saw", "freq": f, "unison": {"voices": 3, "detune": 10}, "filters": [{"type": "lp", "freq": 3000}], "fx": [{"type": "speed", "speed": {"pts": [1, 0], "ease": "in"}}]},
            {"type": "tone", "wave": "square", "freq": f * 1.5, "filters": [{"type": "lp", "freq": 2000}], "gain": -10, "fx": [{"type": "speed", "speed": {"pts": [1, 0], "ease": "in"}}]},
        ],
        "master": {"fx": [room(0.3, 0.08)]},
    }


@preset("motion-transition", "friction slide: a panel or object sliding along a surface", 0.45)
def slide(rng, d):
    return {
        "layers": [
            {"type": "noise", "color": "pink", "band": {"freq": [R(rng, 1200, 1700), R(rng, 1900, 2400)], "oct": 0.7}, "env": {"a": 0.03, "r": d * 0.4}},
            grains(0, d, 90, 1, (0.001, 0.002), 0, -18, wave="click"),
        ],
        "master": {"fx": [room(0.3, 0.08)]},
    }


# ---- impact ------------------------------------------------------------------------------------------------------
@preset("motion-impact", "soft hit: a shape settling, a light landing", 0.45)
def hit_soft(rng, d):
    return {"layers": hit_layers(rng, 0, 0.3, 0.7), "master": {"fx": [room(0.5, 0.12)]}}


@preset("motion-impact", "hard hit: a title slamming in, a decisive beat", 0.8)
def hit_hard(rng, d):
    L = hit_layers(rng, 0, 1.0, 1.4)
    L.append(click(0, 4000, 0.04, -6))
    return {"layers": L, "master": {"fx": [{"type": "comp", "thresh": -14, "ratio": 4, "attack": 0.004}, room(1.2, 0.18)]}}


@preset("motion-impact", "cinematic boom: sub, rumble and a big room (use once, at the biggest moment)", 3.0)
def boom(rng, d):
    return {
        "layers": [
            thump(0, R(rng, 70, 85), 28, 0.25, d * 0.8, 0, drive=8),
            {"type": "noise", "color": "brown", "filters": [{"type": "lp", "freq": 350, "slope": 24}], "env": {"a": 0.005, "decay": d * 0.6}, "gain": -3},
            click(0, 900, 0.05, -6, "pink"),
        ],
        "master": {"fx": [room(2.8, 0.3, 0.3)], "hp": 18},
    }


@preset("motion-impact", "dull thud: something heavy set down, a block dropping in", 0.4)
def thud(rng, d):
    return {
        "layers": [thump(0, R(rng, 110, 130), 55, 0.05, 0.22, 0), {"type": "noise", "color": "brown", "dur": 0.2, "filters": [{"type": "lp", "freq": 500}], "env": {"a": 0.001, "decay": 0.08}, "gain": -6}],
        "master": {"fx": [room(0.3, 0.08)]},
    }


@preset("motion-impact", "tight punch: tight, mid-forward, for quick type and icon hits", 0.3)
def punch(rng, d):
    return {
        "layers": [thump(0, R(rng, 220, 260), 80, 0.03, 0.14, 0, drive=10), click(0, 2500, 0.012, -3)],
        "master": {"fx": [{"type": "comp", "thresh": -12, "ratio": 6, "attack": 0.002}, room(0.25, 0.06)]},
    }


@preset("motion-impact", "metal slam: a hit with a ringing metallic body (tech, industrial)", 1.4)
def slam_metal(rng, d):
    L = hit_layers(rng, 0, 0.8, 1.2)
    L.append(bell(0, R(rng, 180, 240), 1.2, "metal", -7))
    return {"layers": L, "master": {"fx": [room(1.0, 0.18)]}}


@preset("motion-impact", "landing: a soft thud with a little dust (an object drops onto a surface)", 0.5)
def land(rng, d):
    return {
        "layers": [thump(0, 150, 60, 0.04, 0.16, 0), {"type": "noise", "color": "pink", "at": 0.005, "dur": 0.3, "band": {"freq": 2500, "oct": 2}, "env": {"a": 0.002, "decay": 0.18}, "gain": -16}],
        "master": {"fx": [room(0.35, 0.1)]},
    }


# ---- pop ---------------------------------------------------------------------------------------------------------
@preset("motion-pop", "pop: a dot or icon appearing", 0.14)
def pop(rng, d):
    f = R(rng, 380, 520)
    return {
        "layers": [
            {"type": "tone", "wave": "sine", "freq": {"pts": [[0, f], [0.025, f * 2.4]], "ease": "out"}, "env": {"a": 0.001, "decay": 0.06}},
            click(0, 3000, 0.004, -8),
        ],
        "master": {"fx": [room(0.25, 0.08)]},
    }


@preset("motion-pop", "bubble: a round shape forming, a value bubbling up", 0.16)
def bubble(rng, d):
    f = R(rng, 280, 380)
    return {"layers": [{"type": "tone", "wave": "sine", "freq": {"pts": [[0, f], [0.05, f * 3.2]], "ease": "in"}, "env": {"a": 0.002, "decay": 0.09}}], "master": {"fx": [room(0.3, 0.1)]}}


@preset("motion-pop", "plop: lower, rounder bubble (bigger shapes, liquid fills)", 0.22)
def plop(rng, d):
    f = R(rng, 140, 190)
    return {
        "layers": [{"type": "tone", "wave": "sine", "freq": {"pts": [[0, f], [0.07, f * 3]], "ease": "in"}, "filters": [{"type": "lp", "freq": 1500}], "env": {"a": 0.002, "decay": 0.14}}],
        "master": {"fx": [room(0.3, 0.1)]},
    }


@preset("motion-pop", "snap: crisp finger-snap (an element snapping to a grid)", 0.15)
def snap(rng, d):
    return {
        "layers": [
            {"type": "noise", "color": "white", "dur": 0.08, "filters": [{"type": "bp", "freq": R(rng, 2200, 2800), "q": 1.6}], "env": {"a": 0.0005, "decay": 0.03}},
            click(0, 6000, 0.006, -4),
        ],
        "master": {"fx": [room(0.4, 0.14)]},
    }


@preset("motion-pop", "flick: the tiniest tick, a small element flipping", 0.08)
def flick(rng, d):
    return {"layers": [click(0, R(rng, 4000, 6000), 0.005, 0), {"type": "tone", "freq": R(rng, 2500, 3500), "dur": 0.03, "env": {"a": 0.0005, "decay": 0.01}, "gain": -10}]}


@preset("motion-pop", "boing: elastic wobble, a bouncy squash-and-stretch", 0.6)
def boing(rng, d):
    f = R(rng, 180, 260)
    return {
        "layers": [
            {
                "type": "tone",
                "wave": "tri",
                "freq": [f * 0.8, f, f],
                "vibrato": {"rate": R(rng, 10, 14), "depth": {"pts": [4, 0], "ease": "out"}},
                "filters": [{"type": "lp", "freq": 2500}],
                "env": {"a": 0.002, "decay": d * 0.9},
            }
        ],
        "master": {"fx": [room(0.3, 0.08)]},
    }


@preset("motion-pop", "rubbery stretch: a shape being pulled long", 0.45)
def stretch(rng, d):
    f = R(rng, 120, 160)
    return {
        "layers": [
            {
                "type": "tone",
                "wave": "saw",
                "freq": {"pts": [f, f * 2.5], "ease": "inout"},
                "vibrato": {"rate": 22, "depth": 0.4},
                "filters": [{"type": "bp", "freq": {"pts": [400, 1600], "ease": "inout"}, "q": 3}],
                "env": {"a": 0.03, "r": 0.15},
            }
        ],
        "master": {"fx": [room(0.3, 0.08)]},
    }


@preset("motion-pop", "bounce: short spring for a little hop", 0.25)
def bounce(rng, d):
    f = R(rng, 300, 400)
    return {"layers": [{"type": "tone", "freq": {"pts": [f * 0.7, f * 1.6, f * 1.2], "ease": "out"}, "env": {"a": 0.002, "decay": 0.16}, "vibrato": {"rate": 16, "depth": [2, 0]}}], "master": {"fx": [room(0.25, 0.06)]}}


# ---- ui ----------------------------------------------------------------------------------------------------------
@preset("motion-ui", "clean UI click: a button press", 0.06)
def click_ui(rng, d):
    return {"layers": [click(0, 3000, 0.003, 0), {"type": "tone", "freq": R(rng, 1800, 2400), "dur": 0.03, "env": {"a": 0.0005, "decay": 0.012}, "gain": -6}]}


@preset("motion-ui", "high tick: a counter, a list item, a clock", 0.05)
def tick(rng, d):
    return {"layers": [{"type": "tone", "freq": R(rng, 3800, 4600), "dur": 0.04, "env": {"a": 0.0003, "decay": 0.008}}, click(0, 7000, 0.002, -10)], "master": {"fx": [room(0.2, 0.06)]}}


@preset("motion-ui", "soft tap: a rounded touch on glass", 0.08)
def tap(rng, d):
    return {"layers": [{"type": "tone", "freq": R(rng, 900, 1200), "dur": 0.06, "env": {"a": 0.0008, "decay": 0.02}}, click(0, 1500, 0.004, -12, "pink")], "master": {"fx": [room(0.2, 0.06)]}}


@preset("motion-ui", "blip: a soft square blip (a marker, a data point)", 0.12)
def blip(rng, d):
    return {"layers": [{"type": "tone", "wave": "square", "freq": R(rng, 760, 990), "filters": [{"type": "lp", "freq": 3500}], "env": {"a": 0.002, "decay": 0.07}}], "master": {"fx": [room(0.25, 0.08)]}}


@preset("motion-ui", "toggle: two-step switch on", 0.14)
def toggle(rng, d):
    f = R(rng, 600, 750)
    return {
        "layers": [
            {"type": "tone", "freq": f, "dur": 0.04, "env": {"a": 0.0008, "decay": 0.015}},
            {"type": "tone", "freq": f * 1.5, "at": 0.05, "dur": 0.05, "env": {"a": 0.0008, "decay": 0.02}},
        ],
        "master": {"fx": [room(0.2, 0.06)]},
    }


@preset("motion-ui", "key press: a typing beat for text writing on", 0.08)
def key(rng, d):
    return {"layers": [click(0, R(rng, 1800, 2600), 0.006, 0), thump(0, 260, 140, 0.01, 0.03, -6)], "master": {"fx": [room(0.2, 0.08)]}}


@preset("motion-ui", "scan: a beam sweeping across data", 0.6)
def scan(rng, d):
    return {
        "layers": [
            {"type": "tone", "freq": {"pts": [R(rng, 450, 550), R(rng, 2200, 2800)], "ease": "inout"}, "fx": [{"type": "tremolo", "rate": 34, "depth": 0.6}], "env": {"a": 0.02, "r": 0.1}},
            {"type": "noise", "color": "white", "band": {"freq": [2000, 6000], "oct": 0.6}, "env": {"a": 0.02, "r": 0.1}, "gain": -16},
        ],
        "master": {"fx": [room(0.4, 0.12)]},
    }


@preset("motion-ui", "number counter: a run of ticks for digits rolling up", 0.7)
def counter(rng, d):
    return {"layers": [grains(0, d, {"pts": [18, 30], "ease": "in"}, R(rng, 3000, 3600), (0.006, 0.01), 0.05)], "master": {"fx": [room(0.2, 0.06)]}}


@preset("motion-ui", "notification: a friendly two-note chime", 0.7)
def notify(rng, d):
    f = R(rng, 980, 1100)
    return {"layers": [bell(0, f, 0.5, "marimba", 0, -0.2), bell(0.11, f * 1.5, 0.6, "marimba", -2, 0.2)], "master": {"fx": [room(0.6, 0.15)]}}


@preset("motion-ui", "data chirps: bits flowing, a network talking", 0.8)
def data(rng, d):
    return {"layers": [grains(0, d, 45, R(rng, 1800, 2600), (0.008, 0.025), 1.3, 0, wave="sine")], "master": {"fx": [{"type": "crush", "bits": 10, "rate": 16000, "mix": 0.5}, room(0.3, 0.1)]}}


# ---- sparkle -----------------------------------------------------------------------------------------------------
@preset("motion-sparkle", "shimmer: a glow coming up, something becoming special", 1.4)
def shimmer(rng, d):
    return {
        "layers": [
            grains(0, d, {"pts": [10, 80, 20]}, [R(rng, 4000, 5500), 8000], (0.03, 0.09), 0.7, 0, env={"a": d * 0.4, "ca": 2, "r": d * 0.5}),
            {"type": "noise", "color": "white", "band": {"freq": 9000, "oct": 0.8}, "env": {"a": d * 0.4, "ca": 2, "r": d * 0.5}, "gain": -20},
        ],
        "master": {"fx": [{"type": "widen", "amount": 0.4}, room(1.8, 0.35, 0.6)]},
    }


@preset("motion-sparkle", "sparkle: a quick burst of glitter", 0.5)
def sparkle(rng, d):
    return {"layers": [grains(0, d * 0.6, {"pts": [120, 10], "ease": "out"}, R(rng, 5000, 7000), (0.01, 0.04), 0.6)], "master": {"fx": [room(1.0, 0.3, 0.6)]}}


@preset("motion-sparkle", "chime: a clear bell (a fact landing, a good result)", 1.6)
def chime(rng, d):
    f = R(rng, 1000, 1400)
    return {"layers": [bell(0, f, 1.5, "tubular"), click(0, 5000, 0.003, -14)], "master": {"fx": [room(1.4, 0.25)]}}


@preset("motion-sparkle", "ding: short bright glass ding", 0.8)
def ding(rng, d):
    return {"layers": [bell(0, R(rng, 1600, 2100), 0.6, "glass")], "master": {"fx": [room(0.8, 0.2)]}}


@preset("motion-sparkle", "magic: rising sparkle into a soft bell", 1.4)
def magic(rng, d):
    return {
        "layers": [grains(0, d * 0.6, {"pts": [20, 120], "ease": "in"}, {"pts": [2000, 8000], "ease": "in"}, (0.02, 0.05), 0.4, 0), bell(d * 0.55, R(rng, 1300, 1600), 0.8, "glass", -4)],
        "master": {"fx": [{"type": "widen", "amount": 0.4}, room(1.6, 0.3, 0.6)]},
    }


@preset("motion-sparkle", "glint: a light catching an edge", 0.35)
def glint(rng, d):
    return {
        "layers": [
            {"type": "tone", "freq": {"pts": [R(rng, 4500, 5500), 9000], "ease": "out"}, "dur": 0.15, "env": {"a": 0.004, "decay": 0.12}},
            {"type": "noise", "color": "white", "band": {"freq": [6000, 11000], "oct": 0.5}, "dur": 0.15, "env": {"a": 0.01, "decay": 0.1}, "gain": -12},
        ],
        "master": {"fx": [room(0.9, 0.3, 0.7)]},
    }


# ---- glitch ------------------------------------------------------------------------------------------------------
@preset("motion-glitch", "digital glitch: broken, stuttering fragments", 0.45)
def glitch(rng, d):
    L = []
    t = 0.0
    while t < d - 0.03:
        seg = R(rng, 0.02, 0.07)
        L.append(
            {
                "type": "tone" if rng.random() < 0.5 else "noise",
                "wave": "square",
                "color": "white",
                "freq": R(rng, 200, 2400),
                "at": round(t, 4),
                "dur": seg,
                "filters": [{"type": "bp", "freq": R(rng, 800, 6000), "q": 1.5}],
                "env": {"a": 0.001, "r": 0.003},
                "gain": R(rng, -8, 0),
                "pan": R(rng, -0.6, 0.6),
            }
        )
        t += seg + R(rng, 0, 0.03)
    return {"layers": L, "master": {"fx": [{"type": "crush", "bits": 6, "rate": 9000, "mix": 0.6}, room(0.2, 0.05)]}}


@preset("motion-glitch", "zap: a bolt of energy (electric, laser-ish but short)", 0.3)
def zap(rng, d):
    return {
        "layers": [{"type": "tone", "wave": "saw", "freq": {"pts": [R(rng, 1800, 2400), 90], "ease": "out"}, "fm": {"ratio": 1.01, "index": [6, 0]}, "env": {"a": 0.001, "decay": d * 0.8}, "fx": [{"type": "drive", "db": 8}]}],
        "master": {"fx": [room(0.4, 0.1)]},
    }


@preset("motion-glitch", "static burst: a screen crackling, signal lost", 0.5)
def static(rng, d):
    return {
        "layers": [
            {"type": "noise", "color": "white", "filters": [{"type": "bp", "freq": 3500, "q": 0.7}], "fx": [{"type": "gate", "rate": R(rng, 18, 30), "duty": 0.6}], "env": {"a": 0.003, "r": 0.05}},
            grains(0, d, 160, 1, (0.0005, 0.001), 0, -6, wave="click"),
        ],
        "master": {"fx": [{"type": "crush", "bits": 7, "rate": 11000, "mix": 0.5}]},
    }


@preset("motion-glitch", "stutter: a tone chopped into a fast rhythm", 0.5)
def stutter(rng, d):
    f = R(rng, 300, 420)
    return {
        "layers": [{"type": "tone", "wave": "saw", "freq": f, "unison": {"voices": 3, "detune": 12}, "filters": [{"type": "lp", "freq": 2500}], "fx": [{"type": "gate", "rate": {"pts": [24, 40]}, "duty": 0.45}], "env": {"a": 0.002, "r": 0.04}}],
        "master": {"fx": [room(0.25, 0.08)]},
    }


@preset("motion-glitch", "digital whoosh: a whoosh made of bits", 0.6)
def digital_whoosh(rng, d):
    return {"layers": whoosh_layers(rng, d, 400, 4000, 0.55, body=False), "master": {"fx": [{"type": "crush", "bits": 6, "rate": 8000, "mix": 0.55}, {"type": "gate", "rate": 45, "duty": 0.7, "depth": 0.6}, room(0.3, 0.1)]}}


@preset("motion-glitch", "power up: a system switching on", 0.9)
def power_up(rng, d):
    f = R(rng, 90, 120)
    return {
        "layers": [
            {"type": "tone", "wave": "saw", "freq": {"pts": [f, f * 6], "ease": "in"}, "unison": {"voices": 3, "detune": 10}, "filters": [{"type": "lp", "freq": {"pts": [400, 6000], "ease": "in"}}], "env": {"a": d * 0.7, "ca": 2, "r": 0.1}},
            {"type": "tone", "freq": f * 6, "at": d * 0.85, "dur": 0.3, "env": {"a": 0.002, "decay": 0.25}, "gain": -6},
        ],
        "master": {"fx": [room(0.6, 0.15)]},
    }


@preset("motion-glitch", "power down: a system shutting off", 0.9)
def power_down(rng, d):
    f = R(rng, 500, 650)
    return {
        "layers": [{"type": "tone", "wave": "saw", "freq": {"pts": [f, f / 8], "ease": "out"}, "unison": {"voices": 3, "detune": 10}, "filters": [{"type": "lp", "freq": {"pts": [6000, 300], "ease": "out"}}], "env": {"a": 0.005, "decay": d}}],
        "master": {"fx": [room(0.6, 0.15)]},
    }


# ---- stinger -----------------------------------------------------------------------------------------------------
@preset("motion-stinger", "logo sting: reverse suck-in, hit, sparkle tail (end cards, brand reveals)", 2.6)
def logo_sting(rng, d):
    pre = R(rng, 0.7, 0.85)
    L = whoosh_layers(rng, pre, 300, 3500, 0.95, pan=0.2)
    L += hit_layers(rng, pre, 0.9, 1.2)
    L += [bell(pre, R(rng, 700, 900), 1.6, "tubular", -6), grains(pre, 1.2, {"pts": [80, 5], "ease": "out"}, 6000, (0.02, 0.06), 0.6, -10)]
    return {"layers": L, "master": {"fx": [{"type": "widen", "amount": 0.3}, room(1.8, 0.25)]}}


@preset("motion-stinger", "reveal: soft swell into a gentle landing (a product or idea appears)", 1.6)
def reveal(rng, d):
    pre = d * 0.55
    L = [{"type": "noise", "color": "pink", "dur": pre, "band": {"freq": {"pts": [600, 5000], "ease": "in"}, "oct": 1.4}, "env": {"a": pre, "ca": 2.5, "r": 0.01}}]
    L += hit_layers(rng, pre, 0.3, 0.8)
    L.append(grains(pre, 0.9, {"pts": [60, 5], "ease": "out"}, 5000, (0.02, 0.06), 0.6, -8))
    return {"layers": L, "master": {"fx": [room(1.4, 0.25)]}}


@preset("motion-stinger", "title hit: punch + boom + metal ring (a big headline)", 1.8)
def title_hit(rng, d):
    L = hit_layers(rng, 0, 1.0, 1.3) + [bell(0, R(rng, 150, 190), 1.4, "metal", -8), thump(0, 70, 30, 0.2, 1.2, -4)]
    return {"layers": L, "master": {"fx": [{"type": "comp", "thresh": -14, "ratio": 3}, room(1.6, 0.22)]}}


@preset("motion-stinger", "transition hit: short whoosh straight into a punch (shot change with weight)", 0.8)
def transition_hit(rng, d):
    pre = d * 0.45
    L = whoosh_layers(rng, pre, 400, 4000, 0.95, pan=0.4, body=False) + hit_layers(rng, pre, 0.6, 1.1)
    return {"layers": L, "master": {"fx": [room(0.7, 0.14)]}}


@preset("motion-stinger", "success: rising three-note bell + sparkle (done, correct, unlocked)", 1.2)
def success(rng, d):
    f = R(rng, 700, 820)
    L = [bell(0.0, f, 0.5, "marimba", -2, -0.3), bell(0.09, f * 1.26, 0.5, "marimba", -2, 0), bell(0.18, f * 1.5, 0.9, "glass", 0, 0.3)]
    L.append(grains(0.18, 0.6, {"pts": [50, 5], "ease": "out"}, 6500, (0.02, 0.05), 0.5, -12))
    return {"layers": L, "master": {"fx": [room(1.0, 0.2)]}}


@preset("motion-stinger", "error: low two-pulse buzz (wrong, failed, blocked)", 0.45)
def error(rng, d):
    f = R(rng, 150, 180)
    L = [
        {"type": "tone", "wave": "square", "freq": f, "at": at, "dur": 0.14, "unison": {"voices": 2, "detune": 30}, "filters": [{"type": "lp", "freq": 1800}], "env": {"a": 0.003, "r": 0.03}}
        for at in (0.0, 0.19)
    ]
    return {"layers": L, "master": {"fx": [room(0.3, 0.08)]}}


# ---- the pack ----------------------------------------------------------------------------------------------------
def _seed(name: str, v: int) -> int:
    return zlib.crc32(name.encode()) % 100000 + v * 7919


def _one(job):
    import sfxkit

    name, v = job
    p = PRESETS[name]
    r = p["make"](np.random.default_rng(_seed(name, v)))
    r["seed"] = _seed(name, v)
    x = sfxkit.render(r)
    dst = sfxkit.LIB / p["cat"] / f"{name}-{v + 1:02d}.wav"
    sfxkit.write(dst, x)
    m = sfxkit.measure(x)
    return f"{p['cat']}/{dst.stem}", sfxkit.problems(m)


def build_pack(kind: str, per: int) -> int:
    import sfxkit

    if kind != "motion":
        print(f"✖ no pack {kind!r} (motion)")
        return 2
    for cat in LUFS:
        shutil.rmtree(sfxkit.LIB / cat, ignore_errors=True)
    jobs = [(n, v) for n in PRESETS for v in range(per)]
    with ProcessPoolExecutor(max_workers=max(1, (os.cpu_count() or 2) - 1)) as ex:
        res = list(ex.map(_one, jobs, chunksize=4))
    src_path = sfxkit.LIB / "sources.json"
    sources = json.loads(src_path.read_text("utf8")) if src_path.exists() else {}
    sources = {k: v for k, v in sources.items() if not k.startswith("motion-")}
    for key, _ in res:
        sources[key] = {"source": "Explainer Studio es sfx (procedural, own work, free for any use)", "file": "audio/sfx_presets.py"}
    src_path.write_text(json.dumps(sources, indent=1, sort_keys=True), "utf8", newline="\n")
    bad = [(k, p) for k, p in res if p]
    for k, p in bad:
        print(f"⚠ {k}: {'; '.join(p)}")
    import sfx_library

    sfx_library.ABOUT.update(ABOUT)
    sfx_library.build_index()
    print(f"{'✖' if bad else '✔'} motion pack: {len(res)} sounds ({len(PRESETS)} presets × {per}) in {len(LUFS)} categories → assets/sfx/lib/motion-*")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(__file__))
