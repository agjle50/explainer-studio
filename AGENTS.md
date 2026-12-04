# AGENTS.md · Explainer Studio operating manual

For any AI agent (Claude, Codex, Cursor, Gemini, Copilot, DeepSeek/Codebuff, Muse…) working with this framework.
Humans: start with [README.md](README.md). One page on purpose: open other docs only for the task at hand, and only
the section you need ([docs/INDEX.md](docs/INDEX.md) says which).

**What this is.** A local framework for narrated, animated explainer videos and video courses: Remotion + three.js
in code (Manim for maths that moves, Spark splats for scans and volumes; librosa measures every sound), local narration (Kokoro / Chatterbox), an original music composer, a 538-sound library (252 of them a generated motion-graphics pack), a
sound-effects synthesiser (`es sfx`), ambience and automatic foley. Projects live in their own folders and use the framework through `@kit` and `@pack/<topic>`.

**How to run anything:** `es <command>` (setup puts `es` on PATH; `es install` does it any time, `node es.mjs` works
without it). A typo gets a "did you mean"; `es help <stage>` lists one stage. `es help` lists every command by stage; `es help <command>` shows its usage. Inside a project folder `es` fills
in `--project` itself. Output is brief by default (✔ ✖ ⚠ ▶ lines; the full log is saved and its path printed); add
`--verbose` only when you need the detail, `--json` when you parse it.

## Start every session (≈ 30 lines of reading)
1. `es doctor`: if it says not onboarded, run [docs/guide/ONBOARDING.md](docs/guide/ONBOARDING.md) first. **Updates:**
   when `es doctor` or any `es` command prints `↑ … update(s) waiting`, tell the user in one line and offer `es update`
   (it pulls safely, redoes only the setup that changed, refreshes the Claude jobs pane and lists what's new). Never
   update unasked.
2. Read `local/RULES.md` if it exists: this user's own rules. They override everything below.
3. Continuing a project: `es next` (state, running jobs, latest outputs, the next command). Open the project's
   `STATUS.md` only for history.
4. Framework health in one command: `es audit` (always full: security, tests real, renders, performance, usage,
   updates). Read its summary, not the tools one by one.

## The user's rules (defaults; `local/RULES.md` and a project's STATUS.md may refine them)
1. **Unknowns first; ask, never guess.** Before a task, list what the user must decide and wait for the answers. A new
   project starts with the full questionnaire (`docs/reference/templates/project-brief.md`); an ambiguous,
   incomplete or contradictory answer gets a follow-up question, never a guess. **Ask through multiple-choice
   popups** when the app has them (Claude Code: `AskUserQuestion`), as many as it takes, never a written list.
2. **Ask before building.** Offer options with a recommendation; the user approves design or architecture before
   anything is final (checkpoints: [docs/guide/WORKFLOW.md](docs/guide/WORKFLOW.md)).
3. **Style and depth are the user's choice.** Style menu: [docs/guide/STYLES.md](docs/guide/STYLES.md) (standard:
   flat space, detailed); style brief: `docs/reference/templates/style-brief.md`; depth: maximum or focused.
4. **Real understanding.** Real objects, real values, sourced facts (`es facts`). Never rushed; human narration
   ([docs/guide/NARRATION.md](docs/guide/NARRATION.md), then `es script-lint`).
5. **You can't hear and you see stills, not motion.** Say so; send audio auditions and phone previews; the user judges
   sound, pacing and smoothness. **Before every preview ask: pictures, a video, or both? After a change: pictures of
   the changed scene, a clip of it, or the full video?** (`es preview --only sheet|video`, `--scene <id>`, `--at 0:56-1:02`).
6. **Polish rules** ([docs/guide/styles/flat-space.md](docs/guide/styles/flat-space.md),
   [EFFECTS](docs/guide/EFFECTS.md), [SOUND](docs/guide/SOUND.md)): everything in a shot belongs to the story; motion
   stays in its region; things enter from behind something; generated variation, never clones; light is never a flat
   shape; stylized people, no lone pointing finger; every place has an ambience bed.
7. **No brands on screen**: no brand's or creator's name, logo or characters.
8. **Ask for the output settings before any final render or export**, in one short question with defaults filled in,
   and wait for the answer (a preview needs only rule 5). Defaults: **1080p** (1920×1080, or 1080×1920 vertical),
   the composition's fps (24), H.264 MP4, CRF 16 "slow", audio −14 LUFS, captions as an .srt beside the video.
   Ask about: resolution (`--res 720|1080|1440|4k`), aspect (16:9, 9:16 Short, 1:1), fps (24, 25, 30, 60: a
   composition change), quality/size (`--crf`, lower = better and bigger; `--x264-preset`), audio (loudness, music
   level, no audio), captions (.srt; burned-in pop captions are a Shorts composition, `kit/src/shorts.tsx`), format (MP4; transparent ProRes/WebM for ads with `--alpha`),
   range (whole video or `--at 0:20-0:35`), where to save and the file name. Repeat the chosen settings back, then
   render. Remember answers in the project's STATUS.md so the next render only confirms them.
