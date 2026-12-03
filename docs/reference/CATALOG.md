# Catalog — what already exists

Check here BEFORE building anything. Status: ✅ ready · 🟡 usable with caveats · 🔲 planned (not built).
Units: 1 three.js unit ≈ 1 cm. Desk/floor is y = 0. Default video: 1920×1080 @ 24 fps.

## Kit (`import { … } from "@kit"`)

### Stage & camera
| Name | Status | What / how |
|---|---|---|
| `Stage3D` | ✅ | Full-frame 3D scene: `<Stage3D shot={shot} overlay={<>labels</>}>{3D}</Stage3D>`. Includes ShotCamera, StudioLighting, PostFX. Props: `lighting` (StudioLightingProps or false), `bloom` (0.85), `vignette` (0.72), `fx`, `shadows` (real shadow maps), `grain` (0..1), `dof` `{focus, range, bokeh}`, `tone` `"agx"` (default) / `"aces"` (bright skies) / `"neutral"` (Khronos PBR Neutral: exact product colours), `msaa` (samples; **default 4**, user-approved; 0 = SMAA, faster), `ao` `{radius, intensity, falloff, quality}` (N8AO contact shadows; off by default). |
| `createShot(keys, {fov, aspect, near, far})` | ✅ | Camera move as keyframes `{frame, position, target, fov?, shift?, ease?}`. `shift: [x, y]` = lens shift as a fraction of the frame (+x moves the picture right — frees the left for a Terminal, keeps the camera close so lighting stays right). Returns `at(frame)`, `camera(frame)` (cached per frame), `project(p, frame, w, h)`, `near`, `far`. The SAME shot drives 3D camera and 2D labels; set `near/far` for scenes not in cm (metres: `near 0.05`). Following a moving object = dense keys with `ease: ease.linear`. |
| `ShotCamera` | ✅ | Inside a canvas: applies a Shot (Stage3D already includes it). |
| `StudioLighting` | ✅ | Approved studio: bg `#05070b` + fog, 4 Lightformer softboxes, warm key spot, cool rim, matte floor, contact shadows. Props: `background`, `fog`, `floor`, `floorSize` (default 800 — raise for long journeys), `floorCenter`, `envIntensity`, `keyIntensity`, `shadows`. Tuned for subjects within ±50 units of origin. |
| `PostFX` | ✅ | [AO (N8AO, deterministic: no accumulation)] → [DoF] → bloom (only HDR >1 glows) → AgX/ACES/Neutral tone map → vignette → [grain] → SMAA (or MSAA). Bloom, vignette, tone, grain and DoF update IN PLACE (animatable per frame); the composer rebuilds only when the set of effects changes. The house chain; an effect it lacks: `Effects`. |
| `Effects` (`@kit/three/Effects`) | ✅ | @react-three/postprocessing under Remotion: its EffectComposer + `SettleFrame` (one settle pass per frame, so no black frames). Children: any of its effects (Glitch, ChromaticAberration, Outline, GodRays, Pixelation, LUT…). In a bare ThreeCanvas, never with Stage3D's PostFX. Never import EffectComposer directly (`es lint-scene` flags it). |
| `Splats` (`@kit/three/Splats`) | ✅ | Gaussian splats with Spark: `src` a scan (.spz/.ply/.splat/.ksplat, log it in SOURCES) or `splats` made in code; `position`, `rotation`, `scale`, `opacity`. Each frame waits for Spark's sort (deterministic); a scan that fails to load fails the render. |
| `galaxySplats(opts)`, `cloudSplats(opts)` | ✅ | Procedural splats (seeded): a spiral galaxy (`count`, `arms`, `radius`, `twist`, `hue` core→rim) and a soft cloud (`count`, `extent`, `rgb`). |
| `ShaderPlane` / `ShaderQuad` (`@kit/three/ShaderPlane`) | ✅ | A full-frame GLSL fragment shader: `import frag from "./sky.frag"` (`#include` inlined by kit/glsl-loader.cjs; lygia only in a non-commercial project). Uniforms: `u_time` (from the frame), `u_frame`, `u_resolution` + yours. |
| `beatPulse`, `nearestBeat`, `snapToBeat`, `lastIndex` (`beats.ts`) | ✅ | Music sync from `es beats music.wav`: `beatPulse(frame, beatFrames, {half, from})` 1 on each beat, fading; `snapToBeat(frame, downbeatFrames, window, from)` moves a cut onto the beat. |
| `useDisposable(factory, deps)` | ✅ | `useMemo` + dispose on change/unmount. Use for every geometry/material/texture built in a component (GPU leak otherwise). |
| `SkyStudio` | ✅ | Bright blue gradient sky dome + shadow-only ground + daylight key (real shadows) + rim + softbox reflections — the 3D cartoon-short look. `unit` (100 for the cm world), `shadowSize`, `sunDir`, `sun`, `colors`. Use `<Stage3D lighting={false} shadows tone="aces">`. `skyMaterial(colors)`. |

### Materials (`M.*`, `pvc(color)`, `glow(color, k)`)
| Name | Status | Notes |
|---|---|---|
| `M.aluminium`, `M.aluminiumDark` | ✅ | laptop bodies, brushed metal |
| `M.graphite` | ✅ | dark device housings |
| `M.glossBlack`, `M.matteBlack` | ✅ | bezels/screens; sockets/vents |
| `M.rubberBlack`, `M.keycap` | ✅ | antennas, keys |
| `M.gold`, `M.copper` | ✅ | contacts, conductors |
| `M.clearPlastic`, `M.glass` | ✅ | RJ45 bodies; packet shells |
| `pvc(color)` | ✅ | cable jackets / boots, cached per colour |
| `glow(color, k)` | ✅ | HDR colour for `meshBasicMaterial toneMapped={false}` → blooms |
| `TM()` (texturedMaterials) | ✅ | Code-textured, memoised: `steel`, `steelDark`, `steelBright`, `brushedAluminium`, `wood`, `woodDark`, `concrete`, `plaster`, `cloth`, `carpet`, `copper`. |
| textures (`three/textures.ts`) | ✅ | Memoised canvas generators: `rng(seed)`, `steelTextures`, `chainmailTextures`, `woodTexture`, `fabricTexture`, `skinTexture`, `glowTexture`, `concreteTextures`, `brushedTextures`, `grimeTexture`. |

