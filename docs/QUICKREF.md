# Quick reference (read this first, then only what the task needs)

One page so a session starts cheap. The other docs are big: open the section the task needs (search them with grep
for a heading or a component name) instead of reading them whole.

## What the studio can make
Narrated explainer videos and series (10–30 min), Shorts/reels, style frames, animatics, thumbnails. Styles: flat
space (standard, Kurzgesagt-like), Branch Dark 3D hardware, and 10 ported reel styles (`docs/STYLES.md`). Kit:
3D stages + shots, flat scene kit (earth, scenery, people, characters, procedural rocks), light and effects (SVG light,
90 GPU effects, transitions, motion blur), diagrams (bits, packets, layers, sequence, IP), charts, icons, formulas,
code, a 286-sound library + ambience beds + automatic foley, human-sounding narration (Kokoro / Chatterbox), music,
captions, chapters, upload kit. Everything renders locally.

## Task → what to open
| task | open |
|---|---|
| first use on this machine | `docs/ONBOARDING.md` (run it) |
| this user's own rules / taste | `local/RULES.md` if it exists (overrides defaults) |
| end an improvement round, versions, updates | `MAINTAINING.md` |
| continue a project | the project's `CONTEXT.md`, then `STATUS.md` "Current state" |
| plan a video / series | `WORKFLOW.md` (rules + checkpoints), `CRAFT.md` §14 beat sheet, `templates/concept-inventory.md` |
| write a script | `NARRATION.md` (whole; it's the craft), `templates/script-template.md`, then `tools/script-lint.mjs` |
| choose / execute a style | `STYLES.md`, `styles/<style>.md`, `templates/style-brief.md` |
| build a scene | `CATALOG.md` (grep the component), `API.md` (grep a signature), `styles/flat-kit-sheet.png` |
| light, effects, transitions | `EFFECTS.md` (+ `EFFECTS-CATALOG.md` for one effect's params) |
| sound | `SOUND.md` (+ `SFX-CATALOG.md` for names) |
| debug anything | grep `LESSONS.md` for the symptom first |
| change framework code | `ENGINEERING.md`, then `node tools/check.mjs --project <studio>` |

## Tools you'll use every time
| step | command |
|---|---|
| health / install | `node tools/doctor.mjs [--json] [--install]` (also: version, updates waiting) |
| update the framework | `node tools/update.mjs [--check] [--projects] [--rebase]` (only when the user asks) |
| git conflicts | `node tools/resolve.mjs` (mechanical ones settled; real ones shown both sides: ask the user when they disagree) |
| record a change | `node tools/changes.mjs add "Title" "what and why"` (never edit VERSION / CHANGELOG top) |
| new project | `node tools/new-project.mjs "<Name>" --packs <topics>` (into the projects folder; `tools/config.mjs` sets it, ask the user first) |
| scene stubs from a script | `node tools/scene-stubs.mjs …` |
| voice | `audio/tts.py <script.md> --out audio/<id> --profile voice.json`, then `audio/words.py audio/<id>` |
| look (cheap) | `node tools/stills.mjs --project <studio> --comp <id> --cues <manifest> --sheet s.png --width 960` |
| user's timestamped notes | `node tools/review.mjs --video <preview.mp4> --at "0:23, 1:05-1:08"` |
| preview to phone | ask first: pictures, video or both? then `node tools/preview.mjs --project <studio> --comp <id> --cues <manifest> [--only sheet\|video]` (background) |
| after a change | ask: changed-scene pictures, a clip of it, or the full video? `--scene <id>` or `--at 0:56-1:02` (+ `--only …`) |
| catch runtime bugs | `node tools/smoke.mjs --project <studio>` |
| final + QA | `node tools/render.mjs --project <studio> --comp <id> --out <file> --final --scenes` |
| upload kit | `node tools/publish.mjs --project <dir> --id V01 --script <md> --manifest <json>` |
| long jobs overnight | `node tools/queue.mjs add --name … -- <program> <args>` |
| watch a long job | `node tools/jobs.mjs [list [--json] \| clear]` (render, preview and queue write it; for the job panel) |

## Hard rules (details in WORKFLOW.md and the style docs)
- Ask before building: list unknowns first, offer options with a recommendation, get approval before anything is final.
- Ask the depth (maximum vs focused) and run the style brief (detail level 1–6, lighting, ambience, effects…).
- Claude can't hear and sees stills, not motion: send audio auditions and previews; the user judges sound and motion.
- Everything in a shot belongs to the story; motion stays inside its region; things appear from behind something.
- Repeated things are generated, never clones; light is never a flat shape; people and hands are stylized, no lone
  pointing finger.
- Facts are real and sourced (fact ledger); no brand or creator names, logos or characters on screen.
- Promote anything reusable into the kit, log assets in `assets/SOURCES.md`, lessons in `LESSONS.md`, a line in
  `CHANGELOG.md`; update the project's `STATUS.md` when something is decided.
- Commit / push only when the user says so.

## Spend tokens where they matter
- Start each big task (a new video, a new scene batch, a framework round) in a fresh session: `CONTEXT.md` +
  `STATUS.md` carry everything over. Long sessions re-read everything every turn.
- Grep docs and code for the part you need; don't read whole catalogs.
- Look at contact sheets (`--sheet`, `--width 960`) instead of many full-size stills; `review.mjs` for the user's
  timestamps instead of re-rendering.
- Let tools do the mechanical work (they cost no tokens): scene stubs, lint, fact ledger, visual QA, smoke, publish.
- Run long renders and voicing in the background or the queue. If the client has a job panel (`~/.explainer-studio/jobs/`, `tools/jobs.mjs`), use it; if not, send a short progress line at step changes and every few minutes — never busy-poll.
- Ask the user to batch feedback into one message per round.
