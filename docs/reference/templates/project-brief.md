# Project brief: the questionnaire before any plan

Ask this at the start of every new project, and the parts marked **(per video)** again for each video. Nothing is
planned, scripted or built until it is answered. The style brief (`style-brief.md`) follows it; the tool plan
(`docs/guide/TOOLS.md`) follows both.

**How to ask (rules)**
- **Popups, not text.** When the agent app has a multiple-choice question popup (Claude Code: `AskUserQuestion`), ask
  every question through it, never as a written list: up to 4 questions per popup, 2–4 options each, your
  recommendation first and marked "(Recommended)", a short description on each option. The popup always adds "Other"
  for a free answer, so open questions (the topic, a folder path, names to pronounce) go there too, with likely
  answers as options. Use as many popups as it takes: many short popups beat one long message. `multiSelect` when
  several answers can be true (extras, sources to avoid). Apps without a popup: the same questions as a numbered
  list with options.
- Ask in rounds, not one wall of questions: **round 1** sections 1–4, **round 2** sections 5–10, **round 3**
  sections 11–13. Skip a question only when an earlier answer already settles it (say which).
- Every question gets options and a recommendation, so a quick "yes" is enough.
- **Ambiguous, incomplete or contradictory answer → ask a follow-up; never guess** (PHILOSOPHY "ask, never guess").
  "I don't know" → give your recommendation with the reason, and ask for a yes. Two answers that clash (a 2-minute
  video at maximum depth on a whole course) → name the clash and ask which wins.
- Record every answer in the project's `STATUS.md` under "Brief" (date it). Next videos only confirm what changed.
- Questions marked **[gate]** decide which tools the video uses or may use (table at the end).

## 1. Purpose and audience
1. The topic, in one line. What exactly is in scope, and what is out?
2. Who watches? Age range, what they already know (none / basics / working professional / exam candidate), their
   job or course.
3. After watching, what can they **do** or **explain** that they couldn't before? (the learning goal; one to three
   items)
4. The one sentence the viewer should remember.
5. Where does this sit: a standalone video, a course chapter, exam prep (which exam and objectives), a class, team
   training, a YouTube channel?
6. Sources: notes, books, papers, standards, exam objectives the user provides or trusts? Any to avoid? (every fact
   is sourced: `es facts`)

## 2. Use and licence **[gate]**
1. **Commercial or non-commercial?** Commercial = monetised, sponsored, client or company work, sold, ads, or
   promoting a business. Non-commercial = personal, study, free teaching with no money involved. If unsure, it is
   commercial until the user says otherwise. (Non-commercial only: lygia shaders, and ElevenLabs audio made on a
   free plan, which must also credit ElevenLabs.)
2. Who will own and publish the video? Any client rules (brand colours, fonts, words to avoid, legal review)?
3. Material the user supplies (logos of their own, footage, scans, music): its licence and credit line.
4. Confirm the house rule: no other brand's or creator's name, logo or characters on screen.

## 3. Format and platforms **(per video)**
1. Where will it be watched: YouTube, Shorts/Reels/TikTok, a course platform, a presentation, a website, offline?
2. Aspect: 16:9, 9:16, 1:1, or several (a main video plus short cut-downs)?
3. One video or a series? How many, and in what order (by prerequisites)?
4. Length per video: a target, or "as long as the content needs" (sized from the notes: `es course-size`)?
5. Chapters or a single flow? Chapter titles on screen?
6. Language of the narration and of on-screen text. Spelling (American or British)?

## 4. Depth and content **(per video)**
1. **Depth: maximum or focused** (NARRATION §2b)? Maximum = every concept explained in full; focused = the key
   ones in full, the rest named in one honest sentence.
2. What can be assumed known, and what must be taught from zero?
3. Misconceptions the audience usually has, which the video should correct?
4. Real examples, numbers, devices, places to use (or avoid)?
5. Exercises, questions to the viewer, a quiz, a recap at the end?
6. Anything that must be in it, and anything that must not?

## 5. Visual style
1. Which style from the menu (`docs/guide/STYLES.md`)? One main style, or a mix (per video or per scene)?
2. Reference videos for the feel (to calibrate, not to copy)?
3. Detail level 1–6 (style brief §0) and the rest of the style brief: asked next, in its own round.

## 6. What the pictures must show **[gate]** **(per video)**
1. **2D, 3D or both?** Which subjects need real depth, light and camera moves (machines, places, physical
   processes), and which are diagrams, labels or UI?
