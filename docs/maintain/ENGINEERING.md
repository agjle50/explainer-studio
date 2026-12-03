# Engineering — how the framework's code must be written

Rules for kit, packs, tools and audio code. Each rule has the reason. Read with `LESSONS.md` (solved problems) and `CRAFT.md` (the video side). Compiled 2026-11-26 from the framework audit + Remotion / three.js / ffmpeg docs (sources at the end).

## 1. Determinism: every frame renders on its own
Remotion renders frames in any order, in several browser tabs, in separate chunks (`render.mjs`), and resumes after a crash. So:
- Everything visible is a **pure function of the frame** (or `t = frame / fps`). No state carried between frames, no `Math.random()`, `Date.now()`, `performance.now()`, timers, or physics stepping. Use `rng(seed)` from `three/textures.ts` and closed-form motion (`kf`, `interpolate`, parabolas for bounces).
- `useFrame` only for the post chain (PostFX). Scene code reads `useCurrentFrame()`.
- Ported timeline code (GSAP, HyperFrames) is rewritten as frame maths, never driven by a clock.
- A library that settles asynchronously (react-postprocessing's composer, Spark's splat sort) gets a kit wrapper that
  holds the frame with `delayRender` until it has settled for THIS frame, then `advance((frame * 1000) / fps)` (a
  timestamp from the frame, never the wall clock). Scenes use the wrapper (`Effects`, `Splats`); `es lint-scene`
  flags the raw library. Prove it with two separate renders of the same frame: byte-identical.

## 2. GPU resources: create once, dispose always
- Geometry / material / texture built in a component → `useDisposable(factory, deps)` (or `useMemo` + an effect that disposes).
- **One cleanup per resource group.** Never dispose a long-lived shared object in the cleanup of an effect that re-runs for other reasons (bug pattern found in VoxelBuild / MapCity: AUDIT-2026-11-26b B4/B5).
- Lights with `castShadow` own a shadow render target → `light.dispose()` on unmount.
- Module-level singletons (`M`, `TM()`, `styleFonts`, memoised textures) are fine: they live for the whole render.
- Per-frame changing data (particles, morphs): **update attributes in place** (`attr.array[i] = …; attr.needsUpdate = true`) instead of rebuilding geometry.
- Animated post settings (bloom, vignette, DoF focus, grain) update **effect uniforms in place**; the composer is rebuilt only when the *set* of effects changes.

## 3. Draw calls and detail
- Many copies of one mesh → `InstancedMesh` (MapCity, VoxelBuild). One material per instanced group.
- Share geometries and materials between meshes (`M.*`, `TM()`, `pvc(colour)` cache).
- Texture sizes: 1024² max for hero surfaces, 256–512² for repeats; procedural canvas textures are memoised by argument.
- Real-world units: 1 unit = 1 cm in the house studio; scenes in other units (metres, map units) set `createShot(…, { near, far })` and `SkyStudio unit`.

## 4. Colour and image quality
- Render output colour space **BT.709** (`Config.setColorSpace("bt709")`): the default tags BT.601 full range (measured on our own render: `yuvj420p`, `bt470bg`) [1].
- Intermediate frames: JPEG quality 80 is the Remotion default [1]. Dark gradients band at 80, so use **95 for finals** (or PNG for masters) and 80 for previews.
- x264: CRF 16 + preset `slow` for finals (better quality per bit, small cost next to frame rendering); `veryfast` for previews.
- Tone mapping: AgX (house, dark cinematic) · ACES (bright daylight) · Khronos **Neutral** (exact product colours) [2]. All three exist in postprocessing 6.39.
- Anti-aliasing: SMAA (current) can soften sub-pixel detail; MSAA is sharper on geometry edges [3]. Default since 2026-11-26: MSAA ×4 (`Stage3D msaa`, user-approved); pass `msaa={0}` for faster drafts.

## 5. Media in Remotion
- Audio: `<Audio>` from `@remotion/media` is the recommended component (Mediabunny decode, frame-accurate). `Html5Audio` is the legacy one [4]. Note: the new `<Audio>` changes pitch with `playbackRate` (set `preservePitch` to keep it) [4].
- Video clips: `<Video>` from `@remotion/media` [1].
- Fonts: `@remotion/google-fonts` loaders at module level (they block rendering until loaded).

