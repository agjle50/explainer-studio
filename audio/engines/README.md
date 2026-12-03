# TTS engines

`audio/tts.py` voices narration with **Kokoro** (in the main `audio/.venv`, fast) or with a heavier engine that
runs in its **own venv** here (their PyTorch versions clash with each other and with the main venv):

| Engine | Folder | Python | Speed on the reference laptop (Ryzen 5 3500U, CPU) | Peak RAM | Notes |
|---|---|---|---|---|---|
| **chatterbox** | `chatterbox/` | 3.11 | ~0.07× real time (18-min episode ≈ 4–6 h) + ~1 min model load | 4.1 GB | **Chosen for Networking Animated (2026-11-26).** MIT. Pace: lower `cfg_weight` = slower; `exaggeration` = emotion. Optional reference clip as `voice` (only voices you have the rights to). |
| qwen3tts | `qwen3tts/` | 3.12 | ~0.08× (≈ 3.8 h) + ~24 min load | 3.5 GB | Apache-2.0. Built-in speakers + style instruction. |
| voxcpm | `voxcpm/` | 3.12 | ~0.02× (≈ 15 h) | 3.9 GB | Too slow for full episodes on this machine. |

Install: `node tools/setup/setup.mjs --engine chatterbox` (creates `<engine>/.venv` from `<engine>/requirements.lock`, `--no-deps`).
Chatterbox runs on newer, patched libraries than it pins (torch 2.15, transformers 5.24, diffusers 0.43 — verified, see SECURITY.md),
without its unused gradio demo UI, with a `pkg_resources` shim in `worker.py` for its watermarker.
Try an engine upgrade safely: build a second venv and run `EXPLAINER_ENGINE_VENV=<venv> python audio/tts.py …` on a sample.
Models download from Hugging Face on first use.

How it runs: `tts.py` collects every sentence that isn't in the cache and hands them to `worker.py` inside the
engine's venv in ONE batch (the model loads once), with a per-sentence seed so re-runs are reproducible.
The project's choice lives in `<project>/voice.json` (see `tts.py --help`).

Other files: `bench.py` (speed/RAM audition of one text), `compare.py` (Whisper completeness check of auditions),
`run_audition.sh` (the 2026-11-26 audition run).

New engine: add an adapter to `worker.py` (`load()` returns `gen(text) -> (float32 audio, sample_rate)`), install
its venv, `uv pip freeze --python <venv> > <engine>/requirements.lock`, add it to `ENGINES` in `tts.py` and
`tools/setup/setup.mjs`.