2. **Maths:** none, equations shown on screen, or **maths that moves** (a derivation transforming, a proof drawn
   step by step, a graph being plotted, a matrix acting on a grid, a vector field)? Notation style (textbook LaTeX,
   or the style's font)?
3. Data: charts, tables, timelines? Real data the user provides?
4. **Real places or objects that should look photographic** (a room, a device, a building): does the user have 3D
   scans (.spz, .ply, .splat), or should they be modelled in the style?
5. **Volumes**: galaxies, nebulae, clouds, smoke, dust, that should look soft and deep?
6. Procedural backdrops (noise fields, plasma, patterns), or the style's own backgrounds?
7. People: none, hands, stylised characters, a recurring narrator stand-in? (house rule: stylised, no lone
   pointing finger)
8. Code, terminals, apps or settings screens on screen? Realistic, simplified or stylised?
9. Maps, routes, globes?
10. Anything the user has seen elsewhere and wants ("like the bit where…"): describe or send a frame.
11. **Real photos, footage or screen recordings** the user will supply: which, where they are, and their licence
    (own work, licensed, or "don't know": then ask before using it).

## 7. Voice and narration **(per video)**
1. **Narration at all?** A narrated video, on-screen text and music only, or captions only?
   (none: skip the rest of this section)
2. **Local voice or ElevenLabs?** (ask every video; ElevenLabs is priced first and needs a yes)
3. The voice: an existing profile (`voice.json`), or a voice interview (`docs/guide/VOICE-DESIGN.md`)?

**How the narrator speaks** (ask each; an answer like "normal" or "professional" gets a follow-up with two short
example lines read two ways, never a guess. The answers set the script's wording and the voice's knobs, VOICE-DESIGN
steps 5–7):
4. Who is talking: "I", "we" or no persona? A teacher, a friend explaining, a documentary narrator, a guide on a tour?
5. **Tone**: warm, calm, curious, enthusiastic, serious, dry, playful? One main tone, and where it may change (a
   warning, a reveal, the payoff).
6. **Energy and emotion**: steady and even, or lively with rises and falls? How much excitement on a big idea?
7. **Formality**: casual (contractions, "you", everyday words) or formal (precise, textbook)? Jargon explained, or
   assumed?
8. **Humour**: none, a light touch, or often? What kind (wordplay, dry asides, everyday comparisons)?
9. **Pace and pauses**: relaxed, normal or brisk? Pauses to let a picture land, or tight? (measured: `es analyze voice`)
10. **The voice itself**: lower or higher, younger or older, an accent (or neutral), breathy or clear? A voice they
    like as a reference (describe it; no impersonating a real person)?
11. **Never sound like**: salesy, over-cheerful, robotic, condescending, breathless, monotone? Anything they dislike in
    AI voices they've heard?
12. Names and terms that must be pronounced a certain way?

## 8. Music **[gate]** **(per video)**
1. Music: none, the original composer, or a library bed? Mood and energy, and how it changes per chapter.
2. **Should cuts and accents land on the beat?** Where: intro and title cards only, chapter changes, everywhere, or
   nowhere? (librosa beat map: `es beats`)
3. Music level under the voice: barely there, present, strong in the gaps?

## 9. Sound effects and ambience **(per video)**
1. SFX density: every action, key moments only, or minimal?
2. Ambience beds per place (sea, city, room tone, space hum)?
3. Generated SFX (`es sfx`, free) only, or ElevenLabs sound effects too (credits, priced first)?

## 10. Captions, languages and accessibility
1. Captions: an .srt beside the video (default), burned-in pop captions (Shorts), both, or none?
2. Other languages (subtitles or dubbed narration)?
3. Accessibility: colour-blind-safe palette, no fast flashing (QA checks it), slower reading speed for on-screen
   text, audio description of key visuals?

## 11. Deliverables **(per video)**
1. Final file settings: the AGENTS rule 8 defaults (1080p, the composition's fps, H.264, CRF 16, −14 LUFS, .srt)
   or different? Asked again in one line before the final render.
2. Extras: thumbnail, YouTube chapters, upload kit (title, description, tags), short cut-downs, stills for social,
   transparent versions?
3. Where to save, and the file names.

## 12. Schedule, budget and review
1. Deadline for the first video, and for the series?
2. Render budget: how long may a 20-minute video take on this machine (more detail and more tools = slower)?
3. Paid services allowed at all (ElevenLabs credits)? Up to what per video?
4. Review: how many rounds, and pictures, video previews or both by default (asked again before every preview)?

## 13. Taste and limits
1. Looks that are off-limits (too childish, corporate, dark, busy)?
2. One example the user would call "polished" (a frame or a video)?
3. Anything else they care about that the questions missed?

## Completeness check (before the plan)
- Every **[gate]** question has a clear answer; every "I don't know" has an accepted recommendation.
- No two answers contradict each other (length vs depth, deadline vs detail level, budget vs 4K).
- Unclear → one follow-up message with the open questions only, then wait.

## What the gates decide (for the tool plan, `docs/guide/TOOLS.md`)
| answer | consequence |
|---|---|
| non-commercial (§2.1) | lygia shaders allowed: `es new --non-commercial` (installs it, marks the project) |
| commercial or unsure | no lygia (write the shader functions needed, or use the style's backdrops); no ElevenLabs free-plan audio (a local voice, or a paid ElevenLabs plan) |
| 3D subjects (§6.1) | three.js: Stage3D + PostFX (AO for contact shadows: style brief §10) |
| maths that moves (§6.2) | Manim clips (`es setup --manim` once, then `es manim`); static formulas stay in Remotion (`Formula`) |
| scans supplied (§6.4) | Spark `Splats` with the scan (logged in assets/SOURCES.md) |
| volumes (§6.5) | Spark procedural splats (`galaxySplats`, `cloudSplats`) |
| cuts on the beat (§8.2) | `es beats` on the bed, `beatPulse` / `snapToBeat` in the scenes |
| any audio | measured with librosa and the sfx meters, never judged by guessing |
