"""Helpers for Manim scenes in an Explainer Studio video (import in your scene file: `from es_manim import *`).

- `cue("phrase")`: seconds into this scene where the narration sentence containing the phrase starts (from the
  voiced manifest that `es manim --cues <manifest.json> --scene <id>` passes in), so animations land on the words.
- `wait_until(scene, t)`: wait until scene time t (seconds), so a beat lines up with a cue however long the
  animations before it took. `scene_length()`: the narration length of this scene.
- `THEME`: the framework's palette, so a Manim shot matches the Remotion shots around it.
Without --cues every function still works (cue() raises with a clear message, so nothing is timed by guess).
"""

from __future__ import annotations

import json
import math
import os

THEME = {
    "bg": "#0b1020",
    "ink": "#e6edf3",
    "muted": "#8b949e",
    "accent": "#58a6ff",
    "warm": "#ffb454",
    "good": "#3fb950",
    "bad": "#f85149",
}


def _round(x: float) -> int:
    return math.floor(x + 0.5)  # JavaScript's Math.round, as the kit rounds (Python's round() rounds halves to even)


def scene_times(m: dict, scene: str | None, fps: float, lead: float, outro: float):
    """The scene as the kit's makeTimeline places it (kit/src/timeline.tsx): its length (s) and its sentences with
    start/end in seconds from the scene's first frame. The first scene starts at frame 0, so its sentences sit `lead`
    later; the last scene runs `outro` past the narration. Without a scene: the whole video, from its first frame."""
    sents = m.get("sentences", [])
    scenes = m.get("scenes") or {}
    f = lambda sec: _round((sec + lead) * fps)  # noqa: E731
    end_s = float(m.get("duration", max([s["end"] for s in sents] + [v["end"] for v in scenes.values()] + [0.0])))
    if not scene:
        return {"start": 0.0, "end": (f(end_s) + _round(outro * fps)) / fps}, [{**s, "start": f(s["start"]) / fps, "end": f(s["end"]) / fps} for s in sents]
    if scene not in scenes:
        raise KeyError(f'scene "{scene}" is not in the manifest (scenes: {", ".join(scenes)})')
    ids = list(scenes)
    k = ids.index(scene)
    start = 0 if k == 0 else f(scenes[scene]["start"])
    nxt = f(scenes[ids[k + 1]]["start"]) if k + 1 < len(ids) else f(end_s) + _round(outro * fps)
    rel = [{**s, "start": (f(s["start"]) - start) / fps, "end": (f(s["end"]) - start) / fps} for s in sents if s.get("scene") == scene]
    return {"start": 0.0, "end": (nxt - start) / fps}, rel


def _load():
    path = os.environ.get("EXPLAINER_CUES")
    if not path:
        return None, []
    with open(path, encoding="utf8") as f:
        m = json.load(f)
    env = os.environ.get
    return scene_times(m, env("EXPLAINER_SCENE"), float(env("EXPLAINER_FPS", "24")), float(env("EXPLAINER_LEAD", "1.5")), float(env("EXPLAINER_OUTRO", "4")))


_SPAN, _SENTENCES = _load()


def cue(phrase: str) -> float:
    """Start (s, from the scene's start) of the first sentence containing `phrase` (case-insensitive)."""
    if not _SENTENCES:
        raise RuntimeError("no narration cues: render with es manim --cues <manifest.json> --scene <scene id>")
    p = phrase.lower()
    for s in _SENTENCES:
        if p in s["text"].lower():
            return float(s["start"])
    raise KeyError(f'no sentence in this scene contains "{phrase}"')


def scene_length() -> float:
    """The scene's narration length in seconds (render the Manim shot exactly this long)."""
    if _SPAN:
        return float(_SPAN["end"] - _SPAN["start"])
    raise RuntimeError("no narration cues: render with es manim --cues <manifest.json> --scene <scene id>")


def wait_until(scene, t: float) -> None:
    """scene.wait() until scene time t; a no-op when already past it (never waits a negative time)."""
    now = scene.renderer.time
    if t > now + 1e-6:
        scene.wait(t - now)
