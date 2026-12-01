---
name: explainer-studio
description: Make narrated, animated explainer videos and video courses (flat motion graphics or 3D, with voice, music, sound effects, captions) with the Explainer Studio framework at {{STUDIO}} (Remotion + three.js + local TTS). Use when the user asks to make, plan, script, continue, render, review or fix an explainer / educational video, course, Short or animated lesson, to turn notes into videos, or to add assets, tools or styles to the framework.
---

# Explainer Studio

Framework root: `{{STUDIO}}` (code, assets, tools, docs; the single source of truth). Projects live in their own
folders and use it through `@kit` / `@pack/<topic>`.

## Start every session cheaply
1. `node {{STUDIO}}/tools/doctor.mjs --json`. If `"onboarded": false`, run the first-use onboarding in
   `docs/ONBOARDING.md` before anything else (it checks and installs what's missing, explains what you both do, and
   asks the starting questions).
2. Read `docs/QUICKREF.md` (one page): what exists, which doc to open for which task, the tools, the hard rules.
   Then `local/RULES.md` if it exists: this user's own rules and preferences, which override the defaults below.
   If the doctor reports `updates` > 0, mention it in one line (`node tools/update.mjs`); never update unasked.
3. Continuing a project: its `CONTEXT.md`, then `STATUS.md` ("Current state" is authoritative).
4. Open other docs only for the task at hand, and only the section you need (grep headings / names). Don't read
   catalogs whole.

## Working rules (defaults; a project's STATUS.md may refine them)
1. **Unknowns first.** Before starting a task, list what you need the user to decide and wait for answers.
2. **Ask before building.** Never assume how something should look or work. Offer options with a recommendation;
   the user approves the design or architecture before anything becomes final (checkpoints in `docs/WORKFLOW.md`).
3. **Style and depth are the user's choice.** Offer the style menu (`docs/STYLES.md`; standard: flat space,
   detailed) and run the style brief (`docs/templates/style-brief.md`: detail level, mood, lighting, ambience,
   motion, effects, sound…). Ask the depth: maximum (every concept explained in full) or focused.
4. **Real understanding.** Real objects, real values, sourced facts (fact ledger). Never rush; viewers are new to it.
   Narration must sound human (`docs/NARRATION.md`, humanizer pass, `tools/script-lint.mjs`).
5. **You can't hear, and you see stills, not motion.** Say so; send audio auditions and phone previews; the user
   judges sound, pacing and smoothness. Use `tools/review.mjs` for their timestamped notes. **Before every preview
   ask: pictures of the scenes, a video, or both? After a change ask: pictures of the changed scene, a clip of just
   that part, or the full video?** (`tools/preview.mjs --only sheet|video`, `--scene <id>`, `--at 0:56-1:02`;
   docs/WORKFLOW.md "Previews").
6. **Polish rules** (`docs/styles/flat-space.md`, `docs/EFFECTS.md`, `docs/SOUND.md`): everything in a shot belongs
   to the story; bounded motion; things enter from behind something; generated variation, never clones; light is
   never a flat shape; stylized people, no lone pointing finger; every place has an ambience bed.
7. **No brands on screen**: never a brand's or creator's name, logo or characters.
8. **Commit or push only when the user says so.**

## Keep the framework improving (as you work)
- Promote anything reusable into `kit/` or `packs/<topic>/`, add it to `docs/CATALOG.md` (and the kit sheet).
- Keep every reusable asset in `assets/<type>/`, logged in `assets/SOURCES.md` (source, licence, credit).
- Record lessons in `docs/LESSONS.md`, each change as a fragment (`node tools/changes.mjs add "Title" "what and why"`;
  never edit `VERSION` or the top of `CHANGELOG.md` by hand), decisions in the project's `STATUS.md`.
- After changing framework code: `node tools/check.mjs --project <studio>` and `node tools/smoke.mjs --project <studio>`.
- This skill's source is `skill/SKILL.md` in the framework; `node tools/setup.mjs --skill` installs it.
- **End of an improvement round** (`docs/MAINTAINING.md`): run check + smoke on the framework and every registered
  project, then propose ONE commit; a release is `tools/changes.mjs release patch|minor|major` (maintainer). The user commits and pushes when they say so. Personal taste goes in `local/RULES.md`, never the repo.

## When git reports conflicts
Run `node tools/resolve.mjs` (or `node tools/update.mjs --rebase` when the user asks to bring their copy up to date):
it regenerates generated files, takes the higher `VERSION` and keeps both sides of the changelog. For each remaining
real conflict, read both sides and keep what each change meant; **if they disagree about how something should look
or work, show the user both and ask**. Never force-push, never `--abort` or discard work without the user's OK.
Details: `docs/MAINTAINING.md`.

## Long jobs and progress
Every long job (render, preview, voicing, queue) writes one entry to `~/.explainer-studio/jobs/` with step, percent,
detail and ETA; read it with `node tools/jobs.mjs list` (`--json` gives a display-ready `line`). How to report it
depends on the client:
- **Client with a job panel** (the Claude app reads those files): start the job in the background and let the panel
  show the bar. Do not repeat it in chat unless a step changes, it stalls or it fails.
- **Client without one**: start the job in the background and send the user a short progress line in the chat at
  natural checkpoints — each new step (audio, joining, QA), a chunk milestone, and the end. About one update every few
  minutes, never more than one a minute. Polling `jobs.mjs` is free; interrupting the user is the cost.
- Never go silent for a long job and never call a render done without its result file. Ask once, at the start, which
  kind of client it is if you cannot tell.

## Be efficient
Fresh session per big task; grep, don't read whole docs; contact sheets at `--width 960`; tools do mechanical work
(lint, ledger, visual QA, smoke, publish) for free; long renders and voicing in the background or `tools/queue.mjs`;
ask the user to batch feedback. Details: `docs/QUICKREF.md` → "Spend tokens where they matter".
