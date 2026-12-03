"""ElevenLabs voice + connector import (audio/elevenlabs.py, tts.py): never spends without a yes, never leaks the key."""

import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import elevenlabs as el  # noqa: E402
import tts  # noqa: E402

FAKE_KEY = "sk_test_not_a_real_key_123"


def quiet(fn, *a, **k):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        try:
            return fn(*a, **k), buf.getvalue()
        except SystemExit as e:
            return e, buf.getvalue()


class Money(unittest.TestCase):
    def setUp(self):
        self.p = [mock.patch.object(el, "need_key", return_value=FAKE_KEY), mock.patch.object(el, "account", return_value={"tier": "free", "used": 1000, "limit": 10000, "left": 9000})]
        for p in self.p:
            p.start()

    def tearDown(self):
        for p in self.p:
            p.stop()

    def test_no_spend_without_yes(self):
        r, out = quiet(el.price_or_stop, 1200, 10, {}, False)
        self.assertIsInstance(r, SystemExit)
        self.assertEqual(r.code, 3)
        self.assertIn("1200 credits", out)
        self.assertIn("nothing spent", out)

    def test_spends_with_yes(self):
        r, out = quiet(el.price_or_stop, 1200, 10, {}, True)
        self.assertIsNone(r)

    def test_free_plan_says_non_commercial(self):
        _, out = quiet(el.price_or_stop, 10, 1, {}, True)
        self.assertIn("non-commercial", out)

    def test_not_enough_credits_refuses_even_with_yes(self):
        with self.assertRaises(el.ElevenLabsError):
            quiet(el.price_or_stop, 20000, 50, {}, True)

    def test_flash_costs_half(self):
        self.assertEqual(el.credits_for(1000, "eleven_flash_v2_5"), 500)
        self.assertEqual(el.credits_for(1000, "eleven_multilingual_v2"), 1000)


class Key(unittest.TestCase):
    def test_missing_key_explains_without_asking_in_chat(self):
        with mock.patch.dict(os.environ, {"ELEVENLABS_API_KEY": ""}), mock.patch.object(el, "KEY_FILE", Path(tempfile.gettempdir()) / "no-such-key-file"):
            with self.assertRaises(el.ElevenLabsError) as cm:
                el.need_key()
        self.assertIn("ELEVENLABS_API_KEY", str(cm.exception))
        self.assertIn("Never paste a key", str(cm.exception))

    def test_key_from_private_file(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "elevenlabs.key"
            f.write_text(FAKE_KEY + "\n", "utf8")
            with mock.patch.dict(os.environ, {"ELEVENLABS_API_KEY": ""}), mock.patch.object(el, "KEY_FILE", f):
                self.assertEqual(el.api_key(), FAKE_KEY)

    def test_key_only_in_the_header(self):
        seen = {}

        def fake_req(path, key, body=None, timeout=120.0):
            seen.update(path=path, key=key, body=json.dumps(body))
            return (np.zeros(2400, "<i2")).tobytes()

        with mock.patch.object(el, "_req", fake_req):
            a, sr = el.speak(FAKE_KEY, "Hello there.", "voice123", {"format": "pcm_24000", "stability": 0.4}, prev="Before.", nxt="After.")
        self.assertEqual(sr, 24000)
        self.assertEqual(len(a), 2400)
        self.assertNotIn(FAKE_KEY, seen["path"] + seen["body"])
        body = json.loads(seen["body"])
        self.assertEqual(body["previous_text"], "Before.")
        self.assertEqual(body["voice_settings"]["stability"], 0.4)
        self.assertIn("/v1/text-to-speech/voice123", seen["path"])


class Import(unittest.TestCase):
    def test_clips_map_to_sentences_by_number(self):
        with tempfile.TemporaryDirectory() as d:
            clips, cache = Path(d) / "clips", Path(d) / "cache"
            clips.mkdir()
            cache.mkdir()
            for n, hz in ((1, 220), (2, 440), (3, 880)):
                sf.write(clips / f"{n:03d}.wav", 0.5 * np.sin(2 * np.pi * hz * np.arange(4800) / 48000), 48000)
            todo = [("Second one.", cache / "b.wav"), ("Third one.", cache / "c.wav")]
            with mock.patch.object(tts, "IMPORT_DIR", clips):
                tts.synth_import(todo, ["First one.", "Second one.", "First one.", "Third one."])
            a, sr = sf.read(cache / "b.wav")
            self.assertEqual(sr, tts.SR)
            peak_hz = np.argmax(np.abs(np.fft.rfft(a))) * sr / len(a)
            self.assertAlmostEqual(peak_hz, 440, delta=15)  # sentence 2 got clip 002, not 001 or 003

    def test_missing_clip_is_named(self):
        with tempfile.TemporaryDirectory() as d:
            with mock.patch.object(tts, "IMPORT_DIR", Path(d)):
                with self.assertRaises(SystemExit) as cm:
                    tts.synth_import([("Only.", Path(d) / "x.wav")], ["Only."])
            self.assertIn("001", str(cm.exception))

    def test_sentence_list_numbers_match_import(self):
        with tempfile.TemporaryDirectory() as d:
            s = Path(d) / "s.txt"
            s.write_text("First one. Second one.\n\nFirst one. Third one.", "utf8")
            self.assertEqual(tts.sentence_list(s), ["First one.", "Second one.", "Third one."])


if __name__ == "__main__":
    unittest.main()
