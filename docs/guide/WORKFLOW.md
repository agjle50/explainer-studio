# Workflow

## The user's rules (non-negotiable)
0. **Before answering, list what you need to know** and wait for the answers.
1. **Never assume how something should look or work.** Ask. Offer options with a recommendation.
2. **Nothing goes final without the user's approval** — design, architecture, scripts, voice, music, style.
3. **Style is chosen by the user** (docs/guide/STYLES.md). Not specified → ask. Once chosen, **ask how it should be executed** with the style brief (`docs/reference/templates/style-brief.md`: **detail level 1–6** first, then mood, lighting, ambience and life, characters, motion, text/UI, sound, polish, **effects and post**) before any style frame. Effects toolkit and its rules: `docs/guide/EFFECTS.md`. Sound kit (library, ambience beds, automatic foley): `docs/guide/SOUND.md`. Session start: `AGENTS.md`; first use on a machine: `docs/guide/ONBOARDING.md`. Nothing may look empty or dull.
4. **Real understanding**, practical + theoretical; no surface-level explanations.
5. The agent can't hear audio and sees stills, not motion: the user judges voice, music, pacing and motion smoothness.
6. **Ask the depth** before planning any course, video or script (NARRATION §2b): **maximum** (every concept the video mentions explained in full: mechanism, numbers, history, misconceptions; length follows the content, or split into parts) or **focused** (the key concepts in full, the rest named in one honest sentence). Record the answer in the project's STATUS.md.
7. **The framework improves as you work**: promote reusable code, keep every reusable asset in `assets/` + `assets/SOURCES.md`, write lessons down — continuously, not at the end.

## Starting any session
1. Read the project's `STATUS.md`, then `explainer-studio/docs/reference/CATALOG.md`, `LESSONS.md` and the top of `CHANGELOG.md`.
2. Continue from "Where we are". Update STATUS.md whenever something is decided or finished.

## New project
1. **Project brief**: ask the full questionnaire in `docs/reference/templates/project-brief.md` (purpose and audience, commercial or not, platforms and format, **depth: maximum or focused**, **visual style**, what the pictures must show (2D/3D, maths, scans, volumes), voice, music and beat sync, SFX, captions and accessibility, deliverables, deadline and budget), in rounds. Any ambiguous or incomplete answer gets a follow-up question; never guess. Record it in STATUS.md "Brief".
2. `es new "<Name>" --packs …` (`--non-commercial` only when the brief says so: it allows lygia shaders): a bare name goes into the user's projects folder (`tools/setup/config.mjs`; never pick it for them, ask: inside the framework or a folder outside). A path also works (keep it short).
3. **Checkpoint 1 — series plan**: chapters/videos, sources, durations, coverage. Size the source first (`tools/write/course-size.mjs <notes>`), then **combine topics that belong together** into videos of about 10–30 min (a guideline; longer is fine when the material needs it). Split a theme only past about 40 min, and only at a natural seam; each piece gets its own title and story, never "Part 2". Order by prerequisites. Approve.
4. **Checkpoint 2 — look, sound and tools**: style choice + **style brief** (`docs/reference/templates/style-brief.md`), then the **tool plan** (`docs/guide/TOOLS.md`: which tool makes which part of the video and why; the best tool per job, only the tools needed) → approval, then the style test, voice auditions (`audio/tts.py --compare` for Kokoro voices, `audio/engines/bench.py` + `compare.py` across engines) → the choice goes in the project's `voice.json`, music cues (`audio/music.py`, judged under the voice), SFX reel, `tools/setup/benchmark.mjs` (render speed → machine.json). Approve.
5. **Checkpoint 3 — pilot video** end to end. Lock lessons into the kit/STYLE.
6. **Checkpoint 4 — per video**: script → approval → build → review → final render.

