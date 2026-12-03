"""Voice design (audio/voice_lab.py, tts.py tone knobs): no default voice, knobs do what they say, takes compare fairly."""

import io
import contextlib
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import tts  # noqa: E402
import voice_lab as vl  # noqa: E402
from sfxkit import SR, lufs  # noqa: E402


class NoDefaultVoice(unittest.TestCase):
    def test_no_engine_means_stop_and_design_one(self):
        self.assertIn("no default voice", tts.no_voice_chosen(None, None))

    def test_engines_that_need_a_named_voice_say_so(self):
        for e in ("kokoro", "qwen3tts", "elevenlabs"):
            self.assertIn("needs a voice", tts.no_voice_chosen(e, None), e)
        self.assertIsNone(tts.no_voice_chosen("chatterbox", None))  # its own voice is a real choice
        self.assertIsNone(tts.no_voice_chosen("kokoro", "am_onyx"))

    def test_cli_stops_without_a_profile(self):
        f = Path(tempfile.mkdtemp()) / "s.md"
        f.write_text("```narration\nHello there.\n```\n", encoding="utf8")
        argv, sys.argv = sys.argv, ["tts.py", str(f), "--out", str(f.parent / "o")]
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(tts.main(), 2)
        finally:
            sys.argv = argv
        self.assertFalse((f.parent / "o" / "narration.wav").exists())


class Tone(unittest.TestCase):
    def test_pitch_is_semitones_with_formants_kept(self):
        f = tts.tone_filter({"pitch": -2})
        self.assertIn("formant=preserved", f)
        self.assertAlmostEqual(float(f.split("pitch=")[1].split(":")[0]), 2 ** (-2 / 12), places=5)

    def test_warmth_and_presence_are_eq_in_db(self):
        f = tts.tone_filter({"warmth": 3, "presence": -2})
        self.assertIn("bass=g=3:f=180", f)
        self.assertIn("equalizer=f=3500", f)
        self.assertIn("g=-2", f)

    def test_zero_or_missing_is_no_filter_and_bad_values_stop(self):
        self.assertEqual(tts.tone_filter({"pitch": 0}), "")
        self.assertEqual(tts.tone_filter(None), "")
        with self.assertRaises(SystemExit):
            tts.tone_filter({"pitch": -7})
        with self.assertRaises(SystemExit):
            tts.tone_filter({"bass": 2})


class Lab(unittest.TestCase):
    def test_set_parses_dotted_knobs_and_values(self):
        s = vl.apply_sets({"engine": "qwen3tts"}, ["tone.pitch=-1.5", "options.instruct=deep, slow", "pauseScale=1.3", "polish=true"])
        self.assertEqual(s["tone"]["pitch"], -1.5)
        self.assertEqual(s["options"]["instruct"], "deep, slow")
        self.assertEqual(s["pauseScale"], 1.3)
        self.assertIs(s["polish"], True)

    def test_unknown_knobs_are_refused(self):
        for bad in ("tone.bass=2", "loudness=3", "options=4"):
            with self.assertRaises(SystemExit, msg=bad):
                vl.apply_sets({"engine": "kokoro"}, [bad])

    def test_card_shows_every_setting_and_what_changed(self):
        a = {"n": "01", "label": "a", "engine": "kokoro", "voice": "am_onyx", "file": "01.wav", "seconds": 3.0}
        b = {**a, "n": "02", "label": "deeper", "tone": {"pitch": -2, "warmth": 3}, "file": "02.wav"}
        c = vl.card(b, a)
        self.assertIn("tone pitch -2 · warmth +3", c)
        self.assertIn("changed from 01: tone.pitch – → -2; tone.warmth – → 3", c)
        self.assertIn("changed from 01: nothing", vl.card({**a, "n": "03"}, a))

    def test_takes_are_loudness_matched(self):
        d = Path(tempfile.mkdtemp())
        t = np.arange(2 * SR) / SR
        for name, amp in (("quiet", 0.02), ("loud", 0.5)):
            sf.write(str(d / f"{name}.wav"), (amp * np.sin(2 * np.pi * 220 * t)).astype(np.float32), SR)
            vl.match_loudness(d / f"{name}.wav", d / f"{name}-m.wav")
            a, _ = sf.read(str(d / f"{name}-m.wav"))
            self.assertAlmostEqual(lufs(a), vl.TARGET_LUFS, delta=0.3, msg=name)

    def test_save_writes_the_project_voice_with_the_reason(self):
        d = Path(tempfile.mkdtemp())
        lab = vl.Lab(d)
        lab.data["takes"].append({"n": "01", "label": "deep", "engine": "kokoro", "voice": "am_onyx", "tone": {"pitch": -1}, "file": "x.wav", "seconds": 1.0})
        lab.save()
        with contextlib.redirect_stdout(io.StringIO()):
            vl.main(["save", "1", "--lab", str(d), "--to", str(d / "voice.json"), "--why", "deep and calm"])
        import json

        v = json.loads((d / "voice.json").read_text("utf8"))
        self.assertEqual((v["engine"], v["voice"], v["tone"]), ("kokoro", "am_onyx", {"pitch": -1}))
        self.assertIn("deep and calm", v["_note"])
        self.assertIsNone(tts.no_voice_chosen(v["engine"], v["voice"]))


if __name__ == "__main__":
    unittest.main()
