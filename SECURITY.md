# Security

Explainer Studio is a local, single-user video toolchain: it renders files on your own machine. It runs no server,
opens no ports, and needs no accounts, API keys or secrets. Its attack surface is **what it downloads and executes**.

## What is protected, and how (audits 2026-11-26, see docs/maintain/audits/AUDIT-2026-11-26b.md and -c.md)
| Surface | Protection |
|---|---|
| Model downloads (Kokoro, Parakeet) | HTTPS only (`curl --proto =https --tlsv1.2 --fail`), every file **SHA-256 pinned** in `tools/setup/setup.mjs`; a mismatch deletes the file and stops. |
| Chatterbox model (Hugging Face) | Pinned **revision** + SHA-256 of all 5 files in `audio/engines/worker.py`; verified before anything is loaded; weights are `safetensors`; `conds.pt` loads with `weights_only=True` only after its hash matches; the hub is set **offline** for the rest of the run. |
| Qwen3-TTS model (Hugging Face) | Pinned **revision** + SHA-256 of all 11 files it loads in `audio/engines/worker.py` (the two weight files cross-checked against the hub's published hashes); verified before loading, loaded from that local folder, hub **offline** for the rest of the run. |
| VoxCPM | Not pinned yet → `worker.py` refuses it unless `EXPLAINER_ALLOW_UNPINNED_MODELS=1` is set deliberately. |
| Python packages | Exact versions in `audio/requirements.lock` / `audio/engines/<engine>/requirements.lock`, audited with `pip-audit`. |
| npm packages | `package-lock.json`; kit versions pinned in `kit/package.json`; `npm audit`: 0 vulnerabilities. |
| Reference repos | Cloned at pinned commits (`vendor.json`); `setup` warns if a clone drifts. Read-only references — never executed by the tools. |
| Shell commands | Tools call programs with argument arrays (no shell), except `npx`/`npm`/`*.cmd` on Windows, where any argument containing `" % !` or a newline is **refused** (cmd.exe would expand or break it). No `eval`, no `exec` of strings. |
| CI | `permissions: contents: read`, `persist-credentials: false`, actions pinned to commit SHAs. |
| Secrets | None used. `.gitignore` excludes venvs, models, caches, machine profiles and render scratch. |

## Dependency status (2026-11-26)
`pip-audit` on `audio/requirements.lock`, `audio/engines/chatterbox/requirements.lock` and the live audio venv:
**no known vulnerabilities**. `npm audit` on both projects: **0**.

How the Chatterbox engine got there (it pins old, vulnerable versions upstream):
- `chatterbox-tts` 0.1.7 asks for `torch==2.6.0`, `transformers==5.2.0`, `diffusers==0.29.0` — all with advisories.
  We deliberately run it on **torch 2.15.0 / torchaudio 2.11.1 / transformers 5.24.1 / diffusers 0.43.0 /
  safetensors 0.8.0**, installed from the lockfile with `--no-deps` (so the old pins are never re-resolved).
  Verified end to end before adopting: the 17-sentence audition voiced through `tts.py` + `words.py` with identical
  timing (69.0 s / 57.9 s of speech), the same timbre (spectral centroid 1938 vs 1933 Hz) and the same
  intelligibility (Parakeet mean 0.943 vs 0.941); the model even loads faster (57 s vs ~5 min).
- The unused `gradio` demo UI and its web stack (starlette, fastapi, uvicorn) are removed; the worker never imports them.
- setuptools ≥ 82 (patched) no longer ships `pkg_resources`, which resemble-perth (the watermarker) imports:
  `worker.py` provides that one function from the standard library (`_pkg_resources_shim`), and `tools/maintain/check.mjs`
  imports the engine to prove it still loads.
`pip check` therefore reports chatterbox-tts's own pins as unmet — intentional and tested.
Qwen3-TTS and VoxCPM (2026-12-03): both now have a `requirements.lock`, so `es setup --engine` reproduces them exactly
and `es audit` checks them.
- VoxCPM: setuptools 84.2.1, datasets 5.2.0 and fsspec 2026.9.0. VoxCPM 2.0.3 asks for `datasets<4`, but only its
  training code imports `datasets`; inference imports cleanly. **0 known vulnerabilities.**
- Qwen3-TTS: pillow 13.0.0, setuptools 84.2.1 and accelerate 1.16.0 (qwen-tts asks for 1.12.0). Its unused `gradio`
  demo UI and web stack are removed, as for Chatterbox. The preview was re-voiced and works.
  **transformers stays 4.57.3**, because qwen-tts 0.1.1 (the latest) pins it and fails on transformers 5: a
  compatibility shim passes the first error, then config attributes are missing. This leaves 9 transformers advisories.
  Each needs a malicious model, config or checkpoint, or a code path the worker never runs (Trainer, X-CLIP
  conversion, LightGlue, `save_pretrained`, `load_custom_generate`). The worker loads only the SHA-256-checked
  Qwen files, offline. There are 9 entries but 6 distinct advisories, since three are listed twice.
  **Accepted by the user on 2026-12-03** in `tools/maintain/security-exceptions.json`, with a reason per advisory.

Manim add-on (2026-12-03): `addons/manim/requirements.lock` (33 packages, `es setup --manim` installs exactly these;
`es audit` audits them): **0 known vulnerabilities**. TinyTeX is downloaded from its GitHub release pinned by version
and SHA-256 (checked before it is extracted). New npm packages (`@react-three/postprocessing`, `n8ao`,
`@sparkjsdev/spark`, and `lygia` in non-commercial projects) are pinned exactly in kit/package.json; `npm audit`: 0.

### Security exceptions
`tools/maintain/security-exceptions.json` lists known advisories the user agreed to accept, each with its reason.
`es audit` shows them as a **warning** ("N accepted"), never as clean. An exception expires, and the advisories
**fail** again, when:
- the package's version in that lockfile changes (an exception names one exact version),
- a watched package changes in the lockfile, or PyPI has a newer release of it (for Qwen: `qwen-tts` past 0.1.1, so
  the transformers 5 fix may be possible),
- the review is over 90 days old (`maxDays`).
Add an exception only with the user's agreement and a reason for each advisory, and never to make an audit pass.
`tools/tests/security-exceptions.test.mjs` checks every entry has them.
Re-check after any engine change: `pip-audit -r audio/engines/chatterbox/requirements.lock` and
`node tools/maintain/check.mjs --project showcase/studio` (runs the engine import smoke test).

Remotion renders in headless Chrome downloaded by Remotion itself into the project's `node_modules/.remotion`.

## Rules for contributors (people and AI agents)
- New downloads: HTTPS + pinned SHA-256, never "latest".
- New model engines: pin the revision and every file's hash; prefer `safetensors`; never `trust_remote_code=True`.
- Never pass untrusted text to a shell; use `lib.run(cmd, [args])`.
- Run `node tools/maintain/check.mjs --project showcase/studio` before pushing (CI runs it too).

## Reporting
This is a personal project. Open an issue (without exploit details) or contact the maintainer privately.
