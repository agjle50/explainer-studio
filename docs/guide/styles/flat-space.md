# Flat space (look only; source skill: kurzgesagt)

**Looks like:** Kurzgesagt (reference for us only; never on screen or in code names).

**Look.** Deep navy-purple sky, twinkling stars + 4-point sparkles, flat planets lit from one side with a dark night crescent and a soft glow halo, optional bands, rings or continents, bright rounded pill tags, white Poppins caption low in frame.

**Use it for.** Space and scale topics: satellites (LEO/GEO latency), undersea cables seen from orbit, the speed of light, GPS timing.

**Kit API.** `<FlatSpace caption overlay>` (backdrop + caption) holding SVG `<FlatPlanet cx cy r colors rings earth light scale/>`; `<StarField/>`; `<PillTag x y text color scale anchor big/>`; palette `FLAT` — `kit/src/styles/flatSpace.tsx`.

**Scene kit (2026-11-27, `kit/src/styles/flatKit.tsx`).** For whole explainer scenes, not just space: `FLAT2` palette (ground, sea, signal colours), `FlatStage` (backdrop + stars + one SVG with `FlatDefs`), `ShadedRect` (flat shape lit from the left: darker right side + light top edge), `SvgTag` / `SvgText` (labels inside the SVG), `squareWave` / `wavePath` (bit traces and shaped radio waves). Glow = `filter="url(#fk-glow)"` or `#fk-glow2`.
**Networking pieces (`packs/networking/src/flat.tsx`).** `FlatPhone`, `FlatRouter` (Wi-Fi rings), `FlatHouse` (cut-away), `FlatSatellite`, `SwitchTile` (binary switch with place value + digit), `CableSection` (submarine cable: plastic, steel wire, copper, fibres), `BitTrace`.
**Style frames.** Networking Animated `studio/src/videos/V01/StyleFrames.tsx` (cold open down-not-up, binary, the three signals).

**Demo.** Showcase composition `Style-FlatSpace` — LEO vs GEO satellites around a flat Earth.

