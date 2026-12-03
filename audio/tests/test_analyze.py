"""audio/analyze.py (librosa): the numbers must match signals whose answer is known."""

import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import analyze  # noqa: E402

SR = 22050


def clicks(bpm: float, seconds: float = 20.0, accent_every: int = 4, accent_phase: int = 0) -> np.ndarray:
    """A click track: short decaying bursts on every beat, every 4th one louder (the downbeat)."""
    y = np.zeros(int(seconds * SR), dtype=np.float32)
    burst = (np.exp(-np.arange(int(0.03 * SR)) / (0.005 * SR)) * np.sin(2 * np.pi * 1000 * np.arange(int(0.03 * SR)) / SR)).astype(np.float32)
    for i, t in enumerate(np.arange(0.5, seconds - 0.1, 60.0 / bpm)):
        s = int(t * SR)
        y[s : s + len(burst)] += burst * (1.0 if i % accent_every == accent_phase else 0.35)
    return y


def voiced(f0: float, seconds: float = 3.0, gaps: bool = False) -> np.ndarray:
    """A buzzy harmonic tone at f0 (voice-like), optionally with silent gaps (pauses)."""
    t = np.arange(int(seconds * SR)) / SR
    y = sum(np.sin(2 * np.pi * f0 * k * t) / k for k in range(1, 8)).astype(np.float32) * 0.2
    if gaps:
        y[(t % 1.0) > 0.7] = 0.0  # 30 % silence
    return y


class Beats(unittest.TestCase):
    def test_tempo_and_beats_of_a_click_track(self):
        m = analyze.beats(clicks(100), SR, fps=24)
        self.assertAlmostEqual(m["tempo"], 100, delta=2.5)
        gaps = np.diff(m["beats"])
        self.assertAlmostEqual(float(np.median(gaps)), 0.6, delta=0.03)
        self.assertEqual(m["beatFrames"][3], round(m["beats"][3] * 24))

    def test_downbeats_follow_the_accents(self):
        # two accent phases: a tracker that ignores the accents can match one by luck, never both
        for phase in (1, 2):
            with self.subTest(accent_phase=phase):
                m = analyze.beats(clicks(100, accent_phase=phase), SR)
                beat_period = 0.6
                # accents at 0.5 + (phase + 4k) * 0.6 s: every accent in the 20 s track
                accents = [0.5 + (phase + 4 * k) * beat_period for k in range(9)]
                hits = sum(any(abs(d - a) < 0.08 for a in accents) for d in m["downbeats"])
                self.assertGreaterEqual(len(m["downbeats"]), 6)
                self.assertEqual(hits, len(m["downbeats"]))  # every downbeat is an accented beat

    def test_downbeat_is_the_strongest_phase(self):
        # librosa starts tracking on a strong beat, so real tracks rarely exercise this: test it with known answers
        for phase in range(4):
            strength = np.where(np.arange(16) % 4 == phase, 3.0, 1.0)
            self.assertEqual(analyze.downbeat_phase(strength), phase)
        self.assertEqual(analyze.downbeat_phase(np.array([1.0, 5.0])), 0)  # too few beats to tell

    def test_fast_detection_is_halved_into_the_explainer_range(self):
        bf = np.arange(0, 400, 10)
        tempo, kept = analyze.halve(152.0, bf, np.where(np.arange(len(bf)) % 2 == 1, 2.0, 1.0))
        self.assertEqual(tempo, 76.0)
        self.assertTrue(np.array_equal(kept, bf[1::2]))  # the stronger phase is kept
        self.assertEqual(analyze.halve(96.0, bf, np.ones(len(bf)))[0], 96.0)  # in range: untouched

    def test_known_bpm_is_used(self):
        m = analyze.beats(clicks(76), SR, bpm=76)
        self.assertAlmostEqual(m["tempo"], 76, delta=1.0)


class Voice(unittest.TestCase):
    def test_pitch_of_a_known_tone(self):
        self.assertAlmostEqual(analyze.voice(voiced(120.0), SR)["pitch_hz"], 120.0, delta=3.0)

    def test_deeper_reads_lower_and_two_semitones_is_the_right_ratio(self):
        hi = analyze.voice(voiced(130.0), SR)["pitch_hz"]
        lo = analyze.voice(voiced(130.0 * 2 ** (-2 / 12)), SR)["pitch_hz"]
        self.assertAlmostEqual(lo / hi, 2 ** (-2 / 12), delta=0.02)

    def test_pauses_are_measured(self):
        self.assertLess(analyze.voice(voiced(120.0), SR)["pauses_pct"], 5)
        self.assertAlmostEqual(analyze.voice(voiced(120.0, gaps=True), SR)["pauses_pct"], 30, delta=6)

    def test_card_line_shows_the_change(self):
        line = analyze.voice_line({"pitch_hz": 110.0, "range_st": 6.0, "bright_hz": 1500, "pauses_pct": 12.0, "pace": 4.0},
                                  {"pitch_hz": 120.0, "range_st": 6.0, "bright_hz": 1700, "pauses_pct": 12.0, "pace": 4.0})
        self.assertIn("pitch 110.0 Hz (-10 Hz)", line)
        self.assertIn("bright 1500 Hz (-200 Hz)", line)


class Sfx(unittest.TestCase):
    def test_onset_and_attack(self):
        y = np.zeros(SR, dtype=np.float32)
        s = int(0.25 * SR)
        ramp = int(0.05 * SR)
        rng = np.random.default_rng(1)
        y[s : s + ramp] = rng.standard_normal(ramp) * np.linspace(0, 0.8, ramp)
        y[s + ramp : s + ramp + int(0.2 * SR)] = rng.standard_normal(int(0.2 * SR)) * np.linspace(0.8, 0, int(0.2 * SR))
        m = analyze.sfx(y, SR)
        self.assertAlmostEqual(m["onset_s"], 0.25, delta=0.03)
        self.assertGreater(m["attack_ms"], 15)
        self.assertLess(m["attack_ms"], 120)


class Cli(unittest.TestCase):
    def test_missing_file_is_refused(self):
        self.assertEqual(analyze.main(["voice", ""]), 2)
        self.assertEqual(analyze.main(["beats", "no/such.wav"]), 2)


if __name__ == "__main__":
    unittest.main()
