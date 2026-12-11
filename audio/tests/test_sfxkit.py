"""es sfx (audio/sfxkit.py + sfx_presets.py): the sounds must measure right, not just render."""

import hashlib
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import sfxkit  # noqa: E402
from sfx_presets import LUFS, PRESETS  # noqa: E402

SR = sfxkit.SR


def tone(freq, sec, amp=1.0):
    return amp * np.sin(2 * np.pi * freq * np.arange(int(sec * SR)) / SR)


def centroid(x):
    m = x.mean(axis=1) if x.ndim == 2 else x
    P = np.abs(np.fft.rfft(m)) ** 2
    f = np.fft.rfftfreq(len(m), 1 / SR)
    return np.sum(f * P) / np.sum(P)


class Loudness(unittest.TestCase):
    def test_bs1770_reference_sine(self):
        # BS.1770: a 997 Hz sine at 0 dBFS in one channel reads -3.01 LUFS
        x = np.stack([tone(997, 3.0), np.zeros(3 * SR)], axis=1)
        self.assertAlmostEqual(sfxkit.lufs(x), -3.01, delta=0.1)

    def test_lufs_tracks_level(self):
        x = np.stack([tone(997, 3.0, 0.1)] * 2, axis=1)
        self.assertAlmostEqual(sfxkit.lufs(x) - sfxkit.lufs(x * 0.5), 6.02, delta=0.05)

    def test_relative_gate_ignores_silence(self):
        x = np.stack([tone(997, 2.0, 0.5)] * 2, axis=1)
        padded = np.concatenate([x, np.zeros((4 * SR, 2))])
        # gated: only the blocks straddling the edge shift it a little; an ungated mean would drop 4.8 dB
        self.assertAlmostEqual(sfxkit.lufs(x), sfxkit.lufs(padded), delta=0.5)
        self.assertLess(sfxkit.lufs(x) - sfxkit.lufs(padded), 4.77 - 3)

    def test_momentary_is_the_loudest_400ms(self):
        quiet = np.stack([tone(997, 2.0, 0.2)] * 2, axis=1)  # 8 dB down: passes the relative gate
        loud = np.stack([tone(997, 0.5, 0.5)] * 2, axis=1)
        x = np.concatenate([quiet, loud, quiet])
        self.assertAlmostEqual(sfxkit.loud_m(x), sfxkit.loud_m(loud), delta=0.3)
        self.assertGreater(sfxkit.loud_m(x), sfxkit.lufs(x) + 4)

    def test_true_peak_sees_intersample_peaks(self):
        # a sine at fs/4 sampled at 45 degrees: samples peak at 0.707, the wave itself at 1.0
        n = np.arange(4800)
        x = np.sin(2 * np.pi * n / 4 + np.pi / 4)
        x = np.stack([x, x], axis=1)
        self.assertAlmostEqual(sfxkit.sample_peak_db(x), -3.01, delta=0.05)
        self.assertGreater(sfxkit.true_peak_db(x), -0.5)


