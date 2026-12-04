# Lessons (solved problems — read before debugging)

Machine: Ryzen 5 3500U, Vega 8 iGPU, ~7 GB RAM, Windows 10.

## Rendering
- Always render three.js with `--gl=angle` (applyKit sets it). Concurrency 2 on this laptop.
- Benchmark (packet test, 1080p24, bloom+SMAA): ~0.3–0.45 s/frame → ~2–3 h per 15-min video.
- **`@react-three/postprocessing` `<EffectComposer>` renders an all-black frame under Remotion** when used directly: it builds its composer in an effect after the first draw, and Remotion draws once per frame. Fixed 2026-12-03 by kit `Effects` (`SettleFrame`: delayRender → one rAF → `advance` → continueRender); frames are byte-identical across renders. The house chain stays kit `PostFX` (drives `postprocessing` in `useFrame(..., 1)`).
- `<ThreeCanvas>` sets frameloop "never" while rendering and calls `advance()` per frame; animate only from `useCurrentFrame()`, never `useFrame` state.
- drei `Environment` / `ContactShadows`: pass `frames={1}` (static) — saves time, deterministic.
- `<Sequence>` inside a canvas needs `layout="none"`.
- **An SVG filter (e.g. `fk-glow`) on a perfectly horizontal or vertical line makes it vanish**: the filter region is a
  percentage of the element's bounding box, and a flat line's box has zero height (V01 scene 2's voltage panel was
  empty). Draw the glow as a wider translucent stroke under the line, or use `filterUnits="userSpaceOnUse"`.
- Wide "city of tiles" shots: a top-down grid big enough for a wide view is ~10,000 tiles a frame; a receding
  field (`SwitchField`: big tiles in front, single rects far away) gives depth for ~1,500 elements.
- **Per-frame lookups add up.** A scene's body runs on every frame; Networking V01 scene 2 called `t.word(…, within)`
  ~45 times, and the uncached lookup re-searched the sentences once per word in the scene (~1.6 M string
  normalisations a frame): 0.6 s/frame of a 0.14 s/frame scene, ~38 min per preview. `makeTimeline` now caches.
  Profile with single `renderStill` timings and bisect by stubbing parts of the scene (visuals off, sounds off).
- **A separate audio pass is a second render.** Remotion's `codec: "wav"` still evaluates every frame; on V01 it took
  ~81 min and once hit Node's 2 GB heap. `separateAudioTo` writes each chunk's audio during its video pass
  (+1.3 s per 144 frames measured, vs +5.1 s for a separate pass), sample-identical when joined.
- **Canvas renders are encode-bound, not draw-bound.** The motion-ad renderer spent 4 ms drawing a frame and 155–556 ms
  in `canvas.toDataURL` (JPEG, one main thread). Encoding in a pool of in-page workers (`OffscreenCanvas.convertToBlob`,
  same encoder and quality) while the next frame draws: 1.4–1.5× faster, bit-identical. Profile each step before
  optimising; two whole renders side by side only gained 1.3×.
- **Moving the framework folder breaks projects silently**: a hard-coded kit path in `remotion.config.ts` still
  type-checks (tsconfig is relative) but every bundle fails, and the project registry dropped the moved project
  without a word. Configs now try EXPLAINER_STUDIO → the relative path → the absolute one; doctor flags missing
  registered projects; `tools/maintain/audit.mjs` checks the kit lookup.
- Windows MAX_PATH: a project deep in Temp made headless Chrome fail with `spawn … ENOENT`. Keep project paths short.

## Project wiring
- Kit/pack files live outside the project. `applyKit` adds bundler aliases (`@kit`, `@pack/<name>`) AND `resolve.modules = [<project>/node_modules, "node_modules"]` so kit imports use the project's single React/three copy.
- TypeScript: tsconfig `paths` must map `"*": ["./node_modules/@types/*", "./node_modules/*"]` (@types first) and `@remotion/google-fonts/*` → `dist/cjs/*.d.ts`; include the kit/pack src dirs. `new-project.mjs` writes all of this.
- Node render APIs don't read remotion.config.ts → tools call the CLI instead.
- **create-video's template installs `remotion`, `@remotion/cli` and its eslint config at their LATEST version**, not
  the create-video version asked for: a new project got Remotion 4.0.548 under a 4.0.547 kit, and the kit's tests failed
  with "Multiple versions of Remotion detected". `es new` pins every Remotion package to the kit's version after it.
