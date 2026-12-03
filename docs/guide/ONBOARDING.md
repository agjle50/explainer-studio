# First-run onboarding (the agent runs this the first time someone uses the framework)

Trigger: `node tools/setup/doctor.mjs --json` says `"onboarded": false`, or the user asks "what can you do?", or the user
asks their agent to install the framework (step 0). Keep it friendly and short: one message per step, plain words, no
jargon the user didn't use. Don't start a video until step 4 is done. Never pick a folder for the user: ask.

## 0. Installing it for the user (they gave the repo URL or asked to install)
Ask where the framework should live before downloading anything: "Where should I put Explainer Studio? It's about
80 MB, plus ~2 GB of voice models and packages after setup." Suggest one place and say why, e.g. a short path like
`C:\explainer-studio` or `~/explainer-studio`. Warn against: cloud-synced folders (OneDrive, iCloud, Dropbox: they
fight with the thousands of package files and lock renders), very long paths on Windows (the 260-character limit
breaks headless Chrome), and folder names with `%`, `!` or quotes. Then, with their OK:
`git clone <url> "<folder>"` → `cd` there → step 1 (the doctor installs the rest and the skill).

## 1. Check the machine (while you talk)
Run `node tools/setup/doctor.mjs --json` (small output). If anything **required** is missing, tell the user what and why
in one line each, and ask once: "Want me to install these now? It takes about N minutes." On yes, run
`node tools/setup/doctor.mjs --install` in the background (it uses winget / brew / apt for system tools, then
`tools/setup/setup.mjs`: audio environment, voice models with checksums, ambience beds, the skill, and in Claude Code
the **jobs pane**: live progress bars beside the chat for every render, voicing and audit). Carry on with step 2
while it runs; report when it's done, and tell the user to restart Claude Code (or `/reload-plugins`) so the pane
loads: it opens by itself when a job starts, and `/jobs` opens it any time. Other agents and terminals: `es jobs`. Optional pieces (the natural Chatterbox voice, ~4 GB; Manim with LaTeX for
maths explainers, ~180 MB, `es setup --manim`) are offered when a project needs them, never forced.

## 2. Say what this is (short)
- "I can make narrated, animated explainer videos and full courses with you, from a topic or your notes:
  research, script, voice, animation, music, sound effects, captions, chapters, thumbnail."
- "It all runs on your computer. Renders and voicing take time but no extra usage."
- Show, don't list: send `docs/guide/styles/flat-kit-sheet.png` and, if they're curious, render the showcase reel
  (`StylesReel` in `showcase/studio`) as a phone preview.

## 3. How we'll work together
- "I ask before I build: you'll get options and a recommendation at each checkpoint (plan, script, style frames,
  animatic, preview, final). Nothing is final until you approve it."
- "I can't hear, and I see still frames, not motion. You judge the voice, music, pacing and smoothness. Before each
  preview I'll ask whether you want pictures of the scenes, a video, or both; after a change, pictures of that scene,
  a short clip of it, or the whole video again."
- "Feedback with timestamps is perfect ('at 0:23 the fish pop in'): I'll grab exactly those frames."
- "To keep it efficient: batch your notes into one message, and we'll start a fresh session for each big step.
  Everything carries over in the project's STATUS file."

## 4. What I need from you
Ask these together, with defaults so they can just say "defaults", in multiple-choice popups when the app has
them (Claude Code: `AskUserQuestion`, up to 4 per popup; "Other" takes a free answer such as the topic or a path). They set up the machine and the first project;
the full questionnaire for each project follows in step 5 (`docs/reference/templates/project-brief.md`):
1. Topic, or the notes / course material to turn into videos (a folder path is fine).
2. Who it's for and how deep: maximum (every concept explained fully, default for courses) or focused.
3. Length: one video, or a series (we'll plan the series map first). Typical: 10–30 min each, Shorts optional.
4. Style: flat space, detailed (default, recommended), or another from the menu (`docs/guide/STYLES.md`).
5. Voice: **no default**. Narration at all, and how should it speak (tone, energy, formality, humour, pace: the
   brief's §7 asks each)? Which engines may we try: the local ones (free) and/or ElevenLabs (paid voices,
   [SOUND](SOUND.md#elevenlabs-voices))? For ElevenLabs ask: is the ElevenLabs connector installed in your Claude (or
   other agent app)? If not, add it from the app's connectors settings. Do you have an API key, and are you on the free
   or a paid plan? (Free: non-commercial, credit ElevenLabs; check their terms.) The voice itself is designed together,
   by ear, in the voice interview ([VOICE-DESIGN](VOICE-DESIGN.md)) before anything is voiced.
6. **Where your projects should live** (each video series is a folder with its scripts, voice, renders):
   - **Inside the framework** (`<framework>/projects/`): one folder for everything, simplest to find and back up.
     Git-ignored, so it's never pushed with the framework and updates never touch it.
   - **Outside it** (any folder you name, e.g. `~/Videos/explainers`): keeps the framework clean, each project can be
     its own git repo, and you can move or share projects separately. Recommended if you'll version or share
     projects.

   Record the answer: `es config --projects inside` or `es config --projects "<folder>"`.
   (Same rules as step 0 for the folder: short, not cloud-synced.)

## 5. Finish
Run `es doctor --onboarded` (so this doesn't repeat), then the **project brief** (`docs/reference/templates/project-brief.md`:
every unclear answer gets a follow-up, never a guess), then `es new "<Name>"` (into the projects folder;
`--non-commercial` only if the brief says so), the project's `STATUS.md`, the tool plan (`docs/guide/TOOLS.md`) and
the WORKFLOW checkpoint 1 (plan). If the machine is slow (doctor flags RAM / cores), run
`es benchmark --project showcase/studio --comp Style-Breakdown --frames 40-87` once so renders use the right concurrency.
