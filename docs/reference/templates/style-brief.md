# Style brief: how the chosen style is executed (ask before building)

Choosing a style ("flat space", "Branch Dark", …) only names a look. Two videos in the same style can still
feel empty and dull or rich and polished. Before the first style frames of a project (and again if a video
needs a different mood), ask the user these questions. Offer options with a recommendation, and record the
answers in the project's `STATUS.md` and in `docs/guide/styles/<style>.md` under "Execution for <project>".

Added 2026-11-27 after the user's feedback on Networking video 1's first cold open: "the whole video should have
an ambience, good lighting, vibe; it should not be empty and dull; it should look polished".

## 0. How detailed? (ask this first; it sets the build and render budget)
| Level | Name | What every shot gets | Cost |
|---|---|---|---|
| 1 | **Minimal** | one subject on a clean background, 1 depth layer, flat fills, at most 1 ambient motion; diagram-like | fastest |
| 2 | **Light** | 2 layers, 1–2 ambient motions, simple shadow sides | fast |
| 3 | **Normal** | 2–3 layers, 2–3 ambient motions, shadow sides + light edges, a few props | medium |
| 4 | **Detailed** (standard) | the detail standard in `docs/guide/styles/<style>.md`: 3 layers with parallax, 4+ living elements, texture inside shapes, visible light sources, specific places, one human touch | the default |
| 5 | **Super detailed** | 4 layers (adds a foreground layer), 6+ living elements, micro-details on every large shape, characters with secondary motion, weather / particles, set dressing that tells a small story per shot | slower to build and render |
| 6 | **Maximum** | 5+ layers, 8+ living elements, every surface detailed, several characters doing things, particles everywhere, hand-made set dressing per shot | slowest; for hero shots or short videos |
At every level: everything on screen belongs to the story, motion stays inside its physical region (bounded motion), and repeated things vary (see the style's detail standard).
Record the level per project (and per video if it changes). Every contact-sheet review counts layers and living
elements against the chosen level.

## 1. Mood and vibe
- What should the viewer *feel*: curious, calm, awed, playful, cosy, serious?
- Is there a reference video or two whose feel you want (not to copy, to calibrate)?
- How much humour is in the pictures: none, occasional sight gags, a running joke?

## 2. Lighting and colour
- Time of day / light source per world: night with glowing accents, warm dusk, bright day, mixed?
- How much glow and bloom: subtle, medium, strong neon?
- Palette: the style's default, warmer, cooler, more saturated, a brand colour for the series?
- Contrast between scenes: one consistent palette, or a colour per chapter/topic?

## 3. Ambience and life (so nothing feels empty)
- Background life: stars twinkling, clouds drifting, birds, fish, traffic, people, blinking lights, weather?
- Particles and atmosphere: dust, bubbles, rain, light rays, fog, sparkles?
- Depth: how many layers (foreground silhouettes, mid, far background) and how much parallax?
- Detail density: clean and minimal, or rich with small details to discover?

## 4. Characters and the human touch
- Should people appear (hands, a viewer stand-in, cute characters, none)?
- Recurring mascot or object that follows the story?

## 5. Motion and animation personality
- Motion feel: snappy and bouncy, smooth and floaty, mechanical and precise?
- How much secondary motion (squash and stretch, overshoot, wobble, follow-through)?
- Camera: static shots, slow drifts, big flying moves, zooms into objects?
- Transitions between scenes: cuts, cross-fades, match cuts, zoom-throughs, wipes?
- Idle motion: should everything always move a little (breathing, floating), or rest when nothing happens?

## 6. Text, labels and UI on screen
- How much on-screen text: labels only, key numbers, full captions?
- Label style: pills, hand-written, minimal lines, callouts with leader lines?
- Real interfaces (apps, terminals, settings screens): realistic, simplified, or stylised?
- Big title cards per chapter: yes/no, and how they should look.

## 7. Sound of the world
- Ambience beds per place (sea, city, room tone, space hum) or music only?
- SFX density: every action, key moments only, or minimal?
- Music energy and how it changes per chapter.

## 8. Polish and limits
- Which looks are off-limits (too childish, too corporate, too dark, too busy)?
- Render budget: how long may a 20-minute video take on this machine (more detail = slower)?
- How should a "finished" frame look: send or describe one example you'd call polished.

## 9. Effects and post (the after-effects layer; options in docs/guide/EFFECTS.md)
- Light: how should light behave (soft volumetric shafts, hard graphic beams, gentle glows only)? How strong?
- Film texture: clean digital, or a touch of grain and vignette? How much?
- Bloom: should bright things glow (none, subtle, neon)?
- Atmosphere: weather (rain, snow, fog, dust in the air), particles, haze for depth: which worlds get which?
- Transitions between scenes: cuts, fades, slides and wipes, camera zoom-throughs, or something playful (page turn,
  cube)? One house transition, or one per kind of change?
- Accents: allowed on beats (light sweep on a reveal, glitch on an error, light leak on a memory), or keep it calm?
- Motion blur on fast moves: yes or no?
- Repeated things (rocks, plants, crowds): fine with a few shapes reused, or every one generated and different?

## 10. Advanced visuals (only the ones the tool plan uses; docs/guide/TOOLS.md)
- Ambient occlusion (soft contact shadows where things meet the floor and each other): off, subtle, or strong?
  Hero shots only, or every 3D shot (it costs render time)?
- Extra post effects beyond the studio look: glitch on errors, chromatic aberration, outlines on selected objects,
  god rays, pixelation, a colour grade (LUT)? Which moments, how strong?
- Splats (soft volumes or photoreal scans): how dense and how soft? Should a scan be colour-graded into the style,
  or stay photographic?
- Procedural backdrops (shader noise, plasma, patterns): which worlds, how much movement, which colours?
- Manim maths: colours from the style's palette or classic chalk-on-board? Formulas in LaTeX type or the style's
  font? How fast should terms move (write-on speed)? Where on screen does the maths sit?
- Music sync: should cuts land on beats, should lights or titles pulse on beats, or none? Only the intro and chapter
  changes, or throughout?

---

**Process:** these answers become the style's execution spec (a short section in `docs/guide/styles/<style>.md`), and the
style frames are made from it. After a preview, ask once more: "what feels empty, dull or unpolished?".