## 6. Rendering tools
- **Bundle once, open the browser once.** Use `@remotion/renderer` (`bundle` → `selectComposition` → `renderMedia({ frameRange })` / `renderStill`) with one `openBrowser()` instance passed as `puppeteerInstance` to every call [5]. The CLI per chunk / per still starts a new process + Chrome each time.
- Measure concurrency per machine with `npx remotion benchmark --concurrencies 1,2,3,4` [1]; too high is as bad as too low. Store the winner in a machine profile, not in code.
- Validate every chunk (frame count), keep renders resumable. Audio is written in the SAME pass as each video chunk (Remotion `separateAudioTo`), never in a second pass over all frames: each chunk WAV must have exactly frames × rate ÷ fps samples and carries a key (`tools/lib/audio-chunks.mjs`: range, audio files in `public/`, bundle code or the chunk's scene fingerprint + timeline files). A cached video chunk with a stale key gets an audio-only render of just its range; chunks join with `ffmpeg -c copy` (measured sample-identical to one pass).
- **Code that runs every frame stays cheap.** Scene bodies call `t.at` / `t.word` on every frame, so `makeTimeline` normalises once and caches every answer; anything a scene computes from the manifest per frame should be memoised the same way (an uncached lookup cost +0.6 s/frame on a 45-cue scene).
- **Long tools publish progress** with `startJob` from `tools/render/jobs.mjs`: one entry per job in `~/.explainer-studio/jobs/`, joined through `EXPLAINER_JOB` when a tool runs another (render under preview/queue); Python uses `audio/jobs.py`. Best effort — a progress write never fails the job. The reader may be a client job panel or the agent (`list --json`, with a display-ready `line`), so keep entries self-describing.
- After a render, verify: colour tags, loudness/true peak, black frames, frozen frames, silence, flashes (CRAFT §9).

## 7. Audio pipeline
- Loudness: two-pass `loudnorm` (measure, then `linear=true` with the measured values) and verify the second pass stayed linear [6]. Target −14 LUFS integrated, ≤ −1 dBTP.
- Keep TTS engine-agnostic: one adapter interface (Kokoro, Chatterbox, Qwen3-TTS, VoxCPM…) behind `tts.py`, with the voice/speed/pause choice in the **project** (voice profile file), not in tool defaults.
- Python output on Windows: `sys.stdout.reconfigure(encoding="utf-8")`.
- Analysis (tempo, beats, onsets, pitch, pauses, pace) only through `audio/analyze.py` (librosa, imported lazily:
  it costs seconds); loudness and true peak through the BS.1770 meters in `sfxkit.py`. Test each measure against a
  signal whose answer is known (a click track, a pure tone with gaps).

## 7b. Tools and the `es` command
- A command lives in `tools/<stage>/<name>.mjs` (stages: setup, write, voice, build, look, render, publish, maintain);
  shared code in `tools/lib/`. Register it in `tools/lib/paths.mjs` (`TOOL_STAGE`) and in `es.mjs` (`COMMANDS`: stage,
  one-line summary, whether `--project` is the studio or the project folder, brief or full output), then
  `node es.mjs help --md > tools/README.md` (a unit test fails while they disagree).
- Tools call each other with `toolPath("name")`, never a hard-coded path to another script.
- Output for brief mode: one top-level line per result, starting with ✔ ✖ ⚠ ▶ ↻ or ♪; sub-steps indented (hidden in
  brief mode); support `--json` when an agent might parse the result.
- Anything an agent would otherwise read a large file for (a manifest, a catalog, a log) deserves a command that prints
  the answer in a few lines (`es cues`, `es find`, `es next` are the pattern).
- v1 paths (`tools/<name>.mjs`) are forwarders until v3; new docs use `es <command>` or the stage path.

## 8. Code quality
- TypeScript `strict`, no `any` except at vendored boundaries (`styles/stick/draw.ts` is `@ts-nocheck` on purpose and wrapped by typed entry points).
- Pure logic gets **unit tests** (timeline cue matching, `chunkWords`, `routePath`, `explodeY`, `kf`, SRT splitting, pronunciation rules).
- Lint + format: ESLint + Prettier (TS), Ruff (Python), run by `tools/maintain/check.mjs`.
- Paths in Node tools: `fileURLToPath(import.meta.url)`, never `new URL(…).pathname` (breaks on spaces).
- Windows: `npx`/`npm` need a shell, `ffmpeg` must not get one (`lib.run` handles it); Python paths `C:/…` not `/c/…`.

## 9. Reproducibility and supply chain
- Pin versions: Remotion exact; three/R3F/drei/postprocessing in a kit `package.json` (peer ranges) that `new-project` copies; Python via a lockfile (`uv pip compile`); vendor repos pinned to a commit SHA in `vendor.json`.
- Verify downloaded model files with SHA-256 before use.
- Never commit venvs, models, vendor clones, render scratch (`.gitignore`).

## 10. Documentation is part of the code
Every new reusable piece → CATALOG line. Every solved problem → LESSONS. Every session's changes → CHANGELOG. Style changes → `docs/guide/styles/<style>.md`. The skill (`skill/SKILL.md`) is re-installed with `node tools/setup/setup.mjs --skill`.

### Sources
1. Remotion docs: performance https://www.remotion.dev/docs/performance · quality https://www.remotion.dev/docs/quality · benchmark https://remotion.dev/docs/cli/benchmark
2. Tone mapping: https://discourse.threejs.org/t/tone-mapping-overview/75204 · https://gamedev.net/news/khronos-pbr-neutral-tone-mapper-released-for-true-to-life-color-rendering-of-3d-objects-r2733
3. MSAA vs SMAA: https://cloud.needle.tools/articles/antialiasing-and-postprocessing · https://react-postprocessing.docs.pmnd.rs/effects/smaa
4. Remotion `<Audio>` (@remotion/media) https://www.remotion.dev/docs/media/audio · Html5Audio https://www.remotion.dev/docs/html5-audio
5. Remotion SSR / openBrowser: https://remotion.dev/docs/ssr-node · https://www.remotion.dev/docs/renderer/open-browser · https://remotion.dev/docs/renderer/render-media
6. Two-pass loudnorm: https://dev.to/masonwritescode/two-pass-loudness-normalization-with-ffmpeg-loudnorm-the-right-way-1nm3 · https://ffmpeg.org/pipermail/ffmpeg-user/2022-March/054425.html