class Building(unittest.TestCase):
    def test_curve_shapes(self):
        c = sfxkit.curve([100, 1000], 1001, log=True)
        self.assertAlmostEqual(c[0], 100, delta=0.01)
        self.assertAlmostEqual(c[-1], 1000, delta=0.5)
        self.assertAlmostEqual(c[500], 316.2, delta=2)  # log glide: geometric middle, not 550
        lin = sfxkit.curve([[0, 0], [0.01, 1]], 1000)
        self.assertAlmostEqual(lin[240], 0.5, delta=0.01)
        self.assertEqual(lin[-1], 1)
        e = sfxkit.curve({"pts": [0, 1], "ease": "in"}, 101)
        self.assertLess(e[50], 0.2)

    def test_percussive_decay_reaches_minus_60_db_at_decay(self):
        e = sfxkit.envelope({"a": 0.001, "decay": 0.5, "r": 0.001}, SR)
        self.assertAlmostEqual(20 * np.log10(e[int(0.501 * SR)]), -60, delta=1.0)

    def test_pan_is_constant_power(self):
        x = np.ones(100)
        for p in (-1, -0.3, 0, 0.6, 1):
            st = sfxkit._pan(x, p)
            self.assertAlmostEqual(st[0, 0] ** 2 + st[0, 1] ** 2, 1.0, places=6)
        hard_left = sfxkit._pan(x, -1)
        self.assertLess(abs(hard_left[0, 1]), 1e-9)

    def test_static_lowpass_slope(self):
        x = np.stack([tone(8000, 0.5) + tone(200, 0.5)] * 2, axis=1)
        y = sfxkit.apply_filter(x, {"type": "lp", "freq": 1000, "slope": 24}, 1)
        Y = np.abs(np.fft.rfft(y[SR // 10 :, 0]))
        f = np.fft.rfftfreq(len(y) - SR // 10, 1 / SR)
        lvl = lambda hz: Y[np.argmin(np.abs(f - hz))]  # noqa: E731
        self.assertGreater(20 * np.log10(lvl(200) / lvl(8000)), 60)

    def test_sweeping_filter_moves_the_sound(self):
        r = {"dur": 1.0, "layers": [{"type": "noise", "color": "white", "filters": [{"type": "bp", "freq": [300, 6000], "q": 2}]}], "master": {"trim": False}}
        x = sfxkit.render(r)
        h = len(x) // 2
        self.assertGreater(centroid(x[h:]), 2 * centroid(x[:h]))

    def test_bandlimited_saw_has_little_aliasing(self):
        # 3520 Hz: its 6 harmonics below Nyquist are all there is, everything else is aliasing
        def alias_db(x):
            P = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
            f = np.fft.rfftfreq(len(x), 1 / SR)
            harm = np.zeros_like(f, bool)
            for k in range(1, 7):
                harm |= np.abs(f - 3520 * k) < 30
            return 10 * np.log10(P[~harm].sum() / P[harm].sum())

        naive = 2 * ((np.arange(SR) * 3520 / SR) % 1) - 1
        blep = sfxkit.osc("saw", np.full(SR, 3520.0), np.random.default_rng(1))
        self.assertLess(alias_db(blep), alias_db(naive) - 10)
        self.assertLess(alias_db(blep), -20)

    def test_loudness_never_limits_more_than_max_limit(self):
        # a hit asked to be absurdly loud: it may be limited by max_limit dB, no more (it keeps its punch)
        hit = {"dur": 0.5, "layers": [{"type": "tone", "freq": 90, "env": {"a": 0.001, "decay": 0.3}}, {"type": "noise", "dur": 0.02, "env": {"a": 0.0005, "decay": 0.005}}]}
        plain = sfxkit.render({**hit, "master": {"peak": -1.0}})
        pushed = sfxkit.render({**hit, "master": {"peak": -1.0, "loud": 0.0, "max_limit": 3.0}})
        self.assertLessEqual(sfxkit.true_peak_db(pushed), -0.9)
        self.assertLessEqual(sfxkit.loud_m(pushed) - sfxkit.loud_m(plain), 3.3)
        self.assertGreater(sfxkit.loud_m(pushed) - sfxkit.loud_m(plain), 1.5)  # and it did use the headroom

    def test_bad_recipes_say_what_is_wrong(self):
        for bad, word in [({"layers": [{"type": "kazoo"}]}, "kazoo"), ({"layers": []}, "layers"), ({"layers": [{"type": "tone", "fx": [{"type": "flanger9"}]}]}, "flanger9")]:
            with self.assertRaises(sfxkit.RecipeError) as cm:
                sfxkit.render(bad)
            self.assertIn(word, str(cm.exception))

    def test_doppler_raises_then_lowers_the_pitch(self):
        r = {"dur": 2.0, "layers": [{"type": "tone", "freq": 1000, "fx": [{"type": "move", "dist": [[0, 60], [1.0, 1], [2.0, 60]]}]}], "master": {"trim": False}, "tail": 0}
        x = sfxkit.render(r).mean(axis=1)

        def pitch(seg):
            P = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
            return np.fft.rfftfreq(len(seg), 1 / SR)[np.argmax(P)]

        self.assertGreater(pitch(x[int(0.3 * SR) : int(0.8 * SR)]), 1050)
        self.assertLess(pitch(x[int(1.2 * SR) : int(1.7 * SR)]), 950)


class Presets(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = {}
        for name, p in PRESETS.items():
            r = p["make"](np.random.default_rng(3))
            r["seed"] = 3
            cls.out[name] = (p["cat"], sfxkit.render(r))
        # measured once here: three tests read the same numbers (measure is pure: same samples, same result)
        cls.m = {name: sfxkit.measure(x) for name, (_, x) in cls.out.items()}

    def test_every_preset_is_clean(self):
        for name, (cat, x) in self.out.items():
            m = self.m[name]
            with self.subTest(name):
                self.assertTrue(np.all(np.isfinite(x)))
                self.assertEqual(sfxkit.problems(m), [])
                self.assertLessEqual(m["true_peak"], -0.9)
                self.assertGreater(m["stereo_corr"], -0.1)
                self.assertLess(m["seconds"], 6)

    def test_loudness_matched_or_peak_bound(self):
        # each sound hits its category loudness, unless reaching it would limit a transient too hard (then it is at the ceiling)
        for name, (cat, x) in self.out.items():
            m = self.m[name]
            with self.subTest(name):
                hit = abs(m["loud"] - LUFS[cat]) <= 0.5
                bound = m["true_peak"] >= -1.3 and m["loud"] < LUFS[cat]
                self.assertTrue(hit or bound, f"{name}: {m['loud']} LU, target {LUFS[cat]}, peak {m['true_peak']}")

    def test_sounds_have_their_character(self):
        c = {n: centroid(x) for n, (_, x) in self.out.items()}
        self.assertLess(c["sub-drop"], 150)
        self.assertLess(c["boom"], 250)
        self.assertGreater(c["shimmer"], 3000)
        self.assertGreater(c["swish"], 4000)
        self.assertGreater(c["whoosh-airy"], c["whoosh-heavy"] * 2)
        m = self.m
        self.assertGreater(m["riser"]["hit"], m["riser"]["seconds"] * 0.5)  # a riser peaks at its end
        self.assertGreater(m["swell"]["hit"], m["swell"]["seconds"] * 0.8)
        self.assertLess(m["hit-hard"]["attack_ms"], 30)  # a hit hits at once
        self.assertLess(m["pop"]["seconds"], 0.4)

    def test_seeded_and_varied(self):
        def bytes_of(seed):
            r = PRESETS["whoosh"]["make"](np.random.default_rng(seed))
            r["seed"] = seed
            return hashlib.sha256(sfxkit.render(r).tobytes()).hexdigest()

        self.assertEqual(bytes_of(5), bytes_of(5))
        self.assertNotEqual(bytes_of(5), bytes_of(6))

    def test_every_preset_round_trips_as_json(self):
        import json

        for name, p in PRESETS.items():
            r = p["make"](np.random.default_rng(1))
            self.assertEqual(json.loads(json.dumps(r)), r, name)


class Cli(unittest.TestCase):
    def test_make_measure_look(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "pop.wav"
            self.assertEqual(sfxkit.main(["make", "pop", "--out", str(out), "--variants", "2"]), 0)
            files = sorted(Path(d).glob("pop-*.wav"))
            self.assertEqual(len(files), 2)
            self.assertEqual(sfxkit.main(["measure", *map(str, files)]), 0)
            self.assertEqual(sfxkit.main(["look", str(files[0]), "--out", str(Path(d) / "p.png")]), 0)
            self.assertEqual((Path(d) / "p.png").read_bytes()[:8], b"\x89PNG\r\n\x1a\n")
            self.assertEqual(sfxkit.main(["make", "whosh", "--out", str(out)]), 2)  # typo → did-you-mean, not a crash

    def test_measure_flags_a_broken_file(self):
        import soundfile as sf

        with tempfile.TemporaryDirectory() as d:
            x = np.stack([tone(440, 1.0), -tone(440, 1.0)], axis=1) * 0.5  # out of phase
            sf.write(Path(d) / "bad.wav", x, SR)
            self.assertEqual(sfxkit.main(["measure", str(Path(d) / "bad.wav")]), 1)
            m = sfxkit.measure(x)
            self.assertTrue(any("phase" in p for p in sfxkit.problems(m)))
            clipped = np.clip(np.stack([tone(440, 1.0, 2.0)] * 2, axis=1), -1, 1)
            self.assertTrue(any("clipped" in p for p in sfxkit.problems(sfxkit.measure(clipped))))


if __name__ == "__main__":
    unittest.main()
