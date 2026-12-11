"""Properties: the audio bugs we fixed, as rules that hold for ALL inputs, checked on seeded random cases.

Each test draws its cases from a fixed seed (the same every run, so a failure reproduces; PROP_SEED / PROP_RUNS
change them). docs/maintain/INVARIANTS.md lists each rule, the bug it came from and its proof or counterexample.
"""

import os
import random
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import analyze  # noqa: E402
import sfxkit  # noqa: E402
import subs  # noqa: E402

SEED = int(os.environ.get("PROP_SEED", "20261204"))
RUNS = int(os.environ.get("PROP_RUNS", "60"))


def cases(make, runs=RUNS):
    """(i, case) for `runs` cases made by make(random.Random) from the fixed seed."""
    r = random.Random(SEED)
    for i in range(runs):
        yield i, make(r)


class Mixing(unittest.TestCase):
    def test_pan_is_constant_power(self):
        # bug "pan law not constant-power": a sound got quieter in the middle. L² + R² = x² for every pan position.
        for i, (x, pan) in cases(lambda r: (np.array([r.uniform(-1, 1) for _ in range(64)]), np.array([r.uniform(-1.5, 1.5) for _ in range(64)]))):
            with self.subTest(case=i):
                st = sfxkit._pan(x, pan)
                np.testing.assert_allclose(st[:, 0] ** 2 + st[:, 1] ** 2, x**2, atol=1e-12)
                left = np.clip(pan, -1, 1) < 0
                self.assertTrue(np.all(np.abs(st[left, 0]) >= np.abs(st[left, 1]) - 1e-12))  # left of centre: louder left

    def test_loudness_follows_gain_exactly(self):
        # bugs "calibration off by 3 dB", "relative gate removed", "momentary averages": a gain of g dB moves integrated
        # and momentary loudness by exactly g dB while every block stays above the absolute gate (both gates scale)
        def make(r):
            n = r.randint(int(0.2 * sfxkit.SR), int(2.5 * sfxkit.SR))
            rng = np.random.default_rng(r.randint(0, 2**31))
            x = rng.standard_normal((n, 2)) * r.uniform(0.01, 0.3)
            x[: n // r.randint(2, 6)] *= r.uniform(0.0, 1.0)  # a quieter part, so the relative gate has work
            return x, r.uniform(-20, 6)

        for i, (x, g) in cases(make, runs=max(10, RUNS // 3)):
            with self.subTest(case=i):
                lo, hi = sfxkit.lufs(x), sfxkit.lufs(x * 10 ** (g / 20))
                if lo > -55 and hi > -55:  # far from the -70 absolute gate
                    self.assertAlmostEqual(hi - lo, g, places=6)
                self.assertAlmostEqual(sfxkit.loud_m(x * 10 ** (g / 20)) - sfxkit.loud_m(x), g, places=6)

    def test_true_peak_never_below_sample_peak(self):
        # bug "true-peak ceiling not enforced": the oversampled peak sees at least every sample
        for i, x in cases(lambda r: np.random.default_rng(r.randint(0, 2**31)).uniform(-1, 1, (r.randint(16, 4000), 2))):
            with self.subTest(case=i):
                self.assertGreaterEqual(sfxkit.true_peak_db(x) + 0.05, sfxkit.sample_peak_db(x))

    def test_limiter_never_passes_the_ceiling_and_never_boosts(self):
        # bug "limiting headroom ignored": after the limiter no sample is above the ceiling, and quiet audio is untouched
        def make(r):
            rng = np.random.default_rng(r.randint(0, 2**31))
            return rng.standard_normal((r.randint(200, 20000), 2)) * r.uniform(0.05, 3), r.uniform(-12, -0.5)

        for i, (x, c) in cases(make, runs=max(10, RUNS // 2)):
            with self.subTest(case=i):
                y = sfxkit.limiter(x, c)
                self.assertLessEqual(np.max(np.abs(y)), sfxkit.db(c) * (1 + 1e-9))
                self.assertTrue(np.all(np.abs(y) <= np.abs(x) + 1e-12))


class Beats(unittest.TestCase):
    def test_halving_keeps_the_stronger_phase_and_half_the_tempo(self):
        # bugs "halve keeps the wrong beat phase", "halve keeps the fast tempo"
        def make(r):
            n = r.randint(0, 40)
            return r.uniform(40, 260), np.arange(n) * r.randint(5, 20), np.array([r.uniform(0, 1) for _ in range(n)])

        for i, (tempo, bf, st) in cases(make, runs=RUNS * 3):
            with self.subTest(case=i):
                t2, b2 = analyze.halve(tempo, bf, st)
                if t2 == tempo:
                    np.testing.assert_array_equal(b2, bf)
                    self.assertTrue(tempo <= analyze.MAX_BPM or tempo / 2 < 60 or len(bf) < 2)
                else:
                    self.assertEqual(t2, tempo / 2)
                    even, odd = st[0::2].sum(), st[1::2].sum()
                    np.testing.assert_array_equal(b2, bf[0::2] if even >= odd else bf[1::2])

    def test_downbeat_is_the_strongest_of_four_phases(self):
        # bug "downbeats ignore the accents": the phase picked has the most onset strength; < 4 beats → 0
        for i, st in cases(lambda r: np.array([r.uniform(0, 1) for _ in range(r.randint(0, 33))]), runs=RUNS * 3):
            with self.subTest(case=i):
                p = analyze.downbeat_phase(st)
                self.assertIn(p, range(4))
                if len(st) < 4:
                    self.assertEqual(p, 0)
                else:
                    sums = [st[k::4].sum() for k in range(4)]
                    self.assertAlmostEqual(sums[p], max(sums), places=9)


class Captions(unittest.TestCase):
    WORDS = "the quick brown fox jumps over a lazy dog while engineers measure packet loss across noisy wireless links tonight".split()

    def sentences(self, r):
        out, t = [], r.uniform(0, 2)
        for _ in range(r.randint(1, 6)):
            words = []
            for _ in range(r.randint(1, 30)):
                d = r.uniform(0.08, 0.6)
                words.append({"w": r.choice(self.WORDS) + r.choice(["", "", "", ",", "."]), "s": t, "e": t + d})
                t += d + r.choice([0, 0, 0.05, 0.3])
            out.append({"text": " ".join(w["w"] for w in words), "start": words[0]["s"], "end": words[-1]["e"], "words": words})
            t += r.uniform(0.1, 1.5)
        return out

    def test_built_captions_pass_their_own_rules(self):
        # bug "captions too short to read": whatever the narration, build() makes cues lint() accepts
        for i, ss in cases(self.sentences, runs=RUNS * 2):
            with self.subTest(case=i):
                self.assertEqual(subs.lint(subs.build(ss)), [])

    def test_a_cue_with_no_room_either_side_is_merged(self):
        # found by the property above: "Yes." with speech 0.1 s before and after got 0.04 s on screen
        def sent(words):
            return {"text": " ".join(w for w, _, _ in words), "start": words[0][1], "end": words[-1][2], "words": [{"w": w, "s": s, "e": e} for w, s, e in words]}

        ss = [
            sent([("packets", 0.0, 0.4), ("cross", 0.4, 0.7), ("the", 0.7, 0.8), ("wire.", 0.8, 0.95)]),
            sent([("Yes.", 1.0, 1.1)]),
            sent([("Every", 1.2, 1.5), ("one", 1.5, 1.7), ("of", 1.7, 1.8), ("them.", 1.8, 2.4)]),
        ]
        srt = subs.build(ss)
        self.assertEqual(subs.lint(srt), [])
        self.assertEqual(sorted(srt.replace("\n", " ").split()).count("Yes."), 1)  # kept, inside a neighbour's cue
        self.assertLess(srt.count("-->"), 3)

    def test_lint_counts_the_first_cues_room_from_zero(self):
        # found by the property above: a first cue at 0:00 squeezed by the next was flagged although nothing could
        # lengthen it (lint assumed unlimited silence before the first cue)
        srt = "1\n00:00:00,000 --> 00:00:00,600\nthe.\n\n2\n00:00:00,700 --> 00:00:03,000\nfox lazy the measure\n"
        self.assertEqual(subs.lint(srt), [])
        self.assertTrue(subs.lint(srt.replace("00:00:00,000 --> 00:00:00,600", "00:00:01,000 --> 00:00:01,600").replace("00:00:00,700", "00:00:01,700")))

    def test_chunks_keep_every_word_in_order(self):
        for i, ss in cases(self.sentences, runs=RUNS * 2):
            for s in ss:
                with self.subTest(case=i):
                    w = subs._words_of(s)
                    self.assertEqual([x for g in subs._chunks(w) for x in g], w)

    def test_timestamps_round_trip(self):
        to_s = lambda x: int(x[:2]) * 3600 + int(x[3:5]) * 60 + int(x[6:8]) + int(x[9:12]) / 1000  # noqa: E731
        for i, t in cases(lambda r: r.uniform(0, 36000), runs=RUNS * 5):
            with self.subTest(case=i):
                self.assertAlmostEqual(to_s(subs.fmt(t)), round(t * 1000) / 1000, places=6)


if __name__ == "__main__":
    unittest.main()
