"""addons/manim: the render command's sizes and arguments, and narration timing in es_manim (stdlib only)."""

import importlib
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ADDON = Path(__file__).resolve().parents[2] / "addons" / "manim"
sys.path.insert(0, str(ADDON))
sys.path.insert(0, str(ADDON / "scripts"))
import render  # noqa: E402


class Render(unittest.TestCase):
    def test_sizes_follow_resolution_and_aspect(self):
        self.assertEqual(render.size_for("1080", "16:9"), (1920, 1080))
        self.assertEqual(render.size_for("1080", "9:16"), (1080, 1920))
        self.assertEqual(render.size_for("4k", "16:9"), (3840, 2160))
        self.assertEqual(render.size_for("720", "1:1"), (720, 720))

    def test_command_carries_size_fps_and_alpha(self):
        cmd = render.build_cmd("py", Path("s.py"), "S", Path("m"), 1920, 1080, 24, True, False)
        self.assertIn("1920,1080", cmd)
        self.assertEqual(cmd[cmd.index("--fps") + 1], "24")
        self.assertIn("--transparent", cmd)
        self.assertEqual(cmd[cmd.index("--format") + 1], "mov")
        draft = render.build_cmd("py", Path("s.py"), "S", Path("m"), 1920, 1080, 24, False, True)
        self.assertIn("854,480", draft)  # draft: 480p at 15 fps
        self.assertEqual(draft[draft.index("--fps") + 1], "15")
        self.assertNotIn("--transparent", draft)
        # a vertical clip's draft stays vertical (-ql alone was always 854x480 landscape)
        tall = render.build_cmd("py", Path("s.py"), "S", Path("m"), 1080, 1920, 24, False, True)
        self.assertIn("480,854", tall)

    def test_alpha_needs_a_mov_name(self):
        with tempfile.TemporaryDirectory() as d:
            scene = Path(d) / "s.py"
            scene.write_text("from manim import *\n", encoding="utf8")
            self.assertEqual(render.main([str(scene), "S", "--out", str(Path(d) / "x.mp4"), "--alpha"]), 2)
            self.assertEqual(render.main([str(Path(d) / "missing.py"), "S", "--out", "x.mp4"]), 2)


class Cues(unittest.TestCase):
    KEYS = ("EXPLAINER_CUES", "EXPLAINER_SCENE", "EXPLAINER_FPS", "EXPLAINER_LEAD", "EXPLAINER_OUTRO")

    def load(self, manifest: dict, scene: str | None, **timeline):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "manifest.json"
            f.write_text(json.dumps(manifest), encoding="utf8")
            os.environ["EXPLAINER_CUES"] = str(f)
            if scene:
                os.environ["EXPLAINER_SCENE"] = scene
            for k, v in timeline.items():
                os.environ[f"EXPLAINER_{k.upper()}"] = str(v)
            try:
                import es_manim

                return importlib.reload(es_manim)
            finally:
                for k in self.KEYS:
                    os.environ.pop(k, None)

    M = {
        "scenes": {"intro": {"start": 0.0, "end": 5.0}, "proof": {"start": 5.0, "end": 14.0}},
        "sentences": [
            {"scene": "intro", "text": "Hello there.", "start": 0.2, "end": 1.0},
            {"scene": "proof", "text": "Draw the square on each side.", "start": 6.0, "end": 8.0},
            {"scene": "proof", "text": "The areas add up.", "start": 9.5, "end": 11.0},
        ],
    }

    def test_cue_is_relative_to_the_scene_start(self):
        m = self.load(self.M, "proof")
        self.assertEqual(m.cue("square"), 1.0)
        self.assertEqual(m.cue("AREAS ADD"), 4.5)
        self.assertEqual(m.scene_length(), 13.0)  # the last scene runs the outro (4 s) past the narration
        with self.assertRaises(KeyError):
            m.cue("hello")  # another scene's sentence

    def test_timing_matches_the_kit_timeline(self):
        # the video's own lead/outro (Networking V01: lead 2.6, outro 2.5): the first scene starts at frame 0, so its
        # sentences sit lead later; a middle scene is relative to its own start; frames round as the kit rounds
        tl = dict(fps=24, lead=2.6, outro=2.5)
        three = {"scenes": {**self.M["scenes"], "end": {"start": 14.0, "end": 20.0}}, "duration": 20.0, "sentences": self.M["sentences"]}
        first = self.load(three, "intro", **tl)
        self.assertAlmostEqual(first.cue("hello"), 0.2 + 2.6, delta=1 / 24)
        self.assertAlmostEqual(first.scene_length(), 5.0 + 2.6, delta=1 / 24)
        mid = self.load(three, "proof", **tl)
        self.assertEqual(mid.cue("square"), (round((6.0 + 2.6) * 24) - round((5.0 + 2.6) * 24)) / 24)
        self.assertAlmostEqual(mid.scene_length(), 9.0, delta=1 / 24)
        last = self.load(three, "end", **tl)
        self.assertAlmostEqual(last.scene_length(), 6.0 + 2.5, delta=1 / 24)

    def test_render_reads_the_videos_timeline(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "manifest.json").write_text("{}", encoding="utf8")
            (Path(d) / "V01.tsx").write_text("export const TL = makeTimeline(manifest as Manifest, { fps: 30, lead: 2.6, outro: 2.5 });", encoding="utf8")
            self.assertEqual(render.timeline_opts(Path(d) / "manifest.json"), {"fps": 30.0, "lead": 2.6, "outro": 2.5, "from": "V01.tsx"})
            (Path(d) / "V01.tsx").unlink()
            self.assertEqual(render.timeline_opts(Path(d) / "manifest.json")["lead"], 1.5)  # the kit default

    def test_no_cues_fails_loudly(self):
        os.environ.pop("EXPLAINER_CUES", None)
        import es_manim

        m = importlib.reload(es_manim)
        with self.assertRaises(RuntimeError):
            m.cue("anything")

    def test_wait_until_never_waits_backwards(self):
        import es_manim

        waited = []

        class Fake:
            class renderer:
                time = 3.0

            def wait(self, s):
                waited.append(s)

        es_manim.wait_until(Fake(), 5.0)
        es_manim.wait_until(Fake(), 2.0)
        self.assertEqual(waited, [2.0])


if __name__ == "__main__":
    unittest.main()
