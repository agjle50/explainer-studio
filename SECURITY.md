# Security

Explainer Studio is a local, single-user video toolchain: it renders files on your own machine. It runs no server,
opens no ports, and needs no accounts, API keys or secrets. Its attack surface is **what it downloads and executes**.

## What is protected, and how (audits 2026-11-26, see docs/maintain/audits/AUDIT-2026-11-26b.md and -c.md)
| Surface | Protection |
|---|---|
| Model downloads (Kokoro, Parakeet) | HTTPS only (`curl --proto =https --tlsv1.2 --fail`), every file **SHA-256 pinned** in `tools/setup/setup.mjs`; a mismatch deletes the file and stops. |
| Chatterbox model (Hugging Face) | Pinned **revision** + SHA-256 of all 5 files in `audio/engines/worker.py`; verified before anything is loaded; weights are `safetensors`; `conds.pt` loads with `weights_only=True` only after its hash matches; the hub is set **offline** for the rest of the run. |
| Other TTS engines (Qwen3-TTS, VoxCPM) | Not pinned yet → `worker.py` refuses them unless `EXPLAINER_ALLOW_UNPINNED_MODELS=1` is set deliberately. |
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