9. **The tool plan before building.** After the briefs, tell the user which tool makes which part of the video and
   why ([docs/guide/TOOLS.md](docs/guide/TOOLS.md)), and wait for a yes. Use the best tool for each job (three.js for
   3D, Remotion for 2D, Manim for maths that moves, Spark for scans and volumes) and only the tools the video needs.
   **All audio is measured, never guessed: librosa** (`es analyze`, `es beats`) and the sfx meters.
10. **Commit or push only when the user says so.** Say what you're doing in one short line per step of long work.

## Task → command → doc
| task | command | open (the section you need) |
|---|---|---|
| new project | `es new "Name" --packs networking` (asks where projects live first: `es config`) | — |
| a short ad for a business (app / SaaS / product / logo, 8–20 s) | `es ad-new "<folder>" --type 3d\|2d\|mixed` (ask: 3D, 2D or both), `es ad-check` (no render), `es ad-lint` (motion rules), `es ad-stills … --sheet s.jpg`, `es ad-render` | [addons/motion-ad/GUIDE.md](addons/motion-ad/GUIDE.md) (storyboard first) |
| plan a video / series | the brief first: `docs/reference/templates/project-brief.md`, then the tool plan | [WORKFLOW](docs/guide/WORKFLOW.md), [TOOLS](docs/guide/TOOLS.md), [CRAFT](docs/guide/CRAFT.md) §14, `docs/reference/templates/concept-inventory.md` |
| write a script | `es script-lint scripts/V01.md`, `es facts scripts/V01.md` | [NARRATION](docs/guide/NARRATION.md) (whole), `docs/reference/templates/script-template.md` |
| voice it | ask first which voice for this video (below), then `es voice scripts/V01.md --out audio/V01 --profile voice.json`, then `es words audio/V01` | [SOUND](docs/guide/SOUND.md#which-voice-for-this-video) |
| scene files from the script | `es stubs --script scripts/V01.md --id V01`, `es sync-narration --id V01 --from ../audio/V01` | — |
| build a scene | `es find <Component>` (props in ≤ 20 lines), `es cues <scene>` (sentences + frames) | [CATALOG](docs/reference/CATALOG.md) (grep), `docs/guide/styles/flat-kit-sheet.png` |
| check a scene without rendering | `es lint-scene [scene]` (every cue phrase, scene id, bed) | — |
| look at it (cheap) | `es stills --comp V01 --cues <manifest> --scene <id> --sheet s.png --width 960` | — |
| preview for the user | ask first (rule 5), then `es preview --comp V01 --cues <manifest>` (background) | [WORKFLOW](docs/guide/WORKFLOW.md) "Previews" |
| the user's timestamped notes | `es review --video <preview.mp4> --at "0:23, 1:05-1:08"` | — |
| final render + QA | `es render --comp V01 --out ../output/V01.mp4 --final --scenes …` | — |
| upload kit | `es publish --id V01 --script scripts/V01.md --manifest …` | — |
| long jobs | `es queue add --name … -- <program> <args>`; progress: `es jobs list` (agents), `es jobs` (live view for a person's terminal) | — |
| light, effects, transitions | Stage3D `PostFX` (`ao` for contact shadows); an effect it lacks: `Effects` (never EffectComposer directly) | [EFFECTS](docs/guide/EFFECTS.md), [EFFECTS-CATALOG](docs/reference/EFFECTS-CATALOG.md) (one effect) |
| maths that moves | `es setup --manim` once, then `es manim scene.py Scene --out clip.mov --alpha --cues <manifest> --scene <id>` | [addons/manim/GUIDE.md](addons/manim/GUIDE.md) |
| scans, galaxies, clouds (splats) | kit `Splats` (`src` a scan, or `galaxySplats` / `cloudSplats`) | [TOOLS](docs/guide/TOOLS.md) |
| procedural backdrop (shader) | kit `ShaderPlane` + a `.frag`; lygia only with `es new --non-commercial` | [TOOLS](docs/guide/TOOLS.md) |
| music sync, voice or sound in numbers | `es beats music.wav` (→ `beatPulse`, `snapToBeat`), `es analyze voice\|sfx <file>` | [SOUND](docs/guide/SOUND.md) |
| sound names | — | [SFX-CATALOG](docs/reference/SFX-CATALOG.md) (grep) |
| choose or change the voice | no default voice: interview the user with previews, one knob at a time, showing every take's settings (`es voice-lab engines` → `try` → `save`); `es voice-lab phrases` maps "deeper", "warmer"… to knobs | [VOICE-DESIGN](docs/guide/VOICE-DESIGN.md) |
| make or fix a sound effect | `es sfx make <preset>` · `es sfx recipe <preset> > x.json` → edit → `es sfx make x.json`; always `es sfx measure` + `es sfx look` (you can't hear: read the numbers and the picture) | [SFX-TOOLKIT](docs/guide/SFX-TOOLKIT.md) |
| debug anything | grep [LESSONS](docs/maintain/LESSONS.md) for the symptom first | — |
| change framework code | read [PHILOSOPHY](docs/maintain/PHILOSOPHY.md) first; `es check`, `es test-guard --mutate`, `es audit` (always full), `es changes add "Title" "what and why"` | [PHILOSOPHY](docs/maintain/PHILOSOPHY.md), [ENGINEERING](docs/maintain/ENGINEERING.md) |
| git conflicts | `es resolve` (settles generated files; show the user both sides when changes disagree) | [MAINTAINING](docs/maintain/MAINTAINING.md) |

## Keep the framework improving (as you work)
- **Changing the framework itself? [docs/maintain/PHILOSOPHY.md](docs/maintain/PHILOSOPHY.md) is the standard every change
  meets:** never worse on quality, speed, performance, security, efficiency, usage or tests; scripts over context; tests are real (never weaken one,
  `es test-guard` enforces it); measure before claiming; ask before spending, downloading or pushing.
- Anything reusable goes into `kit/` or `packs/<topic>/`, with a line in [CATALOG](docs/reference/CATALOG.md); every
  asset into `assets/<type>/`, logged in `assets/SOURCES.md` (source, licence, credit).
- Lessons in [LESSONS](docs/maintain/LESSONS.md); each change as a fragment (`es changes add …`; never edit `VERSION`
  or the top of the CHANGELOG by hand); decisions in the project's `STATUS.md`.
- Personal taste goes in `local/RULES.md`, never the repo. End of a round: `es audit` (always full), then propose ONE commit.

## Spend tokens where they matter (quality stays the same)
- **The right model per step** ([docs/guide/MODELS.md](docs/guide/MODELS.md)): taste and judgement (brief, plan, script,
  scene design, visual review, the user's notes) in the main conversation on the top tier; hand long or noisy
  commands to `es-runner`, batches of checks to `es-checker`, listed fixes to `es-fixer`, fact checks to `es-researcher` (Claude
  Code helper agents on Haiku / Sonnet, installed by `es setup`). They return a few lines instead of a log.
  `es next` names the tier the next step needs. Don't delegate a command that prints a line or two.
- **Let scripts do the reading.** `es next` instead of STATUS + logs; `es cues` instead of the manifest; `es find`
  instead of the catalogs; `es lint-scene` instead of rendering to find a typo; `es audit` instead of a dozen tools.
- **Look cheaply.** Contact sheets at `--width 960`, `--scene` for one scene, `es review` for the user's timestamps.
- **Long work runs in the background** (renders, voicing, previews) or in `es queue`; never busy-poll. Progress:
  `es jobs list`. People watch live with `es jobs` in a terminal, or in Claude Code the `explainer-jobs` pane
  (`addons/claude-jobs-panel`, installed by `es setup`): it opens by itself when a job starts, and a bar sits above the message box. Every `es` command that runs over
  1.5 s gets a bar by itself (tools that report progress fill it; others show "working" and the time);
  elsewhere send the user a short line at each step change and every few minutes.
- **Fresh session per big task**: a project's `CONTEXT.md` + `STATUS.md` carry everything over. Ask the user to
  batch feedback into one message per round.

## Where things are
`es.mjs` the command · `kit/` core code (`@kit`) · `packs/<topic>/` topic libraries (`@pack/<topic>`) · `audio/` voice,
music, sound (Python) · `assets/` sounds, music, textures, fonts, HDRIs · `tools/<stage>/` the scripts behind `es`
([tools/README.md](tools/README.md)) · `docs/guide/` how to make videos · `docs/reference/` catalogs and templates ·
`docs/maintain/` engineering, lessons, changelog, audits · `addons/` self-contained styles with their own engine (motion-ad) · `showcase/studio/` every style as a demo · `skill/` the
Claude Code entry (points here) · `local/` this user's rules (never pushed).
