# AGENTS.md · Explainer Studio operating manual

For any AI agent (Claude, Codex, Cursor, Gemini, Copilot, DeepSeek/Codebuff, Muse…) working with this framework.
Humans: start with [README.md](README.md). One page on purpose: open other docs only for the task at hand, and only
the section you need ([docs/INDEX.md](docs/INDEX.md) says which).

**What this is.** A local framework for narrated, animated explainer videos and video courses: Remotion + three.js
in code, local narration (Kokoro / Chatterbox), an original music composer, a 286-sound library, ambience and
automatic foley. Projects live in their own folders and use the framework through `@kit` and `@pack/<topic>`.

**How to run anything:** `es <command>` (setup puts `es` on PATH; `es install` does it any time, `node es.mjs` works
without it). A typo gets a "did you mean"; `es help <stage>` lists one stage. `es help` lists every command by stage; `es help <command>` shows its usage. Inside a project folder `es` fills
in `--project` itself. Output is brief by default (✔ ✖ ⚠ ▶ lines; the full log is saved and its path printed); add
`--verbose` only when you need the detail, `--json` when you parse it.

## Start every session (≈ 30 lines of reading)
1. `es doctor`: if it says not onboarded, run [docs/guide/ONBOARDING.md](docs/guide/ONBOARDING.md) first. If updates
   are waiting, say so in one line; never update unasked.
2. Read `local/RULES.md` if it exists: this user's own rules. They override everything below.
3. Continuing a project: `es next` (state, running jobs, latest outputs, the next command). Open the project's
   `STATUS.md` only for history.
4. Framework health in one command: `es audit` (`--smoke` also renders). Read its summary, not the tools one by one.

## The user's rules (defaults; `local/RULES.md` and a project's STATUS.md may refine them)
1. **Unknowns first.** Before a task, list what the user must decide and wait for the answers.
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
8. **Commit or push only when the user says so.** Say what you're doing in one short line per step of long work.

## Task → command → doc
| task | command | open (the section you need) |
|---|---|---|
| new project | `es new "Name" --packs networking` (asks where projects live first: `es config`) | — |
| a short ad for a business (app / SaaS / product / logo, 8–20 s) | `es ad-new "<folder>" --type 3d\|2d`, `es ad-check` (no render), `es ad-stills … --sheet s.jpg`, `es ad-render` | [addons/motion-ad/GUIDE.md](addons/motion-ad/GUIDE.md) (storyboard first) |
| plan a video / series | — | [WORKFLOW](docs/guide/WORKFLOW.md), [CRAFT](docs/guide/CRAFT.md) §14, `docs/reference/templates/concept-inventory.md` |
| write a script | `es script-lint scripts/V01.md`, `es facts scripts/V01.md` | [NARRATION](docs/guide/NARRATION.md) (whole), `docs/reference/templates/script-template.md` |
| voice it | `es voice scripts/V01.md --out audio/V01 --profile voice.json`, then `es words audio/V01` | [SOUND](docs/guide/SOUND.md) |
| scene files from the script | `es stubs --script scripts/V01.md --id V01`, `es sync-narration --id V01 --from ../audio/V01` | — |
| build a scene | `es find <Component>` (props in ≤ 20 lines), `es cues <scene>` (sentences + frames) | [CATALOG](docs/reference/CATALOG.md) (grep), `docs/guide/styles/flat-kit-sheet.png` |
| check a scene without rendering | `es lint-scene [scene]` (every cue phrase, scene id, bed) | — |
| look at it (cheap) | `es stills --comp V01 --cues <manifest> --scene <id> --sheet s.png --width 960` | — |
| preview for the user | ask first (rule 5), then `es preview --comp V01 --cues <manifest>` (background) | [WORKFLOW](docs/guide/WORKFLOW.md) "Previews" |
| the user's timestamped notes | `es review --video <preview.mp4> --at "0:23, 1:05-1:08"` | — |
| final render + QA | `es render --comp V01 --out ../output/V01.mp4 --final --scenes …` | — |
| upload kit | `es publish --id V01 --script scripts/V01.md --manifest …` | — |
| long jobs | `es queue add --name … -- <program> <args>`; progress: `es jobs` | — |
| light, effects, transitions | — | [EFFECTS](docs/guide/EFFECTS.md), [EFFECTS-CATALOG](docs/reference/EFFECTS-CATALOG.md) (one effect) |
| sound names | — | [SFX-CATALOG](docs/reference/SFX-CATALOG.md) (grep) |
| debug anything | grep [LESSONS](docs/maintain/LESSONS.md) for the symptom first | — |
| change framework code | `es check`, `es smoke`, `es changes add "Title" "what and why"` | [ENGINEERING](docs/maintain/ENGINEERING.md) |
| git conflicts | `es resolve` (settles generated files; show the user both sides when changes disagree) | [MAINTAINING](docs/maintain/MAINTAINING.md) |

## Keep the framework improving (as you work)
- Anything reusable goes into `kit/` or `packs/<topic>/`, with a line in [CATALOG](docs/reference/CATALOG.md); every
  asset into `assets/<type>/`, logged in `assets/SOURCES.md` (source, licence, credit).
- Lessons in [LESSONS](docs/maintain/LESSONS.md); each change as a fragment (`es changes add …`; never edit `VERSION`
  or the top of the CHANGELOG by hand); decisions in the project's `STATUS.md`.
- Personal taste goes in `local/RULES.md`, never the repo. End of a round: `es audit --smoke`, then propose ONE commit.

## Spend tokens where they matter (quality stays the same)
- **Let scripts do the reading.** `es next` instead of STATUS + logs; `es cues` instead of the manifest; `es find`
  instead of the catalogs; `es lint-scene` instead of rendering to find a typo; `es audit` instead of a dozen tools.
- **Look cheaply.** Contact sheets at `--width 960`, `--scene` for one scene, `es review` for the user's timestamps.
- **Long work runs in the background** (renders, voicing, previews) or in `es queue`; never busy-poll. Progress:
  `es jobs`. In the Claude desktop app the `explainer-jobs` pane (`addons/claude-jobs-panel`) shows live bars by itself;
  elsewhere send the user a short line at each step change and every few minutes.
- **Fresh session per big task**: a project's `CONTEXT.md` + `STATUS.md` carry everything over. Ask the user to
  batch feedback into one message per round.

## Where things are
`es.mjs` the command · `kit/` core code (`@kit`) · `packs/<topic>/` topic libraries (`@pack/<topic>`) · `audio/` voice,
music, sound (Python) · `assets/` sounds, music, textures, fonts, HDRIs · `tools/<stage>/` the scripts behind `es`
([tools/README.md](tools/README.md)) · `docs/guide/` how to make videos · `docs/reference/` catalogs and templates ·
`docs/maintain/` engineering, lessons, changelog, audits · `addons/` self-contained styles with their own engine (motion-ad) · `showcase/studio/` every style as a demo · `skill/` the
Claude Code entry (points here) · `local/` this user's rules (never pushed).
