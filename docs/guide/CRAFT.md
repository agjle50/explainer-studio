# Craft — how to make an explainer that teaches and holds attention

Research-backed rules for the video side: teaching, structure, editing, motion, layout, colour, sound, subtitles, thumbnails. Each rule says **what**, **why** (with a source), and **how this framework does it**. Numbers are starting points; the user's taste and approvals win (WORKFLOW rules).

Compiled 2026-11-26. Sources are listed at the end; vendor blogs (vidIQ etc.) are marked as practitioner guidance, not research.

---

## 1. Teaching (multimedia learning)
Mayer's multimedia learning principles are the best-tested rules for narrated, animated teaching [1][2].

| Principle | Rule for our videos | How the framework does it |
|---|---|---|
| **Coherence**: cut extraneous material (18 of 19 tests) [2] | No decoration that doesn't teach. Set dressing (the "bland" fix) must be *context* (a real room, a real rack), never noise competing with the subject. Music stays under the voice. | `branch-dark.md`: glow only for signal/data/state; max ~3 labels; MusicBed ducking. |
| **Signaling**: cue the structure [1] | Highlight what the voice is talking about *at the moment it's said*: a pulse, a dim of everything else, a label. Use chapter cards between parts. | `useScene().word()` cues; Terminal `marks` + focus dimming; `SeriesTitle`, `InfoCard`. |
| **Redundancy**: narration + graphics beats narration + graphics + the same text [1] | Don't put the narration on screen as sentences. On-screen text = **labels, values, key terms** only. (Subtitles are separate and optional for the viewer.) | Captions in the house style are short labels; `ChunkCaption` is for reels only. |
| **Spatial contiguity**: words next to what they describe | Labels sit on the object, not in a legend. | `Label3D`, `LeaderLabels` (dot + leader line). |
| **Temporal contiguity**: picture and words at the same time | The thing appears *as* it's named, not before/after. Lag ≤ ~0.3 s. | Word-level cues (`word("…")`) from Parakeet timings. |
| **Segmenting**: learner-paced chunks [1] | Videos are split into named parts with YouTube **chapters** (timestamps in the description) and a recap question per part. | Scenes from the manifest → chapter list (proposed tool, see AUDIT plan). `QuestionCard`. |
| **Pre-training**: names first | Introduce the key parts' names before the process that uses them. | Script structure (below). |
| **Modality**: graphics + spoken words, not printed words | Explain with the voice; show with the picture. | Narration-driven timeline. |
| **Personalization / voice**: conversational, human voice | "You", "we", short sentences, a warm natural voice. | Script rules in `branch-dark.md`; TTS engine choice (auditions in progress). |