### FX (`three/fx.tsx`)
| Name | Status | What / how |
|---|---|---|
| `Sparks` | ✅ | Glowing particle burst at `t` seconds after its cue: `position count speed spread gravity life color size seed dir`. Pure function of `t`. |
| `Streak` | ✅ | Glowing tube from `a` to `b` (a projectile trail). |
| `GlowSprite` | ✅ | Additive glow billboard (`size`, `color`, `intensity`). |
| `ForceRipple` | ✅ | Shader rings spreading over a surface from `center` (impacts, signal spreading). |

### Overlays
| Name | Status | What / how |
|---|---|---|
| `Label3D` | ✅ | Callout pinned to a 3D point (static or `(frame)=>Vector3`): dot + leader + card. `title`, `rows: {key?, value, keyColor?, valueColor?}[]`, `timing: [in0,in1,out0?,out1?]`, `offset {x,y}`, `variant: "panel" \| "bare"`, `accent`. |
| `TitleTag` | ✅ | Top-left kicker + title. |
| `Terminal` + `typingFrames()` | ✅ | Animated terminal: `lines` = `{kind:"cmd", text, at, cps?, prompt?}` (typed, human rhythm) / `{kind:"out", text, at, color?}`; `marks` = `{line, match, at, until?, color, note}` highlight a substring + explanation, and DIM other lines while showing. Use `until` so marks appear one at a time. Window rect `x,y,width,height`, `fontSize`, `title`, `prompt`. Demo: Networking `PingDemo` (terminal left, 3D right via shot `shift`). |
| `SeriesTitle` | ✅ | In-video series title card: big spaced title + kicker, rules draw outward. |
| `InfoCard` | ✅ | Panel with optional title + lines (`{text, color, mono}`); accent bar. Lines can be revealed by setting color "transparent" until their cue. |
| `Caption` | ✅ | One centred line of big text (definitions, formulas); `mono`, `color`, `y`. |
| `BitRow` | ✅ | Row of 0/1 cells that light up; `reveal` 0..1, optional `label`. |
| `ScopeTrace` | ✅ | Oscilloscope trace of bits/levels with noise; `levels`, `values`, `misread` index highlight. |
| `QuestionCard` | ✅ | Recap question → think-timer bar → answer (timed by narration cues). |
| `MistakeCard` | ✅ | ✗ wrong → ✓ right pair. |
| `StopwatchTag`, `ScaleBar` | ✅ | Corner timer (s with 3 decimals); labelled scale with active stop. |
| `LeaderLabels` | ✅ | Column of numbered callouts tied to 3D points (dot → elbow → line → label): auto-stacked by screen height at `settleFrame`, numbered 01… top to bottom. `items {anchor(frame), title, note}`, `start`, `stagger`, `column`, `accent`, `end`. Teardowns (breakdown style). |
| `HeaderTable` (field-by-field packet header), `LowerThird` | 🔲 | Build when first needed (V3 / V10). |

### Animation helpers (`anim.ts`)
`clamp`, `ease.{smooth,travel,out,in,linear,out3,inOut3}`, `ease.backOut(s)`, `progress(frame,a,b,ease)`, `fade(frame,in0,in1,out0?,out1?)`, `sec(s,fps)`, `blink(frame,start,length,period)`, `kf(t, [[t,v],…], ease)` keyframes (numbers or arrays), `shake(t, amp, seed)` — all ✅.

### Fonts (`fonts.ts`)
`styleFonts.{poppins, interTight, pixelify, lora, montserrat}()` — lazy Google Font loaders (OFL; woff2 copies in `assets/fonts/`). Call at module level in the file that uses it — ✅.

### Theme (`theme.ts`)
`theme` colours, `fonts.sans` (Inter) / `fonts.mono` (JetBrains Mono), `type` sizes — ✅.

### Narration-driven timeline (`timeline.tsx`)
| Name | Status | What / how |
|---|---|---|
| `makeTimeline(manifest, {fps, lead, outro})` | ✅ | Scenes get their length from the voice. Returns `scenes[id]` (`from`, `dur`, `at(text)`, `span(text)`), `durationInFrames`, `speech` ranges (for ducking). |
| `NarratedVideo` | ✅ | Renders every scene in its own Sequence (true cross-dissolve: the incoming scene fades in over the outgoing one; the last scene fades out at the end), the narration track, and a ducked `MusicBed`. Scene components call `useScene()`. |
| `useScene().at("phrase")` | ✅ | Cue animations by **text** of the sentence (scene-relative frame) — survives script edits. Throws if the phrase isn't found. Match order: exact → starts-with → contains. |
| `useScene().word("phrase", within?)` / `.words` | ✅ | Cue on a **word** (Parakeet word timings from `audio/words.py`); falls back to the sentence start if a manifest has no words. `words` = `{w, from, to}[]` for karaoke / chunk captions. |

