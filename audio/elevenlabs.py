"""
ElevenLabs narration for `es voice --engine elevenlabs` (called by audio/tts.py), plus the account/voice helpers.

  es voice --engine elevenlabs --account          plan, credits used/left, licence note (free, spends nothing)
  es voice --engine elevenlabs --voices           your voices: name, id, kind (free, spends nothing)
  es voice scripts/V01.md --out audio/V01 --engine elevenlabs --voice <id>             price it: prints the cost, spends nothing
  es voice scripts/V01.md --out audio/V01 --engine elevenlabs --voice <id> --spend-ok  voice it (only after the user said yes)

The key: environment variable ELEVENLABS_API_KEY, or a file ~/.explainer-studio/secrets/elevenlabs.key (one line,
outside the repo). It is never printed, logged or sent anywhere but api.elevenlabs.io. Every sentence is cached by
text + voice + settings, so re-running, re-timing or fixing one sentence never pays for the others again.

Voice profile options (voice.json "options"): model (default eleven_multilingual_v2), format (mp3_44100_128 works
on every plan; pcm_44100 needs a paid plan), stability, similarity_boost, style, speaker_boost, speed, language.
"""

from __future__ import annotations

import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

API = "https://api.elevenlabs.io"
KEY_FILE = Path.home() / ".explainer-studio" / "secrets" / "elevenlabs.key"
DEFAULT_MODEL = "eleven_multilingual_v2"
FREE_NOTE = (
    "ElevenLabs free plan: as of writing, audio from a free account is for non-commercial use and must credit "
    "ElevenLabs (check their current terms before publishing). For commercial videos use a paid plan or a local voice."
)


class ElevenLabsError(RuntimeError):
    pass


def api_key() -> str | None:
    k = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not k and KEY_FILE.exists():
        k = KEY_FILE.read_text("utf8").strip()
    return k or None


def need_key() -> str:
    k = api_key()
    if not k:
        raise ElevenLabsError(
            "no ElevenLabs API key. The user puts it in the environment variable ELEVENLABS_API_KEY, or in the file "
            f"{KEY_FILE} (one line). Never paste a key into the chat. No key? Use the ElevenLabs connector "
            "(es voice --list-sentences, then --import) or a local voice (kokoro, chatterbox)."
        )
    return k


def _req(path: str, key: str, body: dict | None = None, timeout: float = 120.0) -> bytes:
    data = json.dumps(body).encode() if body is not None else None
    for attempt in range(4):
        req = urllib.request.Request(API + path, data=data, method="POST" if data else "GET")
        req.add_header("xi-api-key", key)
        if data:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            msg = e.read()[:400].decode("utf8", "replace")
            if e.code == 429 and attempt < 3:  # busy: back off and retry
                time.sleep(2 * (attempt + 1))
                continue
            if e.code == 401:
                raise ElevenLabsError("ElevenLabs rejected the API key (401). The user should check or replace it.") from None
            if e.code in (402, 403) or "quota" in msg.lower():
                raise ElevenLabsError(f"ElevenLabs refused: out of credits or not on this plan ({e.code}): {msg}") from None
            raise ElevenLabsError(f"ElevenLabs error {e.code}: {msg}") from None
        except urllib.error.URLError as e:
            if attempt < 3:
                time.sleep(2 * (attempt + 1))
                continue
            raise ElevenLabsError(f"can't reach ElevenLabs: {e.reason}") from None
    raise ElevenLabsError("ElevenLabs kept answering 'busy' (429); try again later")


def account(key: str) -> dict:
    s = json.loads(_req("/v1/user/subscription", key))
    used, limit = int(s.get("character_count", 0)), int(s.get("character_limit", 0))
    return {"tier": s.get("tier", "?"), "used": used, "limit": limit, "left": max(0, limit - used), "resets": s.get("next_character_count_reset_unix")}


def voices(key: str) -> list[dict]:
    v = json.loads(_req("/v1/voices", key)).get("voices", [])
    return [{"name": x.get("name"), "id": x.get("voice_id"), "kind": x.get("category")} for x in v]


def credits_for(chars: int, model: str) -> int:
    """Estimated credits: about 1 per character; Flash/Turbo models about 0.5 (check the current price list)."""
    rate = 0.5 if any(w in model for w in ("flash", "turbo")) else 1.0
    return int(np.ceil(chars * rate))


def decode(blob: bytes, fmt: str) -> tuple[np.ndarray, int]:
    if fmt.startswith("pcm_"):
        sr = int(fmt.split("_")[1])
        return np.frombuffer(blob, "<i2").astype(np.float32) / 32768.0, sr
    a, sr = sf.read(io.BytesIO(blob), dtype="float32", always_2d=True)
    return a.mean(axis=1), sr


def speak(key: str, text: str, voice: str, options: dict, prev: str | None = None, nxt: str | None = None, seed: int | None = None) -> tuple[np.ndarray, int]:
    fmt = options.get("format", "mp3_44100_128")
    settings = {k: options[k] for k in ("stability", "similarity_boost", "style", "speed") if k in options}
    if "speaker_boost" in options:
        settings["use_speaker_boost"] = bool(options["speaker_boost"])
    body = {"text": text, "model_id": options.get("model", DEFAULT_MODEL)}
    if settings:
        body["voice_settings"] = settings
    if options.get("language"):
        body["language_code"] = options["language"]
    if prev:  # neighbouring sentences: the voice keeps one flow across separately voiced sentences
        body["previous_text"] = prev
    if nxt:
        body["next_text"] = nxt
    if seed is not None:
        body["seed"] = int(seed) % 4294967295
    return decode(_req(f"/v1/text-to-speech/{voice}?output_format={fmt}", key, body), fmt)


def price_or_stop(todo_chars: int, sentences: int, options: dict, spend_ok: bool) -> None:
    """Print the cost of the uncached sentences. Without --spend-ok, stop here (exit 3): the user decides."""
    key = need_key()
    model = options.get("model", DEFAULT_MODEL)
    cost = credits_for(todo_chars, model)
    acct = account(key)
    print(f"  ElevenLabs · {model} · {sentences} new sentence(s), {todo_chars} characters ≈ {cost} credits")
    print(f"  plan {acct['tier']}: {acct['left']} of {acct['limit']} credits left this period")
    if acct["tier"] == "free":
        print(f"  ⚠ {FREE_NOTE}")
    if cost > acct["left"]:
        raise ElevenLabsError(f"not enough credits: needs ≈{cost}, {acct['left']} left. Shorter script, a Flash model (≈half), or a local voice.")
    if not spend_ok:
        print("  ✋ nothing spent. Ask the user: spend these credits? If yes, run the same command with --spend-ok")
        raise SystemExit(3)


def main(argv=None) -> int:
    """es voice --engine elevenlabs --account | --voices"""
    sys.stdout.reconfigure(encoding="utf-8")
    argv = sys.argv[1:] if argv is None else argv
    try:
        key = need_key()
        if "--account" in argv:
            a = account(key)
            print(f"✔ ElevenLabs plan {a['tier']}: {a['used']}/{a['limit']} credits used, {a['left']} left")
            if a["tier"] == "free":
                print(f"⚠ {FREE_NOTE}")
        if "--voices" in argv:
            for v in voices(key):
                print(f"  {v['name']:<28} {v['id']}  ({v['kind']})")
    except ElevenLabsError as e:
        print(f"✖ {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