**Length and engagement.** In the largest study of MOOC video (6.9 M sessions), shorter videos were much more engaging and median engagement topped out around 6 minutes; enthusiasm and a fast-but-clear speaking pace helped [3]. Our videos are longer (V01 ≈ 18 min) by design (the user's "never rush" rule), so we compensate with **segmenting**: chapters every 2–4 min, a visual reset at each chapter, and a recap question. Don't cut depth; cut *dead air*.

## 2. Structure of one video
1. **Hook (0–15 s, at most 30 s).** Restate the title's promise immediately and show the most striking real image. Most viewers who leave do so in the first 30 s; viewers who feel the opening doesn't match the title/thumbnail leave fastest [4][5]. *(Practitioner data, vendor sources.)*
2. **Promise + map (≤ 20 s).** What you'll be able to do at the end; 3–5 chapter names on screen.
3. **Pre-training.** Name the parts.
4. **Body in chapters.** Each: question → real object → mechanism under the hood → one practical step (terminal) → 1-line recap.
5. **Recap + test yourself** (QuestionCard), then a 5–10 s outro. No long goodbyes.

Pattern: every 20–40 s something visibly *changes* (new shot, new object, a reveal). This is not "faster editing": it's giving the eye the next thing at the moment the voice moves on.

## 3. Script (written for the ear)
- ~130–150 wpm for dense technical content (our measured Kokoro pace: see LESSONS). One idea per sentence; ≤ 20 words; no nested clauses.
- Every abstract claim gets a **real value** (an IP, a byte, a millisecond).
- Say a number once, show it at the same time (temporal contiguity).
- Fact-check against primary sources before voicing. Kurzgesagt starts every video with a deep dive into books and primary sources, and a typical video takes ~1,200 hours [6]. Branch Education credits outside subject-matter experts [7]. **Our rule: every factual claim in a script has a source line in the script's notes.**

## 4. Pre-production: storyboard → animatic (the step we were missing)
Professional animation goes research → script → storyboard → **animatic** (the storyboard frames timed to the voiceover) → animation [6][8]. The animatic catches pacing and clarity problems before the expensive animation.
**Framework:** after voicing, build each scene first as *held key frames* (static stills cut on the narration cues), render a 360p animatic with the real voice, and get approval, *then* animate. Proposed tool: `tools/look/animatic.mjs` (AUDIT plan).

## 5. Editing
- **Murch's priorities for a cut**: emotion > story > rhythm > eye-trace > 2D plane > 3D space [9]. For explainers, read "emotion" as *clarity at that moment*: cut when the viewer has understood the shot, not when the animation ends.
- **Eye-trace**: put the next shot's subject where the eye already is (same screen area), or lead it there with motion.
- **J/L cuts** [10]: let the next scene's *sound* (an SFX, a hum, the first word) start a few frames before its picture (J), or let the music/ambience tail over the cut (L). Hard cuts in sound feel abrupt even when the picture is fine. **Framework:** scene SFX may start up to ~6 frames before the scene's `from`; MusicBed already carries over cuts.
- **Cross-dissolves** for time/place change; **cuts** for continuity; **match moves** (camera continues the same direction across the cut) for flow. Whip pans are a reel-style device, not house style.
- **Hold** 1 s+ after a key idea lands (branch-dark rule) before the next move.

## 6. Motion
Video motion is slower than UI motion (UI guidance is 150–300 ms for *interactions* [11]). At 24 fps, for explainers:

| Event | Duration | Easing |
|---|---|---|
| Label / card in | 8–12 frames (0.33–0.5 s) | `ease.out` (fast in, soft landing) + ~12 px slide |
| Label out | 6–8 frames (exits faster than entrances [11]) | `ease.in` or fade |
| Object enters / moves across frame | 0.8–1.5 s | `ease.smooth` / `ease.travel` |
| Camera move | ≥ 3 s unless a deliberate punch | `ease.smooth` |
| Stagger between related items | 2–3 frames (≈ 80–125 ms; UI systems use ~50 ms [11]) | — |
| Pop / reveal with overshoot | 8–14 frames | `ease.backOut(1.7)`; use sparingly |

- **Anticipation and overshoot** sell weight and energy. Use them for *events* (a packet launches, a part snaps in), never for calm reading moments.
- **Asymmetric easing** looks natural [11]: accelerate slowly, stop softly; things arriving decelerate.
- **One focal motion at a time.** If two things move, the eye splits. Secondary motion (idle LEDs, drifting dust, subtle camera breathing) must be ≤ ~20% as noticeable as the focal motion.
- **Deletion test** [11]: if removing an animation makes nothing harder to understand, remove it.

## 7. Layout and type
- **Safe areas** (broadcast convention, still a good habit): keep text inside 90% title-safe (inset 96 px × 54 px at 1080p); YouTube overlays the bottom-left (title/progress bar on hover) and the end screen covers the last 5–20 s.
- **Phone-first legibility**: many viewers watch on phones. At 1920×1080: body text ≥ 28 px, labels ≥ 24 px, mono values ≥ 22 px (current `type` scale has 16–19 px kickers/rows; see AUDIT for a bump).
- **Contrast**: text ≥ 4.5:1 against what's behind it (WCAG AA); our labels sit on a dark panel for this reason.
- **One typeface pair** per style: Inter + JetBrains Mono (house).

## 8. Colour
- **Colour = meaning, consistently** (LAYER colours never change meaning).
- **Colour-blind safety**: a noticeable share of viewers (mostly men) has a colour-vision deficiency, most often red-green. Never encode meaning in red-vs-green alone; add a shape, label or position. For categorical sets use a CVD-safe palette such as Okabe-Ito [12], ≤ 8 categories, and check with a simulator (Viz Palette [12]).
- **Tone mapping**: AgX for the dark cinematic look (soft highlights); ACES for bright punchy daylight; **Khronos PBR Neutral** when product colours must match the material colour exactly [13].

## 9. Safety: flashing
No more than **3 flashes in any 1 s** over a large area (WCAG 2.3.1, Level A); saturated red flashes are the most dangerous [14]. Strobing LEDs, error flashes and "glitch" effects must stay under this. Proposed: an automated flash check on renders (AUDIT plan).

## 10. Sound
- **Final loudness** ≈ −14 LUFS integrated, true peak ≤ −1 dBTP for YouTube (practitioner consensus; YouTube turns louder uploads down) [15]. Use **two-pass** loudnorm with `linear=true` and verify the second pass really ran linear [16].
- **Music under voice**: broadcast mixers set music about **9 ± 3 LU below dialogue** in documentaries [17]. Practitioner rule of thumb: music −18 to −24 dB relative [17]. Ducking should use **slow** fades so the music doesn't pump between sentences [17]. Hold the duck through gaps shorter than ~1 s.
- **SFX**: 80% subtle / 20% punchy (house rule). Layer: a body (whoosh), a transient (tick), a tail (shimmer). Keep SFX ~6–10 dB under the voice.
- **Voice chain** for TTS: high-pass ~80 Hz, gentle compression (2:1), de-ess, then loudness. TTS is very clean; a light room reverb (≤ 5% wet) can make it less sterile (judge by ear).

## 11. Subtitles (SRT)
- ≤ **42 characters per line**, ≤ **2 lines** [18].
- Reading speed ≤ **20 characters per second** for adult English (Netflix, as cited by subtitle research; spaces and punctuation count) [18][19].
- Minimum duration ⅚ s (20 frames at 24 fps); ≥ 2 frames gap between cues [18].
- Break lines at grammar boundaries (before a conjunction/preposition), not mid-phrase.
- **Framework**: tts.py currently writes 84-char single-line cues; see AUDIT (use Parakeet word times + these rules).

## 12. Titles, chapters, thumbnails
- Educational videos are found by **search** more than recommendations: titles, descriptions and chapters carry more weight than for entertainment [5].
- **Chapters**: first at 0:00, ≥ 3 chapters, each ≥ 10 s. Generate them from the scene list.
- **Thumbnail**: one subject, high contrast, ≤ 3 big words, readable when shrunk to phone size; must match the hook. Test 2–3 variants with YouTube's Test & Compare [20]. *(Vendor guidance.)* 1280×720 minimum, 16:9.

## 13. Delivery specs
- MP4, H.264 High profile, progressive, AAC-LC 48 kHz stereo (384 kbps recommended), `+faststart` [21].
- 1080p SDR at 24/25/30 fps: YouTube's recommended bitrate is ~8 Mbps (higher is fine; there is no upper limit) [21]. Our CRF 16 renders are well above that, which is good for YouTube's re-encode.
- Colour: render **BT.709** (Remotion recommends it; becomes the default in Remotion 5) [22].

## 14. Storytelling: how an explainer holds attention
An explainer is a story whose plot is an idea. The tools:

- **Open a curiosity gap.** Curiosity is the feeling of a *noticed* gap in what we know, and it is strongest when the gap feels small enough to close; with no prior knowledge there is no curiosity [23]. So: start from something the viewer already knows ("you tapped send"), then show the surprising part they don't ("…and it crossed an ocean in 0.18 s"). Don't open with a definition.
- **Turn with "but".** Randy Olson's ABT template: **And** (context) → **But** (the problem / surprise) → **Therefore** (the consequence, the next step). A run of "and… and… and" facts is the classic failure; the first "but" wakes the story up [24]. Use it at three scales: the whole video, each chapter, and each tricky paragraph.
- **Confront the misconception.** In Derek Muller's physics-education research, clear textbook-style videos made students *more confident without learning*; videos that first stated and then dismantled the common wrong idea produced better test results, because viewers had to work [25]. Every video needs at least one "you might think X — here's why it's not" moment.
- **Stakes.** Why should a first-timer care? Tie each chapter to something that happens to them (Wi-Fi drops, a game lags, a site won't load).
- **Concrete → abstract → concrete.** Real object first, the general rule second, then back to a new real case to prove it transfers (house rule: real-first; one-line analogy at most).
- **Open loops and payoffs.** Plant a question early, answer it later ("remember the 0.18 s? here's where the time goes"). Close every loop you open; callbacks to the cold open make an ending feel earned.
- **One through-line.** A single journey (one message, one packet, one request) threading the chapters beats a list of topics.
- **Rule of three** for lists the ear has to hold; more than three → put them on screen as labels.

### Episode beat sheet (≈ 15–20 min)
| Beat | Share | Job |
|---|---|---|
| Hook / cold open | 0:00–0:30 | The surprising real event; the question the title promises to answer |
| Promise + map | ≤ 0:20 | "By the end you'll…", 3–5 chapter names |
| Pre-training | ~5 % | Name the parts before the process |
| Chapters (2–4 min each) | ~70 % | Each: And (context) → But (problem / misconception) → Therefore (mechanism, real values) → one practical step → 1-line recap |
| Hands-on | ~10 % | Terminal / real-device proof |
| Mistakes + recap + check yourself | ~10 % | Misconceptions as a list, three retrieval questions (the testing effect: recalling beats re-watching) |
| Payoff + next | ≤ 0:30 | Close the cold-open loop, tease the next episode |

## 15. Cinematography for 3D explainers
Film grammar works in 3D because viewers already read it [26]:
- **Shot ladder.** Each new place or object: **establishing / wide** (where are we?) → **medium** (the object and its neighbours) → **close-up** (the detail that matters now). Go back out before moving to a new place.
- **Screen direction.** No fixed left/right convention for data flow (user decision 2026-11-26: a proposed "outbound left → right" rule was declined). Choose the direction per scene for clarity.
- **Motivated camera.** The camera moves *because* something moves or attention shifts (follow the packet, push in as the narration narrows). An unmotivated move is noise. One focal move at a time; ≥ 3 s per move (branch-dark).
- **Composition.** Rule of thirds; lead room in the direction of travel; the subject never touches the frame edge; labels sit in empty space, never on busy surfaces (V01 lesson: "NODE" over terminal text).
- **Depth.** Foreground / midground / background layers, parallax on camera moves, atmosphere (fog, practical lights) — the cure for "empty and bland".
- **Transitions with meaning.** Match cut (same shape/position across the cut), follow the object through a wall/screen into the next scene, cross-dissolve for time/place change, cut for continuity.

## 16. The 12 principles of animation, for motion design
Thomas & Johnston's principles (*The Illusion of Life*, 1981), as they apply to explainer motion and where the kit implements them [27]:
| Principle | In our videos | Kit |
|---|---|---|
| Squash & stretch | Arrivals / impacts read as weight; keep subtle on hardware | `blockMatrix` squash, `ease.backOut` |
| Anticipation | A tiny wind-up before a launch (packet dips before leaving) | `kf` keys |
| Staging | One idea per shot; dim everything else | Terminal focus dimming, `LeaderLabels`, glow only for data |
| Straight-ahead vs pose-to-pose | Pose-to-pose keyframes, physics-like loops computed | `createShot`, `kf`, closed-form motion |
| Follow-through & overlap | Parts settle at different times; labels lag their object slightly | `explodeY` stagger, LeaderLabels stagger |
| Slow in / slow out | Every move eased; arrivals decelerate | house easings (`ease.smooth/travel/out`) |
| Arcs | Things travel on curves, not straight lines | `packetOnCurve`, `routePath` |
| Secondary action | Idle life: LEDs blink, fans spin, dust drifts — never louder than the focal action | `blink`, `Sparks`, `RadioRings` |
| Timing | Frames per action from the table in §6 | `sec()`, cue by word |
| Exaggeration | Scale and speed honestly (real-first); exaggerate only with an on-screen note ("× 1,000,000 slower") | `StopwatchTag`, `ScaleBar` |
| Solid drawing | Believable 3D: real proportions, PBR materials, textures | `M`, `TM()`, textures |
| Appeal | Clean, readable shapes; one hero per shot | style specs |

## 17. Pre-flight checklists
**Script approval** (`tools/write/script-lint.mjs` checks the starred items): hook in ≤ 30 s that matches the title ★ · promise + chapter map · every chapter has a "but" ★ and a real value · at least one misconception confronted ★ · chapters 2–4 min ★ · sentences ≤ 25 words ★ · no one-word sentences for the TTS ★ · on-screen text = labels, not narration ★ · sources for every claim ★ · recap + three questions ★ · cold-open loop closed in the payoff.
**Animatic approval**: every sentence has a picture that shows *that* sentence; shot ladder on every new place; nothing static > ~4 s (QA's frozen-frame check measured 23 such stretches in V01).
**Final render**: `qa.mjs` passes (BT.709, −14 LUFS / −1 dBTP, ≤ 3 flashes/s); subtitles lint clean; chapters generated; thumbnail ≤ 3 words.

---

### Sources
1. Mayer, R. E. — research-based principles for multimedia instruction (UNH summary PDF): https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf
2. Mayer (2020) Multimedia Principles (FutureLearn PDF): https://ugc.futurelearn.com/uploads/files/7d/d6/7dd6188d-c343-4311-b064-ac98d2c95abc/Multimedia_Principles._R._E._Mayer__2020.pdf
3. Guo, Kim, Rubin (2014), How video production affects student engagement, L@S '14: https://www.cs.rochester.edu/hci/pubs/pdfs/edX-MOOC-video-production-and-engagement_LAS-2014.pdf
4. vidIQ, YouTube audience retention (practitioner): https://vidiq.com/blog/post/increase-audience-retention-youtube/
5. Descript, educational videos on YouTube (practitioner): https://www.descript.com/blog/article/how-to-get-your-educational-videos-to-a-broader-audience-on-youtube
6. Kurzgesagt, Our video process: https://kurzgesagt.org/youtube/ — and CERN talk slides: https://indico.cern.ch/event/914586/sessions/348932/attachments/2160174/3644471/Kurzgesagt.pdf
7. Branch Education: https://brancheducation.pages.dev/
8. University of Warwick, animation guide (animatic definition): https://warwick.ac.uk/wie/training/pg-students/skillsfestival-pg/practicalskills/animations/part2/
9. StudioBinder, Walter Murch's Rule of Six: https://www.studiobinder.com/blog/walter-murch-rule-of-six/
10. Storyblocks, film editing techniques (J/L cuts): https://www.storyblocks.com/resources/tutorials/film-editing-techniques
11. Microsoft Fluent timing & easing: https://learn.microsoft.com/en-us/windows/uwp/design/motion/timing-and-easing · Material duration & easing: https://m1.material.io/motion/duration-easing.html · web.dev asymmetric timing: https://web.dev/asymmetric-animation-timing/
12. Okabe-Ito / CVD palettes: https://thenode.biologists.com/data-visualization-with-flying-colors/research/ · https://www.datawrapper.de/blog/colorblindness-part2
13. Khronos PBR Neutral tone mapper: https://gamedev.net/news/khronos-pbr-neutral-tone-mapper-released-for-true-to-life-color-rendering-of-3d-objects-r2733 · three.js forum overview: https://discourse.threejs.org/t/tone-mapping-overview/75204
14. W3C, Understanding SC 2.3.1 Three Flashes or Below Threshold: https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
15. Production Advice, YouTube loudness: https://productionadvice.co.uk/youtube-loudness/
16. Two-pass loudnorm (and its linear-mode caveat): https://dev.to/masonwritescode/two-pass-loudness-normalization-with-ffmpeg-loudnorm-the-right-way-1nm3 · ffmpeg-user on linear constraints: https://ffmpeg.org/pipermail/ffmpeg-user/2022-March/054425.html
17. AES/Salford, loudness difference speech vs music in TV (documentary 9 ± 3 LU): https://salford-repository.worktribe.com/OutputFile/1489990 · Storyblocks, music behind voice: https://www.storyblocks.com/resources/tutorials/how-to-adjust-music-behind-a-voice-track-in-premiere-pro
18. Netflix Timed Text Style Guide, general requirements / templates: https://backlothelp.netflix.com/hc/en-us/articles/215758617 · https://backlothelp.netflix.com/hc/en-us/articles/219375728 · https://backlothelp.netflix.com/hc/en-us/articles/115000239632-Timed-Text-Style-Guide-Supplementals-Marketing-Assets
19. Szarkowska et al., subtitle reading speed (cites Netflix English adult 20 cps): https://ueaeprints.uea.ac.uk/id/eprint/100082/1/6_Szarkowska_et_al.pdf · Netflix on how reading speed is measured: https://backlothelp.netflix.com/hc/en-us/articles/115001352212-How-is-reading-speed-measured-Do-punctuation-and-spaces-count
20. vidIQ thumbnail tips (practitioner): https://vidiq.com/blog/post/youtube-thumbnail-tips/
21. YouTube recommended upload encoding settings: https://support.google.com/youtube/answer/1722171
22. Remotion, Quality guide: https://www.remotion.dev/docs/quality
23. Loewenstein (1994), The psychology of curiosity: a review and reinterpretation, Psychological Bulletin 116(1) — summary + follow-up: https://www.cmu.edu/dietrich/sds/docs/golman/golman_loewenstein_curiosity.pdf · https://www.pbs.org/wgbh/nova/article/how-to-stimulate-curiosity/
24. Randy Olson, ABT (And, But, Therefore): https://ncse.ngo/and-therefore-randy-olson-and-art-science-storytelling-part-1 · https://www.scientificamerican.com/blog/observations/how-the-word-but-could-save-the-world/
25. Derek Muller, Designing Effective Multimedia for Physics Education (PhD, Univ. of Sydney, 2008) — summaries: https://thejournal.com/articles/2015/05/05/watching-videos-does-not-necessarily-lead-to-learning.aspx · https://en.wikipedia.org/wiki/Derek_Muller
26. Shot sizes, establishing shots, 180° rule: https://www.studiobinder.com/blog/cinematography-techniques · https://www.masterclass.com/articles/shot-sizes-explained · https://www.csus.edu/indiv/s/starkj/faculty/coms27/cinematography.htm
27. The 12 principles (Thomas & Johnston, 1981) and motion design: https://www.studiobinder.com/blog/what-are-the-12-principles-of-animation/ · https://design.morningstar.com/foundations/motion