### Audio / narration
| Name | Status | Notes |
|---|---|---|
| `audio/tts.py` (Kokoro in-process ~1.3× real time; Chatterbox / Qwen3-TTS / VoxCPM via `audio/engines/`) | ✅ | `audio/.venv/Scripts/python.exe audio/tts.py <script> --out dir --profile <project>/voice.json` (engine, voice, speed, pauseScale, options) or flags `--engine --voice --speed --pause-scale`. Non-Kokoro engines voice all uncached sentences in ONE worker batch (model loads once), seeded per sentence. (a `.txt` narration file, or a video script `.md` — only its ```narration blocks are voiced) → `narration.wav` + `narration.srt` (broadcast rules via `subs.py`) + `manifest.json` (sentence & scene start/end seconds → drives the timeline). Per-sentence cache: edits only re-voice changed sentences. Script markup: `## scene: id`, `[beat]`, `[pause 1.2]`, blank line = paragraph pause, `#` comment. `--compare "v1;v2;…"` for auditions. |
| `audio/words.py` | ✅ | `audio/.venv/Scripts/python.exe audio/words.py <tts-out-dir>` — Parakeet TDT 0.6B (int8, sherpa-onnx) word timings → `manifest.json` `sentences[i].words`, `words.json`, and a sentence-level voice check in `voice-check.md` (mean similarity, flagged lines). ~5 min for an 18-min video. Preferred over check_voice. |
| `tts.py --polish` / voice.json `"polish": true` | 🟡 awaiting the user's ear | Voice chain: 80 Hz high-pass, gentle de-ess, 2:1 compression, −1 dBFS safety limiter; raw kept as `narration.raw.wav`. |
| `audio/subs.py` | ✅ | SRT builder + linter: ≤ 42 chars × 2 lines, ≤ 20 cps, ≥ ⅚ s, ≥ 2-frame gaps, breaks at grammar boundaries; word-exact when the manifest has word timings. Used by tts.py and words.py; `python subs.py <dir>` rebuilds. |
| `audio/engines/` (`worker.py`, `README.md`) | ✅ | Engine venvs + the batch worker. `node tools/setup/setup.mjs --engine chatterbox`. Speeds/RAM in the README. |
| `audio/check_voice.py` | 🟡 older | `audio/.venv/Scripts/python.exe audio/check_voice.py <tts-out-dir>` → `voice-check.md`: Whisper (faster-whisper base.en) transcribes the narration, compares each sentence with its spoken form, flags mismatches with timestamps, reports wpm per scene. Run after every voicing; the user only spot-checks flagged lines. |
| `audio/pronunciations.json` | ✅ | Regex → spoken text (spoken only; subtitles keep the written form). IPv4 addresses auto-spoken engineer-style ("one ninety-two dot one sixty-eight…"). Add terms as they come up. |
| `audio/sfx.py` → `assets/sfx/*.wav` | ✅ | 21 synthesised SFX (seeded, royalty-free): whoosh-soft, whoosh-camera, tick-label, click-soft, blip-data, hum-signal, riser-airy, packet-travel, arrive-chime (subtle) · impact-deep, error-buzz, storm-swell (punchy) · cartoon set: thud, clang, pop, boing, tweet, scribble, sparkle, waves, heartbeat. `--reel` makes an announced demo. |
| `audio/music.py` | ✅ | Procedural composer (original, royalty-free): cues `curiosity` (plucked arpeggio + pads + bells + light pulse), `underscore` (minimal, sits under voice), `wonder` (e-piano + pads + swell), `playful` (pizzicato + glockenspiel, for cartoon shorts). Instruments: `ks_pluck`, `pizz`, `glock`, `reed`, `strings`. `--cue X --seconds N --bpm B --key K --seed S` → any length, sectioned + looping, −3 dBFS. Verify with librosa (tempo/centroid) since Claude can't listen. |
| `Sfx`, `TypingSfx`, `MusicBed` (`audio.tsx`) | ✅ | All on `<Audio>` from `@remotion/media` (Remotion's recommended, frame-accurate). `<Sfx name at volume rate>` (rate changes speed + pitch); `<TypingSfx from frames>`; `<MusicBed src duration speech holdGap=1 attack=0.25 release=0.8>` ducks under narration: ranges closer than `holdGap` s merge (no pumping), slow release. `mergeSpeech`, `duckAt` exported (tested). Run `tools/build/sync-assets.mjs` first. |

## Styles (ported from claude-animation-skills, MIT — specs in `docs/guide/styles/`, demos in the showcase `Styles` folder)
All 🟡 = ported + demo renders, **awaiting the user's review** (not yet used in a real video).

| Style (doc) | Status | Kit pieces |
|---|---|---|
| graph (`graph.md`) | 🟡 | `LineGraph` (`styles/graph.tsx`) |
| minimalistic-graphics (`minimalistic-graphics.md`) | 🟡 | `StepsClimb` (`styles/minimal.tsx`) |
| line-tree (`line-tree.md`) | 🟡 | `BranchTree` (`styles/lineTree.tsx`) |
| flat space (`flat-space.md`) | 🟡 | `FlatSpace`, `FlatPlanet`, `StarField`, `PillTag`, `FLAT` (`styles/flatSpace.tsx`) |
| breakdown (`breakdown.md`) | 🟡 | `explodeY`, `explodedPoint` (`three/explode.ts`) + `LeaderLabels` |
| map-route (`map-route.md`) | 🟡 | `MapCity`, `MapLights`, `RouteRibbon`, `routePath`, `routeAt`, `MapPin`, `MAP` (`three/mapCity.tsx`) |
| low-poly (`low-poly.md`) | 🟡 | `LowPolyStage`, `ps1`, `lowPolyMaterials`, `pixelTex`, `useLowPolyRes`, `LowPolyCaption` (`three/lowPoly.tsx`) |
| voxel build (`voxel-build.md`) | 🟡 | `VoxelBuild`, `blockMatrix`, `makeVoxelTextures`, `voxelTex`, `Block` (`three/voxel.tsx`) |
| stick-figure (`stick-figure.md`) | 🟡 | `StickCanvas`, `S.*` drawing library (`drawStick`, `applyCam`, env props…), `walkLegs`, `walkArms` (`styles/stick/`) |
| 3D cartoon short (`cartoon-3d.md`) | 🟡 | `SkyStudio` + characters pack (humans, props) + FX + shorts toolkit |

### Shorts toolkit (`shorts.tsx`) — for reels / cartoon shorts in any style
| Name | Status | What / how |
|---|---|---|
| `chunkWords(words, {maxWords, maxChars})` | ✅ | Word timings → 1–3 word caption chunks (breaks on punctuation / sentence). |
| `ChunkCaption` | ✅ | Pop-in white bold caption with dark outline (Poppins), `lower` → lowercase, no punctuation (`capText`). |
| `ShotList` | ✅ | Shots in frames `{from, to, tr: "whip"\|"cut", render}`; whip = slide + horizontal motion blur (SVG filter). Only the active shot is mounted. |
| `DipToBlack` | ✅ | `fades: [out0, black, blackEnd, in1][]` in frames. |
| `Grade2D` | ✅ | Vignette + deterministic film grain over 2D or 3D. |

## Packs

### Networking (`import { … } from "@pack/networking"`) — previews in `packs/networking/previews/`
| Name | Status | What / how |
|---|---|---|
| `LAYER`, `CABLE`, `SIGNAL`, `LINK_LED` | ✅ | Colour language. **LAYER colours never change meaning**: ethernet blue, ip green, transport orange, app purple. |
| `Laptop` | ✅ | 32×22 cm aluminium laptop, terminal on screen (`screenLines`, `showCursor`, `lidDeg`, `rotationY`, `scale`, `portSide` left/right). Port: `laptopPortWorld(pos, rotY, side)`. |
| `HomeRouter` | ✅ | 28×4.5×17 cm router, 4 LAN + WAN, LEDs (`portActivity[]`, `linked[]`, `statusActivity`), antennas, `scale`. Ports: `routerPortWorld(i, pos, rotY)`, `ROUTER_PORT_XS`. |
| `RJ45Plug` | 🟡 | Fine in medium shots. **Not close-up quality** (contacts/latch crude) — needs a detail pass (Blender) before any macro shot. |
| `EthernetCable` + `cableBetween(from, to, via)` | ✅ | Tube along a curve with plugs; `cableBetween` builds a natural route between two ports (leaves straight, drops to desk, follows `via`). |
| `Packet` + `packetOnCurve(curve,u,lift)` | ✅ | Glass capsule, glowing core, one ring per header (front = outermost header). Emits a point light. |
| `SignalTrail` | ✅ | Additive glow along a curve behind the packet. |
| `PortPulse` | ✅ | Expanding ring at a port when something arrives. |
| `NetSwitch` | ✅ | 1U 24-port managed switch, per-port activity LEDs, SFP cages. |
| `ServerRack` | ✅ | Rack of servers with blinking LEDs (`blink` = frame/k). Real scale (200 cm tall) → use `scale≈0.3` in the studio. |
| `Chip` | ✅ | Package + gold pins + die with transistor cells lit by a bit `pattern`. |
| `RadioRings` | ✅ | Expanding Wi-Fi/radio rings (`t` seconds). |
| `FiberStrand` | ✅ | Glass core + cladding with light pulses for a bit string. |
| `CopperPairs` | ✅ | Ethernet cable cutaway: jacket peels back (`peel`) to 4 colour-coded twisted pairs. |
| `CoaxBus` | ✅ | Thick coax bus with taps, terminators, `broken` spot, travelling `glowAt`. |
| `TelegraphKey` | ✅ | Antique key on wooden base, `press` 0..1. |
| `NetNode`, `NetLink`, `LinkPulse` | ✅ | Diagram-scale devices (pc/switch/router/server; normal/active/down), links (idle/active/down with a gap), travelling pulses — topology & architecture scenes. |
| AP, modem/ONT, SFP module, cell tower, data hall | 🔲 | Planned per the Networking series plan. |

### Common (`import { … } from "@pack/common"`) — generic props
| Name | Status | What / how |
|---|---|---|
| `Phone` | ✅ | Smartphone with a chat screen (`bubbles`, `typing`) or custom canvas `draw`. |
| `WallSwitch` | ✅ | Wall light switch, `on` 0..1 animates the rocker + indicator. |
| `House` | ✅ | Tabletop house with gable roof and warm windows. |
| `City` | ✅ | Procedural night city with lit-window texture. Real scale → `scale 0.25–0.35`. |
| `Globe` | ✅ | Night globe with land dots + great-circle route arcs (`arcProgress`). |

### Characters (`import { … } from "@pack/characters"`)
| Name | Status | What / how |
|---|---|---|
| `CartoonHuman` | ✅ | `<CartoonHuman position rotationY height=170 outfit colors pose mouth/>` — cartoon person in the cm world. Outfits: casual, hoodie, vest, chainmail, plate, knight, archer. |
| `makeHuman(outfit, colors)` | ✅ | Vanilla builder (metres): `{root, j (joints), armor, setPose, setMouth}`. |
| `POSES`, `lerpPose`, `ikArm`, `aimNegY`, `torsoShell` | ✅ | Poses (stand, wave, point, think, shrug, typing, surprised), blending, 2-bone arm IK so hands grab things. |
| props: `pistol`, `gunArm`, `bullet`, `sword`, `shield`, `mace`, `arrow`, `bow`, `stand`, `disposeProp` | ✅ | Vanilla three builders (metres) with anchors (`muzzle`, `tip`, `head`, `nock`); `bullet` has a flatten morph, `bow.update(draw)`. Use via `<primitive object={useMemo(…)}/>`. |

## Tools (`es <command>`; scripts in `tools/<stage>/`, every command in [tools/README.md](../../tools/README.md))
| Tool | Status | Usage |
|---|---|---|
| `es.mjs` | ✅ | The one command: `es help` (by stage), `es help <command>`, project detection (`--project` filled in from the current folder), brief output (✔ ✖ ⚠ ▶ lines, full log in `~/.explainer-studio/logs/`, `--verbose`, `--json`), Python tools in the audio venv; `es install` puts `es` on PATH. |
| `addons/motion-ad` | ✅ | Motion ad style for businesses (8–20 s app / SaaS / product / logo ads, 4K): own engine (HTML canvas + headless Chrome; three.js; Blender level 3), storyboard-first GUIDE, templates, gl3d / puppet engines, review, sound and footage tools. `es ad-new`, `ad-stills`, `ad-render`, `ad-sheet`, `ad-mix`, `ad-sfx`, `ad-key`, `ad-split`, `ad-grid`, `ad-compose`; venv `es setup --motion-ad`. |
| `lint-scene.mjs` | ✅ | `es lint-scene [scene] [--id] [--json]` — every `t.at` / `t.span` / `t.word` cue (and `w(…)` helpers) checked against the narration exactly as the kit resolves it, scene map vs narration; file:line per problem; no render. |
| `cues.mjs` | ✅ | `es cues [scene] [--words] [--json]` — the video's scenes (frames, lengths) or one scene's sentences with scene-relative frames and narration time; word frames with `--words`. |
| `find.mjs` | ✅ | `es find <name or words> [--all] [--json]` — kit/pack exports from docs/reference/API.md: file:line, purpose, props read from the source; ≤ 15 results, best first. |
| `next.mjs` | ✅ | `es next` (alias `es status`) — a project in ~15 lines: the decided next step, the newest note, its jobs, newest outputs, the cue check, the commands that fit with paths filled in. |
| `setup.mjs` | ✅ | Bootstrap a fresh clone/machine: audio venv (`audio/requirements.lock`), Kokoro models (sha256-verified), vendor repos at pinned commits (`vendor.json`), installs `skill/SKILL.md`. `--skill`, `--no-vendor`, `--blender`, `--engine chatterbox`. Idempotent. |
| `new-project.mjs` | ✅ | `<dir> [--packs a,b] [--title T] [--format youtube\|reel] [--bare]` — scaffold on the kit's tested versions (`kit/package.json`, never @latest), + wire + typecheck + test still. Keep project paths short (Windows 260-char limit breaks headless Chrome). |
| `render.mjs` | ✅ | `--project <studio> --comp <id> --out <mp4> (--final \| --preview) [--frames A-B] [--chunk 1440] [--crf] [--x264-preset] [--jpeg-quality] [--scale] [--concurrency] [--loudnorm -14] [--no-audio] [--qa]`. Remotion Node API: one bundle + one browser; resumable chunks (a run fingerprint — code hash, range, chunking, quality — discards stale chunks after edits or a preview→final switch); BT.709. `--final` = CRF 16, x264 slow, JPEG q95, −14 LUFS / −1 dBTP mastering (one linear gain, or gain + 4×-oversampled limiter; never loudnorm's dynamic mode) + automatic QA. `--preview` = 540p, CRF 23, veryfast. Each video chunk writes its own audio in the same pass (`separateAudioTo`, `.parts/<chunk>.wav` + `.wav.key`): no second pass over the frames. A chunk's WAV must have the exact sample count and its key (`tools/lib/audio-chunks.mjs`: range, the audio files in `public/`, bundle code or the scene fingerprint + timeline files) must match; a cached video chunk with stale audio (re-voiced narration, new music) gets an audio-only render of just that range. Joined sample-identically (`-c copy`); a quality switch keeps the audio. |
| `remotion.mjs` (shared) | ✅ | `loadMachine`, `loadRenderer` (the project's own @remotion/renderer), `bundleProject` (CLI, so remotion.config.ts applies), `withBrowser`, `baseRenderOptions`, `progressPrinter`. |
| `benchmark.mjs` | ✅ | `--project --comp --frames A-B [--concurrencies 1,2,3,4]` → `machine.json` (not committed). Measured 2026-11-26 on the reference laptop: concurrency 2 = 0.177 s/frame (1: 0.203, 3: 0.186, 4: 0.209). |
| `qa.mjs` | ✅ | `<video> [--lufs -14] [--tp -1]` → `<video>.qa.md`. FAIL: codec/pix_fmt/BT.709 tags, AAC 48 kHz, loudness ±1 LU, true peak, > 3 flashes/s per 4×4 region (WCAG 2.3.1). WARN: black ≥ 1 s, frozen ≥ 4 s, silence ≥ 3 s. ~3.5 min for 18 min. |
| `animatic.mjs` | ✅ | `--project --comp --manifest --narration [--lead 1.5] [--at 0.4] [--scale 0.33] [--steps --every 12]` → one still per sentence held for its duration + the real voice (CRAFT §4); one `renderFrames` call over an explicit frame list (pages reused): 18-min V01 in 1 min 20 s. |
| `chapters.mjs` | ✅ | `--manifest --script [--out]` → YouTube chapter list from the script's scene headings (0:00 first, ≥ 3, ≥ 10 s each). |
| `render.mjs --scenes` | ✅ | `--scenes <manifest.json> --scene-map <scenes.ts>` — scene-aware cache: chunks cut at scene boundaries, each fingerprinted with only the code that can change its pixels (`tools/lib/scene-deps.mjs`: the scene file + its relative imports, the previous scene for the cross-fade, kit/packs/textures as shared). Editing one scene re-renders that scene (+ the next one's cross-fade). Tested: reused output is as close to a fresh render (56.7 dB PSNR) as two fresh renders are to each other (53.4 dB). |
| `queue.mjs` | ✅ | `add --name … -- <program> <args>` · `list` · `run` · `remove` · `clear` · `install`/`uninstall` (login launcher in the Startup folder) — overnight queue: jobs run one after another, an interrupted job resumes (the tools underneath resume their own work), 3 attempts each, logs in `.queue/logs/`. |
| `audit.mjs` | ✅ | `[--smoke] [--offline] [--json]` — the whole health audit in one command: doctor, check against every registered project, npm audit, each project's kit lookup, stalled/failed jobs, render `.parts` disk use, git state (and smoke with `--smoke`). One line per step; details in `~/.explainer-studio/audit/<time>.md`; exit 1 on a failure. |
| `jobs.mjs` | ✅ | `list [--json]` · `clear` — live progress of long jobs for any display (no Claude app panel exists yet; `list` is the reader): one small JSON per job in `~/.explainer-studio/jobs/` (`EXPLAINER_JOBS_DIR` overrides), written atomically about once a second. `render` reports chunks, frames and ETA, `preview` its six steps, `queue` one entry per queued job, voicing (`audio/tts.py` via `audio/jobs.py`) its sentences; a tool started inside another joins that entry through `EXPLAINER_JOB`, so one bar follows the whole job. Listing sweeps dead processes (running → failed) and marks silent ones stalled. |
| `fact-ledger.mjs` | ✅ | `<script.md> [--sources concepts.md,…] [--min 13]` — every number and date in the narration (spelled-out numbers, years, percentages, fractions, bit patterns) next to the source that has it; flags any it can't find. Percentages must appear as percentages. Checks presence in the sources, not truth. |
| `context-pack.mjs` | ✅ | `--project <dir>` → `<project>/CONTEXT.md`: one page to start a session from (STATUS's "Current state", latest lines, voice, style execution, files, latest framework changes). `preview.mjs` refreshes it. |
| `kit-sheet.mjs` | ✅ | renders `docs/guide/styles/flat-kit-sheet.png` (every flat piece on one image, showcase comp `FlatKitSheet`). Re-run after kit changes. |
| `preview.mjs` | ✅ | `--project --comp [--id --from <tts-out> [--music]] [--cues] [--level 4] [--fresh]` — one command, voice-ready → phone-ready: sync narration + assets, contact sheet at the cues, 540p render, visual QA, 360p phone copy. Run it in the background and wait once. |
| `scene-stubs.mjs` | ✅ | `--script --project --id [--music] [--force]` — script → one starter `.tsx` per scene (notes as doc comment, a `cue` object with the shortest unique phrase per sentence, a working placeholder that shows the sentence being spoken), `scenes.ts`, the composition. Never overwrites without `--force`. |
| `visual-qa.mjs` | ✅ | `<video> [--level 1-6] [--empty-sec 2] [--still-sec 4]` — pixels only, ~4 s for a 2-min video: EMPTY thirds (one flat colour), LIFELESS stretches (too few regions moving for the detail level), FROZEN picture. Can't see layout or meaning. |
| `catalog-gen.mjs` | ✅ | `[--check]` — generates `docs/reference/API.md` (every kit/pack export + the first sentence of its doc comment); `check.mjs` fails if it's stale. |
| `stills.mjs --cues` | ✅ | `--comp --cues <manifest.json> [--lead] [--at 0.6] [--max 24] [--scene id]` — contact-sheet frames picked from the narration (one per sentence, thinned evenly). |
| `course-size.mjs` | ✅ | `<notes-dir> [--per-min 130] [--out sizes.md]` — words per `## ` section of a text course and minutes at maximum depth (130 source words per finished minute, calibrated on Networking V1, ±25%), to group topics into 10–30 min videos. ★ topics not in the notes are estimated by hand. |
| `script-lint.mjs` | ✅ | `<script.md> [--wpm 150] [--pause-scale 1.3] [--out report.md]` — checks a script against CRAFT + NARRATION (incl. the humanizer patterns, NARRATION §3a) before voicing; self-tested by check.mjs on tools/fixtures/slop-script.md: AI-sounding phrases, staccato runs, `[beat]` density, monotone rhythm, triads, formula reveals, forward-reference overuse, sources, hook ≤ 30 s, a "but" per chapter (ABT), misconception moment, chapter length, sentence length, one/two-word sentences (TTS), on-screen redundancy, recap; per-scene length estimate. Template: `docs/reference/templates/script-template.md`. |
| `lint-kit.mjs` | ✅ | Kit static checks run by `check`: inline-default props used whole in hook deps (re-run every frame — the MapCity bug), non-deterministic calls in render code, useMemo creating THREE textures/geometries/materials with deps (GPU leak — the Laptop/Phone bug). |
| `lint-docs.mjs` | ✅ | Run by `check`: every relative Markdown link and backticked file path in the docs must exist (vendor paths skipped when `vendor/` isn't cloned). |
| `test.mjs` | ✅ | Unit tests: `kit/tests/*.test.ts` (bundled with the project's esbuild, `node:test`) + `audio/tests/` (unittest). 31 tests. |
| `stills.mjs` | ✅ | `--project <studio> (--comp <id> --frames 1,2,3 \| --comps A:10,B:20) (--sheet out.png [--cols] [--width] \| --out-dir d [--names a,b]) [--scale 0.5] [--keep]` — one bundle + one browser per call (~1 s per still after a ~7 s bundle). |
| `check.mjs` | ✅ | `--project <studio> [--still <comp>] [--no-tests]` — framework self-check: tsc (kit + packs), project versions vs `kit/package.json`, unit tests, `prettier --check`, Ruff (F/E9/B: undefined names, likely bugs), docs integrity (`lint-docs.mjs`), kit lint, script linter on the template, py_compile, node --check, JSON + regex sanity. Also runs in CI (`.github/workflows/check.yml`). |
| `contact-sheet.mjs` | ✅ | `<video> <out.png> [--count 12] [--cols 3] [--width 640]` |
| `sync-narration.mjs` | ✅ | `--project <studio> --id V01 --from ../audio/V01 [--music file]` → wav to `public/narration/`, manifest to `src/videos/<id>/`, srt to `output/`, music to `public/music/`. |
| `sync-assets.mjs` | ✅ | `--project <studio> [--include sfx,hdri,music,fonts]` → `<studio>/public/kit/`. SFX only by default (every bundle copies public/). |
| Thumbnail | ✅ | A 1280×720 Remotion still comp per video (recipe in `docs/guide/styles/branch-dark.md`), `npx remotion still Thumbnail<id> out.png`. |
| Blender 5.3 + Blender MCP | ✅ | Claude drives Blender (new sessions, Blender open) for high-detail models → export GLB into `packs/<topic>/models/`. Headless scripting also works. Setup notes in LESSONS. |
| librosa (in `audio/.venv`) | ✅ | The one audio-analysis library (PHILOSOPHY §2): `es analyze beats\|voice\|sfx`, `es beats`, the voice lab's measured line, `es sfx measure`'s onset. |
| `audio/analyze.py` | ✅ | `es analyze beats <music>` (tempo, beats, downbeats, onsets in seconds and frames → `<file>.beats.json`; `--bpm` when known), `es analyze voice <take>` (pitch, range, brightness, pauses, pace), `es analyze sfx <sound>` (onset, attack). |
| `addons/manim` | ✅ | Maths that moves: `es manim scene.py Scene --out clip.mov --alpha --cues <manifest> --scene <id>`; `es_manim.cue/wait_until/scene_length/THEME`; template `templates/pythagoras.py`. Setup `es setup --manim`. GUIDE: `addons/manim/GUIDE.md`. |
| `assets/hdri/*.hdr` | ✅ | 9 CC0 Poly Haven HDRIs (2 studio: ferndale_studio_04, monochrome_studio_02). See SOURCES. |

## Vendored toolkits & style options
Seven third-party repos in `vendor/` (lemo-opuscar 99 styles, pixelfx, ClaudeAnimationBase, mcp-for-blender, librosa, three.js, claude-animation-skills) — what each offers and how styles are chosen: `docs/guide/STYLES.md`. Licenses: `assets/SOURCES.md`. claude-animation-skills is fully ported (Styles table above).

## Showcase (`showcase/studio`)
Bare Remotion project with every pack wired. `Styles/` folder: one demo composition per ported style (`Style-Graph`, `Style-Graph-Reel`, `Style-Minimal`, `Style-LineTree`, `Style-FlatSpace`, `Style-Breakdown`, `Style-MapRoute`, `Style-LowPoly`, `Style-Voxel`, `Style-Stick`, `Style-Films3D`). Copy a demo as the starting point for a new scene in that style.

## Flat-space scene kit (2026-11-27)
| Item | Where | What |
|---|---|---|
| `FLAT2`, `FlatStage`, `FlatDefs`, `ShadedRect`, `SvgTag`, `SvgText`, `squareWave`, `wavePath` | `kit/src/styles/flatKit.tsx` | flat-vector scene building blocks (see docs/guide/styles/flat-space.md) |
| `FlatPhone`, `FlatRouter`, `FlatHouse`, `FlatSatellite`, `SwitchTile`, `CableSection`, `BitTrace`, `ChatScreen` (generic messaging app inside FlatPhone), `LandingStation` (cable landing station) | `packs/networking/src/flat.tsx` | networking devices and places in the flat look |
| `pop`, `Popped`, `camera`, `Shots`, `ZoomThrough`, `DrawPath`, `LabelSet` | `kit/src/styles/flatRecipes.tsx` | shot recipes: camera with parallax, pop-ins, cross-faded shots at cue frames, zoom-through, self-drawing paths, staggered labels with leader lines |
| `FlatEarth`, `earthPoint` | `kit/src/styles/flatEarth.tsx` | real Earth in flat colours (continents, clouds, city lights, terminator, storms), canvas; `earthPoint(lon, lat, …)` pins things to real places (needs `sync-assets --include textures`) |
| `Moon`, `FlatCloud`, `CloudLayer`, `Skyline`, `StreetLamp`, `Tree`, `FlatCar`, `Person`, `Fish`, `FishSchool`, `Seaweed`, `Bubbles`, `Rock`, `LightRays`, `Ship`, `WaterSurface` | `kit/src/styles/flatScenery.tsx` | background life so scenes never feel empty (style brief §3–§4); all take `t` (seconds). `Rock seed` = generated rock; `LightRays` is deprecated (use `GodRays`) |
| `GodRays`, `Caustics`, `Motes`, `LightPool`, `Haze`, `Grain`, `Vignette`, `Bloom`, `Graded`, `organic`, `organic3` | `kit/src/styles/flatFx.tsx` | SVG light and texture: volumetric rays (halo, core, fibres, floor pools, lit dust), moving caustics, bounded particles, soft light pools, fog, grain, grade. Guide: docs/guide/EFFECTS.md |
| `FlatCharacter`, `mouthFromWords` | `kit/src/styles/flatPeople.tsx` | stylized person that stands / walks / sits; actions idle, phone, wave (open hand), shrug, think, cheer; expressions neutral, happy, surprised, confused, worried; talks from word timings; mitten hands only |
| `BarChart`, `LineChart` | `kit/src/styles/flatCharts.tsx` | animated flat charts: bars grow staggered and count up (highlight one), lines draw with a soft area |
| `FlatIcon`, `IconBadge`, `Formula`, `CodeBlock` | `kit/src/styles/flatInfo.tsx` | ~1,600 Lucide icons (ISC) in SVG scenes, icon badges with labels, LaTeX maths via KaTeX (MIT), highlighted code / terminal that types itself via Shiki (MIT) |
| `Foley`, `FoleySound`, `FOLEY_ROLES`, `pickSound` | `kit/src/foley.tsx` | automatic foley: Shots, ZoomThrough, LabelSet, DrawPath, Popped(`at`) sound by themselves inside `<Foley>`; role pools; guide docs/guide/SOUND.md |
| `Ambience`, `LibSfxName`, `SFX_POOLS` | `kit/src/audio.tsx`, `kit/src/sfxLibrary.ts` (generated) | looping ambience beds with fades; the 538-sound library (Kenney packs + the generated motion pack) as type-checked names and category pools |
| `FlatPerson`, `PhoneHand` | `kit/src/styles/flatPeople.tsx` | stylized people ("bean" = standard, "figure"), seated on a sofa with a phone, face lit by the screen, seeded hair/skin variety; hands around a phone in two passes (back / front), "mitten" = standard (thumb types) |
| `ProcRock`, `Pebbles`, `rockPath`, `shadeHex`, `mixHex`, `useSvgId` | `kit/src/styles/flatProcedural.tsx` | generated variation: every seed a different rock; scattered non-overlapping pebbles (soil, gravel); blob outlines; colour helpers |
| `FxLayer`, `looks`, `accents`, `weather` | `kit/src/fx.tsx` | GPU effects (90, `@remotion/effects`) over a shot with tuned flat-style presets (filmic, dreamy, neon, underwater, glitch, shine sweep, light leak, trail, rain, snow). Catalog: docs/reference/EFFECTS-CATALOG.md |
| `FlatLightSwitch`, `FlatLamp`, `Odometer`, `CarDashboard`, `Typewriter`, `Desk`, `Blackboard`, `VacuumTubeRack`, `Mainframe`, `PeriodRoom`, `WallNote`, `DinerBooth`, `Ruler`, `Stopwatch`, `WashingMachine`, `FishTank`, `Medal`, `PhotoLandscape`, `photoColor` | `kit/src/styles/flatProps.tsx` | everyday and period props: odometer with the real carry, generated vacuum-tube racks (one can burn out), generic 1960s computer cabinets, era-tinted rooms with a night window and warm light, a diner booth, a "photo" that pixelates into cells sampled from the same picture (Networking V01) |
| `MiniTile`, `SwitchCity`, `SwitchField`, `ChipPackage`, `PhoneInside`, `CHIP_IN_PHONE`, `TransistorSection`, `BitTray`, `HexCard`, `SpeedScreen`, `WifiSettingsScreen`, `PointContactTransistor` | `packs/networking/src/flatChip.tsx` | inside the phone: switch tiles, the die top-down (`SwitchCity`) or as a receding landscape (`SwitchField`, cheap far rows), phone internals, a real MOSFET cross-section (gate → channel → current), byte trays, flipping hex cards, generic speed-test / Wi-Fi settings screens, the 1947 point-contact transistor |
| `FlatLaptop`, `Teleprinter`, `CodeChart`, `RetroTerminal`, `Trace`, `levelsFromBits`, `manchesterLevels`, `TwistedPair`, `PAIR_COLORS`, `CableCutaway`, `Constellation`, `FibreCore`, `FlatTelegraphKey`, `Repeater` | `packs/networking/src/flatSignal.tsx` | signals and their machines: traces (square/smooth, noise, attenuation, reveal), Manchester, twisted pairs with front/back crossings, an Ethernet cable peeling to 4 pairs, QAM constellations with noise blur, a fibre with total internal reflection and coloured channels, teleprinter / code chart / 1970s terminal, telegraph key, undersea amplifier |

## Networking flat diagrams (`packs/networking/src/flatDiagrams.tsx`)
| piece | what |
|---|---|
| `BitRow` | a row of bits (lit 1s, dark 0s), byte gaps, place values, staggered reveal |
| `BinaryValue` | binary ↔ decimal: place values, the lit ones summed ("64 + 8 = 72"), the character |
| `PacketStrip`, `HEADERS` | a packet as header segments + payload; headers wrap on (encapsulation) or peel off |
| `LayerStack`, `TCPIP_LAYERS` | the protocol stack with a highlighted layer and a message travelling down / up |
| `SeqDiagram` | lanes per device, arrows in order that draw with their travel time |
| `IpAddress` | IPv4 octets, their binary, and the network / host split for a prefix |

## Sound tools
| tool | what |
|---|---|
| `audio/sfx_library.py` | import a sound pack into `assets/sfx/lib` (convert, trim, normalise, categorise) and rebuild the index, `kit/src/sfxLibrary.ts`, `docs/reference/SFX-CATALOG.md` |
| `audio/ambience.py` | synthesise the ambience beds (seamless loops, seam + peak check) |
| `audio/sound_reel.py` | spoken audition reel of beds + library for the user |

## Workflow tools added in the release audit (2026-11-28)
| tool | what |
|---|---|
| `tools/setup/doctor.mjs` | machine health check for onboarding: prerequisites, models, studio, skill; `--install` fixes (winget / brew / apt + setup); `--onboarded` |
| `tools/maintain/smoke.mjs` | renders first/middle/last frame of every composition in a studio; reports crashes and page errors; slowest comps |
| `tools/look/review.mjs` | the user's timestamped notes → exact labelled frames from a rendered video (ffmpeg, no re-render) |
| `tools/publish/publish.mjs` | upload kit: title, description with chapters, sources and credits, pre-upload checklist |
| `tools/setup/config.mjs` | per-user settings in ~/.explainer-studio/config.json: the projects folder (inside the framework or outside); never assumed, asked in onboarding |
| `tools/setup/resolve.mjs` | finish a merge/rebase: regenerate generated files, higher VERSION, keep both changelog sides, show real conflicts with both sides; runs the check when clean |
| `tools/maintain/changes.mjs` | change fragments in `docs/maintain/changes/` (`add`, `list`) and releases (`release patch / minor / major`: fold into CHANGELOG + bump VERSION) |
| `tools/setup/update.mjs` | safe framework update: refuses on local changes / diverged history, fast-forward pull, targeted setup, checks, what's new; `--check` for the doctor |
| `local/RULES.md`, `VERSION`, project registry | personal git-ignored rules read by the skill; semantic version; `~/.explainer-studio/projects.json` (new-project registers) |
| bundle reuse | `tools/lib/remotion.mjs` skips re-bundling when nothing changed (fingerprint of sources + config); stills 15 s → 5 s on repeat |
| `AGENTS.md`, `docs/guide/ONBOARDING.md` | one-page start (task → doc router, tools, rules, token habits); first-run onboarding script |
