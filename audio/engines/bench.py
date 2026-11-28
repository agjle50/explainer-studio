"""
TTS engine audition + benchmark (same text for every engine, so the user can compare by ear).

  <engine-venv>/python.exe bench.py <engine> <text.txt> <out.wav> [--voice NAME] [--threads N]

engines: chatterbox | qwen3tts | voxcpm
Text: plain paragraphs (blank-line separated); [beat]/[pause]/## lines are stripped.
Prints audio seconds, wall seconds, real-time factor (audio/wall) and peak RAM.
"""

from __future__ import annotations

import argparse
import re
import sys
import threading
import time
from pathlib import Path

import numpy as np
import soundfile as sf

sys.stdout.reconfigure(encoding="utf-8")


def paragraphs(path: Path) -> list[str]:
    out, cur = [], []
    for line in path.read_text(encoding="utf8").splitlines():
        line = line.strip()
        if line.startswith("#"):
            continue
        if not line:
            if cur:
                out.append(" ".join(cur))
                cur = []
            continue
        cur.append(re.sub(r"\[(beat|pause [\d.]+)\]", "", line).strip())
    if cur:
        out.append(" ".join(cur))
    return [re.sub(r"\s+", " ", p) for p in out if p]


class PeakRSS:
    def __init__(self):
        self.peak = 0
        self.stop = False
        import psutil  # only the engine venvs need it (compare.py imports this module too)

        self.p = psutil.Process()

    def __enter__(self):
        def run():
            while not self.stop:
                self.peak = max(self.peak, self.p.memory_info().rss)
                time.sleep(0.2)

        self.t = threading.Thread(target=run, daemon=True)
        self.t.start()
        return self

    def __exit__(self, *a):
        self.stop = True


def load(engine: str, voice: str | None):
    import torch

    if engine == "chatterbox":
        from chatterbox.tts import ChatterboxTTS

        m = ChatterboxTTS.from_pretrained(device="cpu")

        def gen(text):
            w = m.generate(text, exaggeration=0.45, cfg_weight=0.4)
            return w.squeeze(0).cpu().numpy(), m.sr

        return gen
    if engine == "qwen3tts":
        from qwen_tts import Qwen3TTSModel

        m = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice", device_map="cpu", dtype=torch.float32)
        print("  qwen speakers:", sorted(m.get_supported_speakers()), flush=True)
        spk = voice or "Ryan"
        style = "Calm, warm, unhurried documentary narrator. Clear and engaging, natural rhythm, not robotic."

        def gen(text):
            wavs, sr = m.generate_custom_voice(text=text, language="English", speaker=spk, instruct=style)
            return np.asarray(wavs[0], dtype=np.float32), sr

        return gen
    if engine == "voxcpm":
        from voxcpm import VoxCPM

        m = VoxCPM.from_pretrained("openbmb/VoxCPM1.5", load_denoiser=False, optimize=False, device="cpu")
        sr0 = getattr(getattr(m, "tts_model", None), "sample_rate", None) or 44100

        def gen(text):
            w = m.generate(text=text, cfg_value=2.0, inference_timesteps=10)
            return np.asarray(w, dtype=np.float32).reshape(-1), sr0

        return gen
    raise SystemExit(f"unknown engine {engine}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("engine")
    ap.add_argument("text", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--voice")
    ap.add_argument("--threads", type=int, default=0)
    a = ap.parse_args()
    import torch

    if a.threads:
        torch.set_num_threads(a.threads)
    paras = paragraphs(a.text)
    with PeakRSS() as mem:
        t0 = time.time()
        gen = load(a.engine, a.voice)
        tl = time.time() - t0
        parts, sr = [], None
        t1 = time.time()
        for i, p in enumerate(paras):
            w, sr = gen(p)
            parts += [w, np.zeros(int(sr * 0.6), np.float32)]
            print(f"  paragraph {i + 1}/{len(paras)} ({len(w) / sr:.1f}s audio, {time.time() - t1:.0f}s so far)", flush=True)
        wall = time.time() - t1
    audio = np.concatenate(parts)
    audio = audio / (np.max(np.abs(audio)) or 1) * 0.89
    a.out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(a.out, audio, sr)
    dur = len(audio) / sr
    print(f"RESULT engine={a.engine} voice={a.voice} audio={dur:.1f}s load={tl:.0f}s synth={wall:.0f}s rtf={dur / wall:.2f}x peak_ram={mem.peak / 1e9:.2f}GB sr={sr}")


if __name__ == "__main__":
    main()
