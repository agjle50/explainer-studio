"""Motion checker (addons/motion-ad/scripts/lint_motion.py, es ad-lint) on synthetic clips with known answers."""

import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "addons" / "motion-ad" / "scripts"))
import lint_motion as lm  # noqa: E402

FPS, H, W = 12, 68, 120
yy, xx = np.mgrid[0:H, 0:W]


def disc(cx, cy, r, fg=230, bg=20):
    # anti-aliased edge, like a real render (a hard edge moving under a pixel per frame wouldn't change at all)
    cover = np.clip(r - np.hypot(xx - cx, yy - cy) + 0.5, 0, 1)
    return (bg + (fg - bg) * cover).astype(np.float32)


def shot_a(t):  # a disc drifting slowly through the centre (always moving, never reversing)
    return disc(W / 2 - 3 + 1.5 * t, H / 2, 14 + t)


def shot_b(t):  # a different picture: a bright square, also drifting
    cx = W / 2 - 3 + 1.5 * t
    cover = np.clip(16 - np.abs(xx - cx) + 0.5, 0, 1) * np.clip(16 - np.abs(yy - H / 2) + 0.5, 0, 1)
    return (200 - 160 * cover).astype(np.float32)


def kinds(frames):
    return {x["kind"] for x in lm.analyze(np.array(frames), FPS)}


def times(frames, kind):
    return [(x["start"], x["end"]) for x in lm.analyze(np.array(frames), FPS) if x["kind"] == kind]


class Motion(unittest.TestCase):
    def test_good_transform_passes(self):
        # shot A's disc grows from the centre until its colour fills the frame, then shot B grows out of it
        fr = [shot_a(i / FPS) for i in range(24)]
        for i in range(12):
            fr.append(disc(W / 2, H / 2, 16 + i * 6))
        fr += [(disc(W / 2, H / 2, i * 6, 1, 0) * shot_b(i / FPS) + (1 - disc(W / 2, H / 2, i * 6, 1, 0)) * 230).astype(np.float32) for i in range(12)]
        fr += [shot_b((12 + i) / FPS) for i in range(24)]
        self.assertEqual(kinds(fr) - {"centre"}, set())

    def test_cross_dissolve_is_caught(self):
        fr = [shot_a(i / FPS) for i in range(24)]
        fr += [(1 - a) * shot_a((24 + i) / FPS) + a * shot_b(i / FPS) for i, a in enumerate(np.linspace(0, 1, 12))]
        fr += [shot_b((12 + i) / FPS) for i in range(24)]
        found = times(fr, "dissolve")
        self.assertTrue(found)
        self.assertTrue(any(1.9 <= s <= 3.2 for s, _ in found))

    def test_hard_cut_is_caught(self):
        fr = [shot_a(i / FPS) for i in range(24)] + [shot_b(i / FPS) for i in range(24)]
        found = times(fr, "cut")
        self.assertEqual(len(found), 1)
        self.assertAlmostEqual(found[0][0], 23 / FPS, delta=0.1)

    def test_fade_through_black_is_caught(self):
        fr = [shot_a(i / FPS) for i in range(24)]
        fr += [shot_a(2) * (1 - a) for a in np.linspace(0, 1, 6)] + [shot_b(0) * a for a in np.linspace(0, 1, 6)]
        fr += [shot_b(i / FPS) for i in range(24)]
        self.assertIn("fade", kinds(fr))

    def test_stillness_is_caught_but_a_slow_push_is_not(self):
        still = [shot_a(0)] * 12 + [shot_a(i / FPS) for i in range(24)]
        found = times(still, "still")
        self.assertEqual(len(found), 1)
        self.assertLess(found[0][0], 0.1)
        # a slow push: the disc grows 1 px per second (a 2-4 % camera push) — that counts as moving
        push = [disc(W / 2, H / 2, 14 + i / FPS) for i in range(48)]
        self.assertNotIn("still", kinds(push))

    def test_fast_grow_to_fill_is_not_a_cut(self):
        # like the 2D template: the disc floods the frame over a few frames (motion ramps 5 → 26 → 113 → 57), a transform
        fr = [shot_a(i / FPS) for i in range(24)]
        fr += [disc(W / 2, H / 2, r) for r in (18, 30, 140)]  # 30 → full frame: ~65% of the picture in one step
        fr += [shot_b(i / FPS) for i in range(24)]  # the next shot carries on moving
        self.assertNotIn("cut", kinds(fr))

    def test_slow_push_on_a_nearly_empty_frame_is_moving(self):
        # an end card: black, one small title, pushed in slowly (raw pixel change ~0.05/255, edges move ~0.04 px/frame)
        fr = [disc(W / 2, H / 2, 5 + i * 0.02, 230, 0) for i in range(48)]
        raw = np.abs(np.diff(np.array(fr), axis=0)).mean()
        self.assertLess(raw, 0.12)  # the case only edge-relative stillness gets right
        self.assertNotIn("still", kinds(fr))

    def test_off_centre_action_is_flagged(self):
        fr = [disc(14 + 2 * np.sin(i / 2), 12, 8) for i in range(36)]
        self.assertIn("centre", kinds(fr))
        fr = [disc(W / 2 + 2 * np.sin(i / 2), H / 2, 8) for i in range(36)]
        self.assertNotIn("centre", kinds(fr))


if __name__ == "__main__":
    unittest.main()
