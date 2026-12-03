"""Local voice models load only from hash-checked files (audio/engines/worker.py: CHATTERBOX, QWEN3TTS pins)."""

import hashlib
import os
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engines"))
import worker  # noqa: E402


def fake_hub(folder: Path):
    """A stand-in huggingface_hub whose snapshot_download returns `folder` and never touches the network."""
    hub = types.ModuleType("huggingface_hub")
    hub.calls = []

    def snapshot_download(repo, revision=None, allow_patterns=None, local_files_only=False, **kw):
        hub.calls.append({"repo": repo, "revision": revision, "local_files_only": local_files_only})
        return str(folder)

    hub.snapshot_download = snapshot_download
    return hub


class Pins(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        (self.dir / "sub").mkdir()
        (self.dir / "a.safetensors").write_bytes(b"weights")
        (self.dir / "sub" / "b.json").write_bytes(b"{}")
        self.pin = {
            "repo": "org/model",
            "revision": "abc123",
            "sha256": {f: hashlib.sha256((self.dir / f).read_bytes()).hexdigest() for f in ("a.safetensors", "sub/b.json")},
        }
        self.env = mock.patch.dict(os.environ, {}, clear=False)
        self.env.start()
        os.environ.pop("HF_HUB_OFFLINE", None)

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_matching_files_load_at_the_pinned_revision_then_go_offline(self):
        hub = fake_hub(self.dir)
        with mock.patch.dict(sys.modules, {"huggingface_hub": hub}):
            self.assertEqual(worker.verified_snapshot(self.pin), self.dir)
        self.assertEqual(hub.calls[0]["revision"], "abc123")
        self.assertEqual(os.environ.get("HF_HUB_OFFLINE"), "1")

    def test_one_changed_byte_refuses_to_load(self):
        (self.dir / "sub" / "b.json").write_bytes(b"{ }")
        with mock.patch.dict(sys.modules, {"huggingface_hub": fake_hub(self.dir)}):
            with self.assertRaises(SystemExit) as e:
                worker.verified_snapshot(self.pin)
        self.assertIn("refusing to load", str(e.exception))
        self.assertNotEqual(os.environ.get("HF_HUB_OFFLINE"), "1")

    def test_qwen_pin_covers_both_weight_files_at_a_fixed_revision(self):
        p = worker.QWEN3TTS
        self.assertRegex(p["revision"], r"^[0-9a-f]{40}$")
        for f in ("model.safetensors", "speech_tokenizer/model.safetensors", "speech_tokenizer/config.json"):
            self.assertRegex(p["sha256"].get(f, ""), r"^[0-9a-f]{64}$", f)

    def test_qwen_is_no_longer_behind_the_unpinned_gate(self):
        src = Path(worker.__file__).read_text("utf8")
        self.assertNotIn('("qwen3tts", "voxcpm")', src)
        self.assertIn("verified_snapshot(QWEN3TTS)", src)


if __name__ == "__main__":
    unittest.main()