**Rules.** The look of a well-known channel: NEVER use its name, logo or characters in a video; call it "flat space" on screen and in our code and file names.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/kurzgesagt` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.

## Execution for Networking Animated (style brief, approved 2026-11-27)
1. **Mood:** curious and cosy, with small visual jokes now and then.
2. **Lighting:** night scenes lit by warm windows, glowing screens and cyan signal light; daylit globes; medium glow, never neon.
3. **Background life:** always something gently moving (drifting clouds, twinkling stars, street lamps, a few cars, fish and bubbles undersea, light rays in water).
4. **Depth:** three layers (foreground, mid, far background) with slight parallax on camera moves.
5. **People:** small simple characters (e.g. someone on the sofa holding the phone); no mascot.
6. **Motion:** smooth with a little bounce on pop-ins; slow camera drifts; zoom-throughs between places instead of plain fades.
7. **Text:** pill labels with real numbers only; one clear title card per chapter.
8. **Sound:** quiet ambience per place (room, street, sea) under the music; SFX on key moments.
Video 1 title: "How a text message actually travels".
- **Post:** clean, no whole-frame GPU film look (vignette/grain); SVG light effects yes (user, 2026-11-27).

## Detail standard (the user's bar: "way more details, superb")
This is level 4, **Detailed**, on the detail scale in `docs/reference/templates/style-brief.md` §0. Levels 5 and 6 add to it; levels 1–3 relax it.
Every shot must pass this before stills go to the user. Count it on the contact sheet.
- **Three depth layers minimum:** far (sky, skyline, distant terrain, moving at 20–30 % of the camera), mid (the story),
  near (foreground silhouettes, plants, frame edges). Camera moves always show parallax.
- **At least 4 things gently alive in every shot,** unrelated to the story beat: drifting clouds, twinkling stars or
  windows, swaying plants, fish or birds, bubbles, a passing car, blinking LEDs, steam, rippling water, breathing
  characters.
- **Texture inside flat shapes:** no big empty fills. Every large area gets 2–3 tones (a shadow side plus a light edge)
  and small details (pebbles in soil, rivets on metal, wood grain lines, window frames, cracks, stripes).
- **Light sources visible:** every night scene has warm sources (windows, lamps, screens) with soft pools of light;
  signal paths glow cyan. Day scenes get a sun direction and consistent shadow sides.
- **Places look specific:** real furniture in rooms, real hardware shapes, real coastlines and cable routes, real labels
  and numbers. Nothing generic like "a box".
- **Small human touches:** a character reacting, a pet, a mug, a plant, a joke detail for viewers who look closely
  (at most one per shot, never distracting from the point).
- **Motion polish:** pop-ins with overshoot, staggered (never all at once); camera eases; nothing teleports.
- **Everything in a shot belongs to the story.** Background props show where we are or what happens next (the
  router behind the phone, the landing station on the coast), never generic decoration (a random lamp or window).
  Ask of each prop: "what does it tell the viewer?" If nothing, cut it or replace it with something that does.
- **Bounded motion (animate, but never let things wander off).** Every moving thing has a physical region it can be
  in, and stays in it: cars on the road (they arrive, slow down and park, or leave the frame along the road), fish and
  bubbles in the water (clip them to the sea), clouds in the sky, people on the ground. A looping animation must loop
  inside its region or re-enter off-screen or behind something; it never slides across an edge it couldn't cross in
  reality (a car over the sea, fish through the dirt). Moves have a purpose and an end: start, travel, settle.
  **Things appear from behind something:** a loop or school starts behind an occluder (land, a rock, a ship, the
  frame edge), never at an invisible clip line in open view (fish popping into existence mid-water was flagged).
  For `FishSchool`, put `x0` behind the land and draw the land over the fish.
- **Variation in multiples (generated, not preset).** Anything repeated (rocks, plants, trees, fish, clouds, stars,
  buildings, people) must be genuinely different: its own outline and proportions, plus different sizes, colours,
  rotations and timing. No two neighbours identical, no visible clones. Where the kit has a generator, use it with a
  `seed` per item (`ProcRock` / `Rock seed`, `Pebbles`, `rockPath` for any blob). Where it only has presets
  (plants 4, trees 4, fish 4 + 6 colours, clouds 3), `variantOf(i, n, seed)` picks one that never repeats twice in
  a row, and size/colour/flip vary too. When a scene needs many of something with presets only, write a generator
  first and promote it to the kit.
- **Light is never a flat shape.** Light has a soft edge, a falloff, motion and variation, and it lights what it
  touches (pools on the floor, glow on the wall, dust in the beam). Under water: `GodRays` (with `floorY` and
  `dust`) + `Caustics` + `Motes`; lamps and screens: `LightPool`. A flat translucent polygon is not light.
  Full toolkit, presets and render cost: `docs/guide/EFFECTS.md`.
- **Underground = a sprinkle of tiny varied pebbles.** Soil cross-sections get small stones per layer (`Pebbles`,
  clipped to the land, a darker palette per deeper layer), plus roots, pipes and a creature or two. Keep it sparse:
  ~20–50 per layer across a wide scene (190 was "too much pebbles"). Big rocks only on surfaces.
- **Under-water light stays subtle.** God rays carry the light; caustics in open water are a faint shimmer
  (opacity ≤ 0.04), a little stronger only on the seabed.
- **Polish pass.** A finished shot may add the GPU layer: `looks.filmic(f)` (soft vignette + grain) and, at night,
  `looks.dreamy()` (gentle bloom), keeping labels readable. Strong effects are accents tied to a beat.
- **Empty-check:** if a 1/3 × 1/3 region of a frame is one flat colour with nothing in it for > 2 s, add life or reframe.
- **People and hands are stylized, not realistic.** People: `FlatPerson` variant "bean" (rounded, big head, dot
  eyes, blush; chosen 2026-11-27), doing the story's action, face lit by their screen; vary them with `seed`.
  Hands: chunky cartoon shapes, one skin tone + one shade; a phone is held by `PhoneHand variant="mitten"` and
  typed on with the thumb. **Never a lone pointing finger or a fist with one raised finger**: in flat shapes it
  reads as rude or phallic (tried and rejected). Show screen taps with the thumb, or with ripples when no hand is
  in shot.
