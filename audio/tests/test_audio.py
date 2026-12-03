"""Unit tests for the audio tools (stdlib unittest; run via `node tools/maintain/test.mjs` or
`audio/.venv/Scripts/python.exe -m unittest discover -s audio/tests`)."""

import json
import re
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))

import subs  # noqa: E402
import tts  # noqa: E402


class ScriptParsing(unittest.TestCase):
    def test_scenes_pauses_and_sentences(self):
        ev = tts.parse("## scene: a\nHello there. [beat] How are you?\n\nNew paragraph.\n# comment\n## scene: b\nEnd.")
        kinds = [k for k, _ in ev]
        self.assertEqual(ev[0], ("scene", "a"))
        self.assertIn(("say", "Hello there."), ev)
        self.assertIn(("pause", tts.BEAT), ev)
        self.assertIn(("say", "How are you?"), ev)
        self.assertIn(("scene", "b"), ev)
        self.assertNotIn("comment", " ".join(str(v) for _, v in ev))
        self.assertEqual(kinds.count("say"), 4)

    def test_markdown_script_only_narration_blocks(self):
        p = HERE / "tests" / "_tmp_script.md"
        p.write_text("# Title\nVisual notes.\n```narration\n## scene: x\nSpoken line.\n```\nMore notes.\n", encoding="utf8")
        try:
            self.assertEqual(tts.read_script(p).strip(), "## scene: x\nSpoken line.")
        finally:
            p.unlink()


class Retakes(unittest.TestCase):
    def test_take_zero_keeps_the_old_cache_key_and_retakes_differ(self):
        k = lambda txt: tts.cache_key("chatterbox", None, 1.0, {"cfg_weight": 0.4}, txt)  # noqa: E731
        base = k("The router sits on the shelf.")
        self.assertEqual(base, k("The router sits on the shelf."))
        t1, t2 = k("The router sits on the shelf.\x00take1"), k("The router sits on the shelf.\x00take2")
        self.assertNotEqual(base, t1)
        self.assertNotEqual(t1, t2)
        # the worker's seed comes from the key, so a re-take is a genuinely different take
        self.assertNotEqual(int(base[:8], 16), int(t1[:8], 16))


class Pronunciation(unittest.TestCase):
    def test_ip_addresses_read_like_an_engineer(self):
        self.assertEqual(tts.spoken("192.168.1.24", []), "1 92 dot 1 68 dot 1 dot 24")
        self.assertEqual(tts.spoken("10.0.0.105", []), "10 dot zero dot zero dot 1 oh 5")

    def test_rules_compile_and_have_no_backspace(self):
        rules = json.loads((HERE / "pronunciations.json").read_text(encoding="utf8"))
        for pat, _ in rules:
            self.assertNotIn("\b", pat)
            re.compile(pat)


class CacheKeys(unittest.TestCase):
    def test_kokoro_key_unchanged_so_old_caches_stay_valid(self):
        import hashlib

        old = hashlib.sha1("am_adam|0.86|Hello.".encode()).hexdigest()[:16]
        self.assertEqual(tts.cache_key("kokoro", "am_adam", 0.86, {}, "Hello."), old)

    def test_other_engines_key_on_engine_and_options(self):
        a = tts.cache_key("chatterbox", None, 1.0, {"cfg_weight": 0.4}, "Hi.")
        b = tts.cache_key("chatterbox", None, 1.0, {"cfg_weight": 0.3}, "Hi.")
        c = tts.cache_key("qwen3tts", None, 1.0, {"cfg_weight": 0.4}, "Hi.")
        self.assertEqual(len({a, b, c}), 3)


@unittest.skipUnless(__import__("shutil").which("ffmpeg"), "needs ffmpeg")
class Stretch(unittest.TestCase):
    def test_slower_keeps_pitch(self):
        import numpy as np

        t = np.arange(tts.SR) / tts.SR
        a = (0.3 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
        b = tts.stretch(a, 0.92)
        self.assertAlmostEqual(len(b) / len(a), 1 / 0.92, delta=0.03)  # longer by 1/tempo
        mid = b[len(b) // 4 : 3 * len(b) // 4]
        f = np.argmax(np.abs(np.fft.rfft(mid))) * tts.SR / len(mid)
        self.assertAlmostEqual(f, 220, delta=4)  # same pitch


class Subtitles(unittest.TestCase):
    SENTS = [
        {"text": "This is Networking, Animated.", "start": 0.0, "end": 1.9},
        {"text": "A course about the invisible machine you use every single day, from the cable in your wall to the servers on the other side of the planet.", "start": 2.5, "end": 9.8},
        {"text": "It isn't.", "start": 10.4, "end": 10.9},
    ]

    def test_rules_hold(self):
        srt = subs.build(self.SENTS)
        self.assertEqual(subs.lint(srt), [])
        for block in srt.strip().split("\n\n"):
            lines = block.split("\n")[2:]
            self.assertLessEqual(len(lines), 2)
            self.assertTrue(all(len(x) <= 42 for x in lines))

    def test_short_cue_gets_minimum_duration(self):
        srt = subs.build(self.SENTS)
        last = srt.strip().split("\n\n")[-1].split("\n")[1]
        a, z = last.split(" --> ")
        to_s = lambda x: int(x[:2]) * 3600 + int(x[3:5]) * 60 + int(x[6:8]) + int(x[9:12]) / 1000  # noqa: E731
        self.assertGreaterEqual(to_s(z) - to_s(a), 5 / 6 - 0.01)

    def test_no_line_ends_on_a_weak_word(self):
        srt = subs.build(self.SENTS)
        for block in srt.strip().split("\n\n"):
            for line in block.split("\n")[2:-1]:  # all but the cue's last line
                self.assertNotIn(re.sub(r"\W", "", line.split()[-1].lower()), {"the", "a", "of", "to", "and"})

    def test_word_timings_are_used_when_present(self):
        s = [{"text": "One two three.", "start": 0, "end": 3, "words": [{"w": "One", "s": 0.5, "e": 0.8}, {"w": "two", "s": 0.9, "e": 1.2}, {"w": "three.", "s": 1.3, "e": 2.0}]}]
        first = subs.build(s).split("\n")[1]
        self.assertTrue(first.startswith("00:00:00,500"))


if __name__ == "__main__":
    unittest.main()


class SoundLibrary(unittest.TestCase):
    def test_pack_names_land_in_the_right_category(self):
        import sfx_library as L

        for name, cat in [("confirmation_002", "ui-confirm"), ("mouseclick1", "ui-click"), ("laserLarge_000", "laser"), ("impactMetal_003", "impact"),
                          ("computerNoise_000", "machine"), ("phaserUp4", "data"), ("error_005", "ui-error"), ("maximize_001", "ui-window")]:
            self.assertEqual(L.categorise(name), cat, name)

    def test_names_are_kebab_without_numbers(self):
        import sfx_library as L

        self.assertEqual(L.kebab("laserLarge_000"), "laser-large")
        self.assertEqual(L.kebab("lowFrequency_explosion_001"), "low-frequency-explosion")