- **Lock files: write them with npm 10** (`npx -y npm@10.9.11 install --package-lock-only` in the project). npm 11 leaves
  optional `@emnapi/*` entries out that npm 10 (Node 22, CI, many users) requires, so `npm ci` fails with EUSAGE "Missing:
  @emnapi/core"; an npm 10 lock works with both (hit twice: c4303a6, and after the 2026-12-03 libraries).
- Tools: npx/npm are .cmd shims on Windows → need `shell:true`; ffmpeg/ffprobe must run WITHOUT a shell (`|` in filtergraphs gets eaten). `lib.run` handles both; pass args unquoted.

## 3D craft
- Canvas textures on a plane rotated `rotation-x={Math.PI/2}` read correctly from the front (an extra `rotation-z=π` mirrored the laptop screen).
- Point lights (physically based): intensities are large (packet light 260, key spot 2600) with `decay={2}`.
- Additive vertex-coloured tubes make good signal trails (black = invisible).
- Labels: project 3D → 2D with the same Shot used by the camera (`shot.project`) so overlays never drift.

## Audio / TTS
- Kokoro via **kokoro-onnx** in its own venv (`audio/.venv`, Python 3.12 via uv); models in `audio/models/` (v1.0 onnx 325 MB + voices 28 MB, from the kokoro-onnx GitHub release). ~1.3× real-time on this CPU.
- Windows console is cp1252: Python tools must `sys.stdout.reconfigure(encoding="utf-8")` before printing ✓/▶.
- Don't patch regex-heavy Python/JSON through bash heredocs + sed — backslashes get eaten. Use the Edit tool or write whole files.
- One-pole filters leave full-band hiss on noise SFX (seen in a spectrogram). Use `shaped_noise()` (STFT, log-Gaussian band) for whooshes/risers. Check SFX with `ffmpeg … showspectrumpic` + `volumedetect` since Claude can't listen.
- Some music sites (e.g. scottbuckley.com.au, mod_security) block scripted downloads. Don't spoof a browser — the user downloads the chosen track.

## Layout
- Terminal + 3D side by side: use shot `shift` (lens shift), not a far-away camera — pulling the camera back makes the scene tiny and dark (lights/fog are tuned for ~100–150 units).

