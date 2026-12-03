# addons/manim

Manim Community (MIT) for maths that moves, rendered into clips that a Remotion explainer places in its scenes.

| file | what |
|---|---|
| `scripts/render.py` | `es manim`: render one scene to a clip (transparent ProRes or H.264), timed to the narration |
| `es_manim.py` | helpers for scene files: `cue`, `wait_until`, `scene_length`, `THEME` |
| `templates/` | starting scenes to copy |
| `requirements.lock` | the add-on's locked Python packages (`es setup --manim` installs them; `es audit` audits them) |

How to use it: [GUIDE.md](GUIDE.md). Tests: `audio/tests/test_manim_addon.py` (sizes, arguments, cue timing).
