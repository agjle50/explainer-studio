# audio/ · voice, timing, music and sound (Python)

Run through `es` (it picks this folder's venv): `es voice`, `es words`, `es revoice`, `es music`.
Guides: [docs/guide/SOUND.md](../docs/guide/SOUND.md), [docs/guide/NARRATION.md](../docs/guide/NARRATION.md).

| file | what it does |
|---|---|
| `tts.py` | script → `narration.wav` + `manifest.json` (every scene and sentence timed) + captions; Kokoro or an engine in `engines/`; per-sentence cache, resumable |
| `words.py` | word timings, word-exact subtitles, voice check (`voice-check.md`) |
| `revoice.py` | re-voices only the sentences the recogniser misheard |
| `check_voice.py`, `subs.py` | voice checking and subtitle helpers used by the above |
| `music.py` | the original procedural composer (`--cue curiosity`, scored to a length) |
| `sfx.py`, `ambience.py`, `sfx_library.py`, `sound_reel.py` | house sounds, ambience beds, the sound library index, audition reels |
| `jobs.py` | progress for `es jobs` (voicing reports sentences done) |
| `pronunciations.json` | words the voices say wrong, and what to say instead |
| `engines/` | optional voices in their own venvs (Chatterbox: natural human voice; see `engines/README.md`) |
| `requirements*.txt`, `requirements.lock` | pinned dependencies (`es audit` runs pip-audit on the locks) |
| `tests/` | unit tests (`es test`) |
