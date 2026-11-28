# First-run onboarding (Claude runs this the first time someone uses the skill)

Trigger: `node tools/doctor.mjs --json` says `"onboarded": false`, or the user asks "what can you do?". Keep it
friendly and short: one message per step, plain words, no jargon the user didn't use. Don't start a video until
step 4 is done.

## 1. Check the machine (while you talk)
Run `node tools/doctor.mjs --json` (small output). If anything **required** is missing, tell the user what and why
in one line each, and ask once: "Want me to install these now? It takes about N minutes." On yes, run
`node tools/doctor.mjs --install` in the background (it uses winget / brew / apt for system tools, then
`tools/setup.mjs`: audio environment, voice models with checksums, ambience beds, the skill). Carry on with step 2
while it runs; report when it's done. Optional pieces (the natural Chatterbox voice, ~4 GB) are offered, never forced.

## 2. Say what this is (short)
- "I can make narrated, animated explainer videos and full courses with you, from a topic or your notes:
  research, script, voice, animation, music, sound effects, captions, chapters, thumbnail."
- "It all runs on your computer. Renders and voicing take time but no extra usage."
- Show, don't list: send `docs/styles/flat-kit-sheet.png` and, if they're curious, render the showcase reel
  (`StylesReel` in `showcase/studio`) as a phone preview.

## 3. How we'll work together
- "I ask before I build: you'll get options and a recommendation at each checkpoint (plan, script, style frames,
  animatic, preview, final). Nothing is final until you approve it."
- "I can't hear, and I see still frames, not motion. You judge the voice, music, pacing and smoothness. I'll send
  you short audio auditions and phone previews."
- "Feedback with timestamps is perfect ('at 0:23 the fish pop in'): I'll grab exactly those frames."
- "To keep it efficient: batch your notes into one message, and we'll start a fresh session for each big step.
  Everything carries over in the project's STATUS file."

## 4. What I need from you
Ask these together, with defaults so they can just say "defaults":
1. Topic, or the notes / course material to turn into videos (a folder path is fine).
2. Who it's for and how deep: maximum (every concept explained fully, default for courses) or focused.
3. Length: one video, or a series (we'll plan the series map first). Typical: 10–30 min each, Shorts optional.
4. Style: flat space, detailed (default, recommended), or another from the menu (`docs/STYLES.md`).
5. Voice: the natural voice (Chatterbox) or the fast one (Kokoro). We'll audition both.
6. Where projects should live (default: next to the framework).

## 5. Finish
Run `node tools/doctor.mjs --onboarded` (so this doesn't repeat), then start: `tools/new-project.mjs`, the
project's `STATUS.md`, and the WORKFLOW checkpoint 1 (plan). If the machine is slow (doctor flags RAM / cores),
run `tools/benchmark.mjs` once so renders use the right concurrency.
