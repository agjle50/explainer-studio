# Manim add-on: maths that moves

Use Manim for maths whose *motion* explains it: a derivation transforming term by term, a proof drawn step by step,
a function plotted, a matrix acting on a grid, a vector field. A static formula stays in Remotion (`Formula`, KaTeX);
a 3D surface the camera flies round stays in three.js. Which tool for which shot: [docs/guide/TOOLS.md](../../docs/guide/TOOLS.md).

## How it fits the video
The Remotion video stays the timeline. Each Manim shot is rendered once to a clip, exactly as long as its narration
scene, and placed in the scene like any other media. Voice, captions, music, SFX, previews and the final render work
as usual.

```
es manim studio/manim/proof.py Proof --out studio/public/manim/proof.mov --alpha \
         --cues studio/src/videos/V01/manifest.json --scene proof [--res 1080] [--fps 24] [--draft]
```
- `--alpha`: a transparent ProRes 4444 `.mov`, laid over the style's world. Without it: an H.264 `.mp4` with the
  scene's own background.
- `--cues` + `--scene`: the voiced manifest and the scene id, so the scene times itself to the narration (below).
  The clip follows the video's own timeline: fps, `lead` and `outro` are read from the `makeTimeline(...)` call
  beside the manifest (printed as `▶ timeline: …`), so it is frame-exact: the first scene includes the lead, the
  last the outro. `--fps`, `--lead`, `--outro` override.
- `--draft`: 480p15 in seconds, to check the motion first. Final: the video's resolution (default 1080) and fps.
- Output is brief; Manim's own log is saved and its path printed.

In the scene (the clip starts at the scene's start):
```tsx
import { OffthreadVideo, staticFile } from "remotion";
<OffthreadVideo src={staticFile("manim/proof.mov")} transparent muted />
```

## Writing the scene: timed to the words
```python
from manim import *
from es_manim import THEME, cue, scene_length, wait_until

class Proof(Scene):
    def construct(self):
        wait_until(self, cue("right triangle"))      # the sentence containing this phrase starts here
        self.play(Create(tri), run_time=1.2)
        wait_until(self, scene_length())             # hold to the narration's end: the clip fits the scene exactly
```
- `cue(phrase)`: seconds from the scene's start to the sentence containing the phrase (case-insensitive). A phrase
  that isn't in this scene raises: nothing is timed by guess.
- `wait_until(scene, t)`: waits until scene time t; never waits backwards (an animation that ran long just starts
  the next one late; check the draft).
- `THEME`: the framework palette, so the clip matches the shots around it. Use the style's own colours when the
  style brief asks for them (style brief §10).
- Template: [templates/pythagoras.py](templates/pythagoras.py) (a triangle, a square on each side, the equation).

## Rules
- One idea per clip; keep text minimal (the narration explains, the maths moves).
- Re-render a clip only when its scene's narration or the clip's code changed: the clip is a cached asset.
- Write-on speed and placement come from the style brief (§10); the maths sits where the scene leaves room for it.
- Check every clip as a contact sheet or a still at its key moments before it goes into a preview.

## Setup
`es setup --manim` (once): Manim 0.22.1 in `addons/manim/.venv` from the locked `requirements.lock` (about 103 MB),
and TinyTeX (pinned by SHA-256, 74 MB) in `~/.explainer-studio/tools/TinyTeX` with the LaTeX packages Manim needs.
Set `EXPLAINER_TINYTEX` to use another TeX install.