## One video
Craft rules for every step: `docs/guide/CRAFT.md`; script voice and pacing (sound human, never rushed): `docs/guide/NARRATION.md`. Code rules: `docs/maintain/ENGINEERING.md`.
0. **Concept inventory** (`plan/Vxx-concepts.md`, from `docs/reference/templates/concept-inventory.md`): every concept the video mentions, in order, each with the full-depth checklist (maximum) or the ★ ones (focused) → user approval. The script is written *from* it.
**Automation (no agent time):** `render.mjs --scenes` re-renders only changed scenes; `queue.mjs` runs long jobs overnight and resumes them after a crash; `jobs.mjs` publishes each job's step, percent and ETA to `~/.explainer-studio/jobs/` for a progress panel; `fact-ledger.mjs` checks every number in the narration against the sources; `context-pack.mjs` writes the one-page session summary; `kit-sheet.mjs` renders the kit at a glance. Also: `scene-stubs.mjs` turns the script into scene files with every cue wired; `audio/revoice.py` voices and re-takes misheard lines on its own; `preview.mjs` goes from voice to phone-ready preview + contact sheet + visual QA in one background command; `catalog-gen.mjs` keeps `docs/reference/API.md` current. Every long job writes its progress to `~/.explainer-studio/jobs/` (`tools/render/jobs.mjs`): a client with a job panel shows the bar from those files; without one, the agent reports a short line at each step change and every few minutes (never busy-poll).
1. **Script** (`scripts/Vxx-*.md`): per scene a `## Scene N · title (≈ time)` heading, **Visual**, **On screen**, **Sound**, then a fenced ```` ```narration ```` block starting with `## scene: <id>` (markup `[beat]`, `[pause s]`, blank line = paragraph). Structure per CRAFT §2 (hook in the first 15 s that matches the title, promise + chapter map, pre-training, chapters, recap). Spelling per project (Networking: American). **Every factual claim has a source line in the script notes**; check against sources / exam objectives; **humanizer pass** on every narration block (NARRATION §3a: the humanizer skill in embedded mode, our voice as the sample, no unsourced facts), then `node tools/write/script-lint.mjs scripts/Vxx.md --wpm <measured>` (CRAFT §17 pre-flight; story spine, hook, misconception, chapter lengths, TTS risks) → fix or justify every warning → user approval. Start new scripts from `docs/reference/templates/script-template.md`.
   (The first Networking V1 script was rejected and deleted on 2026-11-26 for sounding machine-made and shallow: see LESSONS and NARRATION §1.)
2. **Voice**: `audio/tts.py scripts/Vxx.md --out audio/Vxx --profile voice.json` (the project's engine/voice/pace; Chatterbox runs as one overnight batch, only changed sentences re-voice) → wav + srt + manifest. Then `audio/words.py audio/Vxx` → word timings, word-exact subtitles (CRAFT §11), `voice-check.md`; fix flagged lines via pronunciations.json or script wording and re-run.
3. **Timeline**: scene lengths come from the audio (audio-driven); `tools/voice/sync-narration.mjs` brings wav + manifest into the project.
4. **Animatic** (before animating): block every scene as rough key poses, then `tools/look/animatic.mjs` → one still per sentence held for its duration with the real voice (minutes, not the 40-min preview). User approves pacing + framing.
5. **Build scenes** with kit + pack components; cue by text/word (`useScene().at()` / `.word()`). Missing reusable asset? Build it in the pack, add a Gallery entry + preview, add to CATALOG.
6. **Review** (also check: every prop tells the story; nothing moves outside its physical region, e.g. a car over water; repeated things vary): `tools/look/stills.mjs` sheets at key frames; fix; then a preview for the user (see **Previews** below).

**Previews: always ask which kind first** (user rule, 2026-11-28). Before sending any preview, ask:
"Pictures of the scenes, a video preview, or both?" Pictures are a contact sheet at the narration cues (fast, cheap
to look at); the video is the 540p preview with a phone copy (slower). Commands: `tools/render/preview.mjs … --only sheet`,
`--only video`, or neither for both.
**After a change, ask again**: "Pictures of the changed scene, a video clip of just that part, or the full video
again?" Changed scene pictures: `--scene <id> --only sheet` (or `tools/look/review.mjs` on the last preview for exact
timestamps). Clip: `--scene <id> --only video` or `--at 0:56-1:02` (renders only that stretch with its sound, about
a tenth of the time of a full preview; it never overwrites the full preview). Full: no clip flags. Offer the clip
whenever the change is local to one scene; offer the full video when changes touch timing, music or several scenes.
7. **Mix**: MusicBed ducking (merged ranges, slow release), SFX (J-cuts allowed), loudness is mastered by the final render.
8. **Final render**: `render.mjs --final` (CRF 16, x264 slow, JPEG q95, −14 LUFS / −1 dBTP mastering, BT.709) → automatic `qa.mjs` report (specs, loudness, flashes, black/frozen/silent). Overnight OK; resumable. Contact sheet check. Thumbnail still (≤ 3 words, readable at phone size; CRAFT §12). Share large files with a < 30 MiB copy too (LESSONS).
9. **Deliver**: MP4 + SRT + thumbnail + chapters (`tools/publish/chapters.mjs` → paste into the description); update STATUS.md; add anything reusable/learned to the framework (CATALOG, SOURCES, LESSONS, CHANGELOG); `tools/maintain/check.mjs` passes; suggest a git commit.