## Blender + Blender MCP (installed 2026-11-26)
- Blender 5.3.0 via `winget install BlenderFoundation.Blender` → `C:/Program Files/Blender Foundation/Blender 5.3/blender.exe`.
- `uvx mcp-for-blender …` FAILS here: pywin32 install hits a file lock (os error 32, likely antivirus) inside uv's temp build dir. Fix: own venv with pip — `explainer-studio/blender-mcp/.venv` (`uv venv --seed --python 3.12`, then `python -m pip install mcp-for-blender`).
- The tool prints "→": set `PYTHONIOENCODING=utf-8` on Windows.
- `install-addon` picked an old Blender 5.1 folder; force the right one with `BLENDERMCP_ADDONS_DIR=…\Blender\5.3\scripts\addons`.
- Enable headlessly: `blender --background --factory-startup --python-expr "import bpy; bpy.ops.preferences.addon_enable(module='blender_mcp'); bpy.ops.wm.save_userpref()"` (only safe on a fresh install — it saves factory prefs).
- Registered: `claude mcp add blender -s user -- …\blender-mcp\.venv\Scripts\mcp-for-blender.exe`. Tools appear in NEW sessions; Blender must be running (addon starts its server on open; else N-panel → MCP for Blender → Start MCP Server). Telemetry is opt-in — leave it off.
- Blender can also be scripted directly without MCP: `blender --background --python script.py` (good for batch GLB export of pack assets).
- Music the user rejected: cinematic/orchestral/dramatic (Scott Buckley set). Target = Kurzgesagt / Branch Education: calm electronic underscore — warm pads, plucky arps, bells, gentle pulse, major/lydian, no big swells.
- Judge music UNDER a voice: mix it with the chosen narration, music −15 dB + `sidechaincompress` (thr 0.015, ratio 6, att 30 ms, rel 600 ms), loudnorm −16 LUFS for previews.
- Regexes in JSON written from shell heredocs: a regex word boundary (backslash-b) can land in the file as JSON's backspace escape, i.e. a real BACKSPACE character, and the rule silently stops matching. Edit audio/pronunciations.json with the Edit tool, then test with tts.spoken(). Repair: a.replace(chr(8), chr(92) + 'b').
- Scripts: check spelling against the project's locale before review (V1 draft had British spellings — fibre, labelled, funnelling).
- faster-whisper 1.2 + newer PyAV: passing a file path fails (`open() got an unexpected keyword argument 'metadata_errors'`). Decode with soundfile, resample to 16 kHz with soxr, pass the numpy array.
- Kokoro am_adam pace (V1 cold-open + bits, measured): speed 0.92 → 199 wpm while speaking / 168 overall; 0.86 → 189 / 160; 0.80 → 167 / 144; 0.80 + `--pause-scale 1.3` → ~135 overall. Kokoro `speed` < 1 slows less than you'd expect; pauses matter as much. Measure, don't assume.
- Kokoro mangles ONE-WORD sentences ("On." → "Oned", "LAN." → "land", "WAN." → "want", "Server." swallowed) — including ones created by a [beat] split ("On, [beat] or off." makes "On," its own sentence). Always give the word a phrase: "It's on, [beat] or it's off.", "From a PAN, to a LAN…", "It's a server." Lint scripts for 1-word sentences before voicing.
- Quick acronym lists ("PAN, LAN, MAN, WAN") blur; give each its own [beat]. Whisper base.en mis-hears LAN as "land"; use small.en for checks.
- Timeline cues: `at("Server.")` used to match the earlier "Client, and server." (plain contains) → inverted interpolate range crash. Now exact → starts-with → contains. Prefer distinctive phrases for cues anyway.
- Scenes whose objects run past ±400 units fall off the studio floor (plane 800×800) and float on the background → set `lighting.floorSize/floorCenter`.
- Real-scale assets (ServerRack 200 cm, City 400 cm) sit beyond the studio fog (110–230) at normal camera distances → render black. Scale them (~0.25–0.35) or widen `fog`.
- 3D review: render 12-frame sheets per batch of scenes (`stills.mjs --sheet`), fix, re-check — caught ~10 framing/scale bugs on V01 before any full render.
- Sharing previews: files over 30 MiB only reach the desktop app (not phone/web). Also make a small copy: `ffmpeg -i in.mp4 -vf scale=640:-2 -c:v libx264 -preset slow -b:v 170k -maxrate 260k -bufsize 520k -c:a aac -b:a 48k -ac 1 out.mp4` (17.8 min → 28 MiB). Render speed at 540p: ~0.07–0.1 s/frame (V01: 40 min).

## Style ports (claude-animation-skills, 2026-11-26)
- `npx remotion still` re-bundles the project on EVERY call (~15 s each). `stills.mjs` now bundles once (`remotion bundle`) and passes the bundle dir to each still — a 10-still sheet went from ~5 min to ~2–3 min.
- GSAP / HyperFrames timelines port to Remotion as pure functions of the frame: replace tweens with `interpolate`/`kf`, state between frames with closed-form maths (e.g. bounce = parabola per hop). Anything that accumulates per frame breaks chunked renders.
- SVG `strokeDasharray` draw-ons don't need `getTotalLength()` (no DOM measuring): sample the curve yourself and keep cumulative lengths (`smoothPath` in graph.tsx).
- AgX tone mapping (our default, dark cinematic) desaturates bright skies to grey-blue. Bright daylight looks (3D cartoon short) use `tone="aces"`.
- postprocessing 6.39 `DepthOfFieldEffect`: set `cocMaterial.focusDistance` / `focusRange` (world units); `worldFocusDistance/Range` are deprecated.
- A prop named like a local variable in the same scope (`tone` prop vs `const tone = new ToneMappingEffect`) → TS7022/TS2448. Suffix effect objects with `Fx`.
- Scenes not built in cm (map in map units, low-poly/humans in metres) need their own clip planes: `createShot(keys, { near, far })` — ShotCamera reads them from the shot.
- Low-res PS1 look in R3F: `ThreeCanvas dpr={1/3}` + `style={{ imageRendering: "pixelated" }}`; vertex snap + Bayer dither via `onBeforeCompile` on `project_vertex` / `dithering_fragment` (works on Lambert/Basic/Standard). Give the patched program a distinct `customProgramCacheKey`.
- Canvas-2D code written for a fixed 1080×1920 space: scale it by wrapping `ctx.setTransform` (multiply by the design scale) so library calls that reset the transform still land in design space (`StickCanvas`). Hard-coded centres (540/960) must become W/2, H/2.
- Whip-pan motion blur in the DOM: an SVG `feGaussianBlur stdDeviation="X 0"` filter gives a horizontal-only blur; CSS `blur()` can't.
- Python on Windows (Git Bash): paths must be `C:/…`, not `/c/…` (FileNotFoundError). Long Python edit scripts → write a .py file in the scratchpad instead of a heredoc (quotes inside break bash).
- Brand/creator-named styles: neutral names in our code, files and on screen (flat space, line-tree, voxel build, 3D cartoon short); keep the source skill name only as attribution.

