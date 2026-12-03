"""
TTS engine worker: runs INSIDE an engine's own venv (audio/engines/<engine>/.venv), loads the model ONCE and
voices a batch of sentences. Called by audio/tts.py for every engine except Kokoro (which runs in-process).

  <engine-venv-python> worker.py <jobs.json>
  jobs.json = {"engine": "chatterbox", "voice": null, "options": {...}, "jobs": [{"text": "...", "out": "x.wav", "seed": 123}]}

Each job's wav is written at the engine's native sample rate; tts.py resamples to its own rate.
Deterministic: every sentence is generated with its own seed (derived from its text), so a re-run
of the same line gives the same take and the sentence cache stays valid.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf

sys.stdout.reconfigure(encoding="utf-8")


# Supply-chain pin (docs/maintain/ENGINEERING.md §9): the exact Hugging Face revision + SHA-256 of every file we load.
# Weights are safetensors; conds.pt is loaded with torch weights_only — verifying it first means only the known
# file is ever unpickled. Update deliberately: new revision → re-hash → commit.
CHATTERBOX = {
    "repo": "ResembleAI/chatterbox",
    "revision": "5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18",
    "sha256": {
        "ve.safetensors": "f0921cab452fa278bc25cd23ffd59d36f816d7dc5181dd1bef9751a7fb61f63c",
        "t3_cfg.safetensors": "914cb1696f47527fe8852ca8f1fe1fa63cb34f76f9c715e84e067b744dd0da81",
        "s3gen.safetensors": "2b78103c654207393955e4900aac14a12de8ef25f4b09424f1ef91941f161d4e",
        "tokenizer.json": "d71e3a44eabb1784df9a68e9f95b251ecbf1a7af6a9f50835856b2ca9d8c14a5",
        "conds.pt": "6552d70568833628ba019c6b03459e77fe71ca197d5c560cef9411bee9d87f4e",
    },
}


QWEN3TTS = {
    "repo": "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice",
    "revision": "85e237c12c027371202489a0ec509ded67b5e4b5",  # 2026-01-29; the two weights match the hub's published LFS sha256
    "sha256": {
        "config.json": "81aca2b6fac304944d8acf345272d8a9a727d5fc2e2e66b222ab4729340c7455",
        "generation_config.json": "f1b90b4513f3b34c62851049e2492d7b4c5940daf1276f89c82b8ef04127f3aa",
        "merges.txt": "599bab54075088774b1733fde865d5bd747cbcc7a547c5bc12610e874e26f5e3",
        "model.safetensors": "bc3c7e785eb961179c25450d1acff03f839e0002f2f3a5aeb67b5735c0fa2adb",
        "preprocessor_config.json": "efdde1022ea9d76928bf7a9cd53139138f5ba2e466e837f08f6105ab1af1c119",
        "speech_tokenizer/config.json": "ee65bb901c876664ab8707c487157aa1a6ee57c65969b28fb5ec9dc211e68167",
        "speech_tokenizer/configuration.json": "6bc26d64eb5024b4d1dab5a52371958b429256d6c9d59787f1f5294a54e0cebd",
        "speech_tokenizer/model.safetensors": "836b7b357f5ea43e889936a3709af68dfe3751881acefe4ecf0dbd30ba571258",
        "speech_tokenizer/preprocessor_config.json": "fcb3805e597e786d4067706e602f6688524640f8d3396790e2e09b5942fcbdfb",
        "tokenizer_config.json": "dc3c31c3bdaedd5016382bb3cbe07323026775ad51f5a4fb564505992ae4a670",
        "vocab.json": "ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910",
    },
}


def _sha256(f: Path) -> str:
    h = hashlib.sha256()
    with open(f, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def verified_snapshot(pin: dict) -> Path:
    """Local snapshot of the pinned revision (downloaded once), every file hash-checked, hub then kept offline."""
    from huggingface_hub import snapshot_download

    files = list(pin["sha256"])
    try:
        d = Path(snapshot_download(pin["repo"], revision=pin["revision"], allow_patterns=files, local_files_only=True))
    except Exception:
        print(f"  downloading {pin['repo']} @ {pin['revision'][:10]} (first use)", flush=True)
        d = Path(snapshot_download(pin["repo"], revision=pin["revision"], allow_patterns=files))
    for f, want in pin["sha256"].items():
        got = _sha256(d / f)
        if got != want:
            raise SystemExit(f"refusing to load {pin['repo']}/{f}: sha256 {got[:16]}… ≠ pinned {want[:16]}…")
    os.environ["HF_HUB_OFFLINE"] = "1"  # nothing else may be fetched during synthesis
    return d


def _pkg_resources_shim() -> None:
    """setuptools ≥ 82 no longer ships `pkg_resources`, but resemble-perth (Chatterbox's watermarker, latest 1.0.1)
    still does `from pkg_resources import resource_filename` to find its bundled model folder. Keeping setuptools
    patched (its older versions have advisories) means providing that ONE function from the standard library.
    Without it `perth.PerthImplicitWatermarker` silently becomes None and every Chatterbox run crashes."""
    try:
        import pkg_resources  # noqa: F401
    except ImportError:
        import importlib.resources
        import types

        shim = types.ModuleType("pkg_resources")
        shim.resource_filename = lambda package, name: str(importlib.resources.files(package).joinpath(name))
        sys.modules["pkg_resources"] = shim


def load(engine: str, voice: str | None, opt: dict):
    import torch

    if engine == "chatterbox":
        _pkg_resources_shim()
        from chatterbox.tts import ChatterboxTTS

        import perth

        if perth.PerthImplicitWatermarker is None:  # fail loudly instead of a TypeError deep inside Chatterbox
            raise SystemExit("resemble-perth failed to import its watermarker (see worker._pkg_resources_shim)")

        m = ChatterboxTTS.from_local(verified_snapshot(CHATTERBOX), device="cpu")
        kw = {"exaggeration": float(opt.get("exaggeration", 0.45)), "cfg_weight": float(opt.get("cfg_weight", 0.4))}
        if opt.get("temperature") is not None:
            kw["temperature"] = float(opt["temperature"])
        if voice:  # optional reference clip (a voice the user owns or has the rights to)
            kw["audio_prompt_path"] = voice

        def gen(text: str):
            return m.generate(text, **kw).squeeze(0).cpu().numpy(), m.sr

        return gen
    if engine == "voxcpm" and os.environ.get("EXPLAINER_ALLOW_UNPINNED_MODELS") != "1":
        raise SystemExit(
            f"{engine}: its model files are not revision/SHA-256 pinned yet (only chatterbox and qwen3tts are, see SECURITY.md). "
            "Pin them like CHATTERBOX, or set EXPLAINER_ALLOW_UNPINNED_MODELS=1 to accept loading unverified files."
        )
    if engine == "qwen3tts":
        from qwen_tts import Qwen3TTSModel

        # a local, hash-checked folder: qwen_tts then loads the speech tokenizer from it too and fetches nothing
        m = Qwen3TTSModel.from_pretrained(str(verified_snapshot(QWEN3TTS)), device_map="cpu", dtype=torch.float32)
        style = opt.get("instruct", "Calm, warm, unhurried documentary narrator. Clear and engaging, natural rhythm.")

        def gen(text: str):
            wavs, sr = m.generate_custom_voice(text=text, language="English", speaker=voice or "Ryan", instruct=style)
            return np.asarray(wavs[0], dtype=np.float32), sr

        return gen
    if engine == "voxcpm":
        from voxcpm import VoxCPM

        m = VoxCPM.from_pretrained("openbmb/VoxCPM1.5", load_denoiser=False, optimize=False, device="cpu")
        sr0 = getattr(getattr(m, "tts_model", None), "sample_rate", None) or 44100

        def gen(text: str):
            w = m.generate(text=text, cfg_value=float(opt.get("cfg_value", 2.0)), inference_timesteps=int(opt.get("timesteps", 10)))
            return np.asarray(w, dtype=np.float32).reshape(-1), sr0

        return gen
    raise SystemExit(f"unknown engine {engine}")


def main():
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    import torch

    t0 = time.time()
    gen = load(spec["engine"], spec.get("voice"), spec.get("options", {}))
    print(f"  model loaded in {time.time() - t0:.0f} s", flush=True)
    jobs = spec["jobs"]
    t1 = time.time()
    for i, j in enumerate(jobs):
        torch.manual_seed(int(j.get("seed", 0)))
        w, sr = gen(j["text"])
        # atomic: a crash mid-write never leaves a half file that a resumed run would trust (tts.synth_batch)
        tmp = j["out"] + ".part"
        sf.write(tmp, np.asarray(w, dtype=np.float32), sr, format="WAV")
        os.replace(tmp, j["out"])
        el = time.time() - t1
        eta = el / (i + 1) * (len(jobs) - i - 1)
        print(f"  {i + 1}/{len(jobs)} sentences · {el / 60:.1f} min · ETA {eta / 60:.0f} min", flush=True)


if __name__ == "__main__":
    main()