## Audit #2 fixes (2026-11-26)
- **Default props that are functions/objects break memos.** `MapCity` had `river = (x) => …` as a default: a new function every render → the whole city (thousands of instances) was rebuilt EVERY FRAME. Defaults used in `useMemo` deps must be module constants. Part of why the reel now renders 1.9× faster.
- **Cleanup = one effect per resource group.** An effect that disposes several things re-runs when ANY dep changes and frees objects the next render still uses (VoxelBuild geometry, MapCity materials).
- **Crossfades: fade only the incoming scene.** Fading both scenes over black dips mid-transition; measured on V01 (luma sat below the straight line). The last scene's Sequence runs past the composition end, so its fade-out must end at `s.dur`.
- **Remotion's default colour tags are BT.601 full range** (`yuvj420p`, `bt470bg`): set `Config.setColorSpace("bt709")` (and pass `colorSpace` to the Node API). Verified with ffprobe: now yuv420p / tv / bt709.
- **`loudnorm linear=true` is only a request.** With peaks near the ceiling it silently switches to dynamic (AGC) mode. Master as: measure → one gain → 4×-oversampled limiter at the ceiling → re-measure (render.mjs). V01 segment: −16.3 LUFS/−1.0 dBTP → −14.3/−1.3.
- **Node render API**: `openBrowser()` once + `puppeteerInstance` everywhere; bundle with the CLI so `remotion.config.ts` (aliases, Rspack) applies — the Node bundler API doesn't read it, and render options (gl, jpeg, colorSpace) must be passed explicitly. The very first browser launch after a hang took 30 s (cold start / antivirus); normally 0.2 s.
- **Concurrency on the reference laptop**: 2 is fastest (0.177 s/frame); 3–4 are slower (iGPU-bound). Measure with `tools/setup/benchmark.mjs`, don't guess.
- **Testing kit code without new deps**: bundle `kit/tests/*.test.ts` with the project's esbuild (`nodePaths` → project node_modules), run with `node --test`. A deliberate re-break of the cue matcher made the right test fail (mutation check).
- **Windows `.cmd` shims** (prettier.cmd, npx, npm) need `shell: true`; ffmpeg/node/git must not get a shell (`lib.run` decides). In Git Bash, a stray `cat > file` with no input waits forever on stdin — pass `</dev/null` to long commands.
- **Paths from `import.meta.url`**: always `fileURLToPath` (a `new URL().pathname` copy was found in 4 tools, including one I re-introduced while fixing the others — grep the whole repo after a fix).
- **`freezedetect` on V01**: 23 stretches where the picture is completely static for 4–12 s (mostly 7–15 min). Data for the "looks empty" feedback: something should move or change at least every few seconds.
- **Resume must not mean stale.** Chunk reuse keyed only on frame count silently reused old picture after a scene edit or a --preview→--final switch (old tool too). Now a fingerprint (bundle *.js hash + range + chunk size + quality) wipes chunks when anything differs; the Rspack bundle hash is byte-stable across runs of unchanged code (checked), so crash-resume still works.
- **py_compile doesn't catch undefined names.** A misplaced edit put `polished` into a function where it didn't exist; only a linter (Ruff F821) sees that → Ruff is in check.mjs + CI. Python edit scripts that replace "the first occurrence" of a common snippet are risky: anchor on unique context.
- **Make-up gain + 16-bit WAV = clipping.** The first voice-chain draft peaked at +0.3 dBFS. Measure every new audio chain (ebur128 peak) and end it with a limiter; loudness is set later by the master anyway.
- **uvx/uv temp-dir installs fail here (os error 32, antivirus lock)** also for ruff: install tools into a real venv (`uv pip install --python audio/.venv …`).
- **Remotion's Node API finds (or DOWNLOADS, 300 MB) Chrome relative to the current directory.** A tool run from outside the project silently pulled a second copy into `./.remotion` — that was the "30 s cold start". `loadRenderer` now `chdir`s into the project; verified: run from another folder, 11 s, no download.
- **Subtitle line breaks**: a "weak" last word (this/the/of…) is only bad WITHOUT punctuation — "…as you watch this," is a natural break. Check new rules on real narration, not just unit tests.

## Audit #3 (2026-11-26)
- **A check that can't fail proves nothing.** My first scanner for unstable hook deps matched zero files because its regex was wrong. Every new check gets a deliberately broken sample first (done for kit lint, script lint, QA flashes, the model hash pin, the cmd.exe guard, the cue matcher).
- **Measure the knob before trusting it.** Chatterbox `cfg_weight` 0.4 → 0.3 is described as "slower pacing" but measured only 213 → 210 wpm. A pitch-preserving stretch (ffmpeg `rubberband`, speech settings) gave exactly the asked-for change (196 wpm) and, applied at assembly from cached takes, costs seconds. **But ears beat numbers:** the user heard echo in the 0.92 stretch (both the old and patched engine) and picked the natural pace; my metrics (modulation depth, decay tails, timing) showed nothing wrong. Don't time-stretch a neural voice: slow it with `pauseScale` and the script. When a judgment is about sound, the listener decides.
- **cmd.exe can't be made safe by quoting** (`%VAR%`/`!VAR!` expand inside quotes, `\"` isn't its escape). Refuse such arguments on the shell path instead.
- **Pin models like code**: revision + per-file SHA-256, verify BEFORE loading anything (especially pickled files like `conds.pt`), then go offline. Hash large files by streaming (a 650 MB `readFileSync` doubles RAM).
- **Unused dependencies are attack surface.** Chatterbox's demo UI (gradio + its web stack) carried most of the engine venv's advisories and is never imported — removing it beat working around it.
- **One decode, many analyses**: ffmpeg `filter_complex` with `split`/`asplit` into blackdetect, freezedetect, a 4×4 luma tap (stdout) and ebur128/silencedetect (`nullsink`/`anullsink`) — QA 3.5× faster.
- **Remotion NEEDS the bundle's source maps**: its renderer reads them when starting the server (symbolicate-stacktrace). Setting `devtool: false` to shrink bundles made every render crash with ENOENT on a `.js.map` — reverted; caught by testing before keeping the change.
- **`renderStill` per item is slow for 3D** (~13 s each on V01: a new page re-initialises WebGL, shaders, textures). For many stills use ONE `renderFrames({ frames: [...], muted: true })` — pages are reused (animatic: 1 min 20 s for 308 stills). `everyNthFrame` without `muted` crashed in Remotion's inline audio mixing.
- **Every chunk costs ~2.7 s of page warm-up** (measured: 1×288 frames 33 s vs 4×72 frames 41 s) → default chunk 1440 frames.
- **`useMemo` + `new THREE.*Texture|Geometry|Material` with deps = GPU leak** on every recompute (Laptop/Phone screens during typing, City materials when glow animates). Use `useDisposable`, or create once and set properties in place. kit lint rule 3 enforces it.
- **A security upgrade broke the voice engine, and cached tests hid it.** Upgrading setuptools (advisories) to ≥ 82 removed `pkg_resources`; resemble-perth (Chatterbox's watermarker, latest 1.0.1) imports it inside a try/except, so `PerthImplicitWatermarker` silently became `None` and every NEW synthesis crashed. My pace tests passed only because they reused cached takes. Fix: a one-function stdlib shim in `worker.py` + an engine import smoke test in `check.mjs` (mutation-tested). Rule: after changing an engine venv, run something that really imports and runs it — cached output proves nothing about the environment.
- **An upstream exact pin isn't the end of the road.** chatterbox-tts pins torch 2.6 / transformers 5.2 / diffusers 0.29 (vulnerable); it runs fine on torch 2.15 / transformers 5.24 / diffusers 0.43 (torchaudio only needs `torch>=2.11`). Try it in a separate venv (`EXPLAINER_ENGINE_VENV`), run the real pipeline, compare timing / timbre / intelligibility, then install the lock with `--no-deps`. Sample-level waveform correlation is useless for comparing TTS takes (≈ 0 even for the same voice); compare timing, spectral centroid and recognition instead.
- **A script can pass every structure check and still sound like AI.** V1 (rejected 2026-11-26) had hooks, turns and recaps, but 12 topics in 18 min, a `[beat]` after nearly every line, staccato fragments, formula reveals and triads. Slowing the voice doesn't fix rushed *content*: fewer ideas, each with set-up → example → idea → consequence. See NARRATION.md.
- **Sizing a series at maximum depth:** about 130 source words per finished minute (Networking V1: 45 min from note 00's first sections plus new material). The Networking course (≈ 300k words) came to ≈ 38 h → 81 videos averaging 28 min. Combine topics by theme; the user disliked a "Part 2" split that read as disorganized, so each video needs its own through-line (e.g. one zoom-out from two laptops to the internet).
- **Lint heuristics need false-positive checks too.** The first triad regex flagged 33 "lists" in video 1, almost all ordinary clauses with two commas. Test a style rule on a good script as well as a bad one; tighten until the good one passes and the bad one (V1 excerpt fixture) still fails.
- **SVG glow filters need a big filter region.** With the default (or -50%/200%) region, `feGaussianBlur` on small shapes is clipped to a visible square halo. Use x/y -300%, width/height 700% (FlatDefs does). Never put a blur filter on a perfectly horizontal or vertical line alone: its bounding box has zero height or width and the element disappears.
- **Flat 2D isn't automatically faster to render.** A flat-space frame with stars and several glow filters rendered at 0.17 s/frame at 1080p (96 frames, start-up included), about the same as the 3D Branch Dark scenes (0.18). Blur filters are the expensive part in Chrome. 2D saves time in building and checking (a still looks exactly like the final frame), not in rendering. If render time matters, use fewer glow filters (one glow group per scene, not one per element).
- **Long voicing batches must survive a crash.** The laptop died 3 sentences into a 236-sentence Chatterbox batch (≈ 5 h), and the takes only moved into the cache after the whole batch finished, so a crash lost everything. Now the worker writes each take atomically (`.part` → rename) and `tts.synth_batch` first finishes any takes an interrupted run left in `cache/_raw`, then voices only what's missing. Re-run the same command to resume.
- **Don't edit Prettier-formatted TSX with exact-string replaces from a script.** Root.tsx had been re-wrapped by Prettier, the replace silently missed, and the composition was never registered (stills: "Could not find composition"). Use the Edit tool, or assert the match count.
- **Write code-with-escapes through the Write tool, never through a bash heredoc into Python.** `\x00` in a heredoc'd Python string became a real NUL byte in test_audio.py (Python refuses NUL in source), and `\b` / `\n` turned into control characters in script-lint.mjs earlier. Write a .py file with the Write tool, or use the Edit tool.
- **A visual QA must be validated on known-bad footage.** visual-qa.mjs flagged 14 empty/lifeless stretches in the first Networking cold open, the one the user called empty and dull: the check measures the user's complaint.
- **Chrome renders aren't bit-for-bit repeatable** (two fresh renders of identical code: 240 of 261 frames differ, by invisible amounts, ≈ 53 dB PSNR). Compare renders with PSNR (> 50 dB = invisible), never with frame hashes.
- **Bare-number matching gives false sources**: "83" was "found" inside a hex device address (a4:83:e7). The fact ledger requires percentages to appear as percentages; keep checks unit-aware where it matters.
- **A 2-second safety margin made the scene cache re-render neighbouring short scenes.** Margins should only cover real uncertainty: the cache now reads lead/outro from the makeTimeline call, verifies them against the composition length, and only falls back to the margin when they don't match.
- **Wrap-around loops cross edges they shouldn't.** A car looping `x % width` drove off the end of the road and over the sea; a fish school wrapping across the frame swam through the ground. Give every moving thing a region (clip it, or animate start → travel → settle) instead of a free modulo loop. The user spotted the car; the fish were found while fixing it.

## Effects (2026-11-27)
- **GPU effects need HTML-in-canvas + WebGPU.** `@remotion/effects` runs inside `<HtmlInCanvas>`; Remotion's bundled Chrome 158 enables both for renders. Kit files import effect subpaths (`@remotion/effects/glow`): tsc resolves them only through the studio tsconfig path `@remotion/effects/*` → `./node_modules/@remotion/effects/dist/*.d.ts` (new-project.mjs writes it), because kit/src has no node_modules of its own.
- **Effect defaults are tuned for big, loud looks.** Light leak at progress 0.5 fills the frame, halftone is red, chromatic aberration 8 smears text. Use the presets in `kit/src/fx.tsx`.
- **Weather effects need `time`** (seconds from the frame) or they freeze.
- **feTurbulence noise lives in the element's user space.** Moving a filtered rect's x/y only moves the window; the pattern stays put. Move a parent `<g transform>` and shift the rect back by the same amount (see `Caustics`). Never wrap the offset with `%`: the noise is not periodic, so it jumps.
- **Rotate the outline, not the shading.** Rotating a whole shaded rock turns its light side away from the light. `ProcRock` rotates only the path, so every stone stays lit from the upper left.
- **Rays with a floor must reach it.** Lit pools drawn at a short ray's end float in mid-water; with `floorY` every ray now ends on the floor.
- **Use `React.useId` for SVG ids, cleaned of colons** (`useSvgId`): stable per mount and unique per page.
- **Check silhouettes for unintended shapes.** A single raised finger on a round fist (with bumps either side)
  reads as a rude gesture or worse in flat shapes, whatever the intent. Before showing a character or hand, look at
  it as a silhouette at thumbnail size and ask what else it could be read as.
- **A clip line in open view is a visible "mask".** Anything that loops or enters must start behind an occluder
  (land, an object, the frame edge); move the clip edge behind something that is drawn on top.
- **Light stays on its side of the surface.** A glow centred on the water line (and a blurred halo) spills into the
  air and reads as "weird fog". `GodRays` now clips everything to below its entry line `y`.

## Studio kit (2026-11-27)
- **Kit files import package subpaths through the studio tsconfig.** kit/src has no node_modules, so a subpath like
  `shiki/core` or `@remotion/effects/glow` needs a `paths` entry pointing at the studio's `node_modules/…/dist`
  (new-project.mjs writes them). Webpack resolves fine (remotion-kit.cjs adds the project node_modules).
- **Audio inside SVG: use a portal.** Kit pieces that live in an `<svg>` render their foley `<Sfx>` through
  `createPortal` into a hidden div outside the SVG (an `<audio>` element is invalid inside SVG in the preview).
- **kenney.nl download links are signed per browser session** (403 from curl). The same packs are mirrored on
  opengameart.org as plain files; never spoof a browser to get round it.
- **Check a new library's readme, not just its listing.** Listings can say CC0 while the bundled readme says
  otherwise. The importer records the source + licence per sound in `assets/sfx/lib/sources.json`.
- **A raised mitten reads as a fist; a wave needs an open hand** (palm, 4 short evenly spread fingers, thumb out)
  plus motion arcs. Cheering with raised fists reads fine.
- **Windows consoles are cp1252:** Python tools that print ✔/→ must `sys.stdout.reconfigure(encoding="utf-8")`.
- **A ring around a sphere must pass behind it.** A flat ellipse over a globe reads as "see-through". Mask the
  ring's back half (the upper half in its own tilted frame) where it overlaps the globe disc (cold open shot B).
- **Prettier version:** the check uses the pinned prettier (showcase/studio, 3.8.1). A bare `npx prettier` at the repo root may pick a newer global one that formats differently: format with the pinned binary: `showcase/studio/node_modules/.bin/prettier --write <files>`.

## Sound toolkit, voice, motion checker (2026-12-03)
- **Python text-mode writes on Windows turn `\n` into CRLF** (and git's autocrlf checks files out as CRLF), so a
  multi-line search pattern silently stops matching (a test-guard mutation went "missing"). Read and write with
  `newline=""` / `newline="\n"`, or bytes. Shell heredocs here can also eat backslashes: build `\r`, `\n` in a
  patch from `chr(92)`, then `node --check` / `py_compile` the file.
- **Loudness-match one-shots on max momentary (loudest 400 ms), not integrated LUFS.** Integrated LUFS undersells
  hits with tails, and pushing them to it over-limits the transient. Cap the limiting (2 dB, 4 for impacts).
- **A lone-sample click is all peak and no body:** grains of single impulses capped a sound's loudness at the
  true-peak ceiling. Use a few-ms decaying burst.
- **DC offset only means something on sustained sound.** A 60 ms click's mean isn't DC (a 25 Hz cycle is 40 ms).
- **Judge stillness against the frame's edges.** A slow 2% push on a nearly black end card changes 0.05 of 255 per
  pixel; a frozen frame changes 0. Pixel change ÷ edge contrast ≈ how far edges move per frame.
- **A cut is one big step with quiet frames either side;** a fast grow-to-fill ramps over several frames
  (5 → 26 → 113 → 57). A "6× the neighbours' median" rule called the 2D template's own transform a cut.
- **Synthetic test clips must look like renders:** hard-edged shapes moving under a pixel per frame don't change at
  all, and a sine drift stops and reverses (a real rule break). Anti-alias and drift steadily.
- **test-guard's Python scan must read a test body by indentation,** not "until the next `def`": a nested helper
  `def` hid the assertions after it.

## Libraries under Remotion, and audio analysis (2026-12-03)
- **Spark splats render before they are sorted** unless each frame waits: `await mesh.initialized`, then loop
  `spark.update({scene, camera})` + `advance` until `!sorting && !sortDirty && !dirty` (kit `Splats`). One
  SparkRenderer per WebGLRenderer, shared by every `<Splats>`.
- **`advance()` gets a timestamp from the frame** (`frame * 1000 / fps`), never `performance.now()`: R3F's clock and
  any effect reading it then match across chunked renders. `es lint-kit` flags wall-clock calls.
- **N8AO**: keep `accumulate` off (it changes the image every frame it runs) and `gammaCorrection` off inside PostFX
  (the tone-map pass does it; on, AO brightened the floor). Measured: floor unchanged (32.5), box bases 28.9 → 18.2.
- **Manim's `--transparent` writes qtrle**, which Chrome can't decode: convert to ProRes 4444 (`es manim --alpha`
  does) and play with `<OffthreadVideo transparent>`. Manim prints Unicode: reconfigure stdout to UTF-8 on Windows.
- **TinyTeX's .tar.xz isn't readable by Windows tar**: use the release's self-extracting .exe (`-o -y`) after the
  SHA-256 check.
- **lygia includes are bare sibling names** (`#include "snoise.glsl"` inside `generative/`): the loader tries the
  including file's folder first. Each file is inlined once.
- **librosa's beat tracker locks onto half-beats on fast or busy beds** (152 BPM for a 76 BPM cue): above 140 BPM
  `es beats` halves and keeps the stronger phase; with our own composer pass `--bpm`. It also **starts tracking on a
  strong beat**, so a click track always puts the accent at beat 0: test downbeat phase choice directly
  (`downbeat_phase`), not only through a track.
- **Pauses read low with librosa's default RMS window** (2048 samples smear gaps shut): use `frame_length=2*hop`.
- **A test file that doesn't parse makes every deliberate bug look caught.** A JS string broke across two lines and
  `test-guard --mutate` reported "all caught". The guard now runs each test target on the real code first.
- **Git Bash heredocs turn `\\` into `\`** on this machine: a Python patch written as a heredoc put real newlines and
  carriage returns into JS strings and regexes. Write patch scripts to a file (the Write tool), then run them.
- **es audit looked stalled** whenever one step ran over 2 minutes without an update (test-guard, smoke, pip-audit).
  Every long step now reports what it is on (`jobNote()` in child tools, `sub()` in audit.mjs).
- **A Manim clip must follow the video's own timeline**, not the manifest's raw seconds: the kit starts the first
  scene at frame 0 (its sentences sit `lead` later) and runs the last one `outro` past the narration, and projects set
  their own lead/outro (Networking V01: 2.6 / 2.5). `es manim` reads them from the video's `makeTimeline` call;
  verified frame-exact against `es cues` (cold open 2831 frames, payoff 1302).

