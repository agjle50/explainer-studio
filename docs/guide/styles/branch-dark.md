# Branch Dark — the house style (approved 2026-11-26: "looks perfect")

**Looks like:** Branch Education (reference for us only; never on screen or in code names).

One entry of the style menu (`docs/guide/STYLES.md`). Code: `kit/` (Stage3D, StudioLighting, PostFX, Label3D, Terminal) + topic packs.

Reference still: `docs/guide/styles/branch-dark.jpg` (from the approved packet test, Networking Animated `output/test/packet-test.mp4`).

## Look
- **Branch Education realism + slightly dark cinematic.** Semi-realistic PBR hardware (metal, plastic, glass, copper), never cartoon, never flat-drawn.
- Dark studio: background `#05070b`, matte floor `#0d1016`, fog for depth, softbox reflections, warm key from above-front, cool blue rim from behind, soft contact shadows.
- Colour = meaning. Glow (bloom) is reserved for **signal/data/state**: packets, signals, LEDs, highlights. Hardware itself never glows.
- AgX tone mapping, gentle vignette. No lens flares, no chromatic aberration, no film grain.

## Motion
- 24 fps. Camera moves slow and eased (`ease.smooth`); no whip-pans; a move should take ≥ 3 s unless it's a deliberate punch.
- Things travelling along paths use `ease.travel`. UI/labels arrive with `ease.out` + 12 px slide.
- Hold on important frames: after a key idea lands, hold ≥ 1 s before moving on.

## Labels & text (1920×1080)
- Fonts: Inter (titles, labels), JetBrains Mono (addresses, fields, commands).
- Sizes: kicker 20 / title 34 / label title 30 / label rows 23 / body 28 (raised 2026-11-26 for phone readability, user-approved).
- Anti-aliasing: MSAA ×4 by default (Stage3D `msaa`, user-approved 2026-11-26): smoother thin geometry (keys, vents, cables); ~30 % slower frames than SMAA.
- **Max ~3 labels on screen.** Every label fades when the narration moves on.
- Use **real values** (`192.168.1.24`, `TTL 64`, `0x0800`), coloured by layer.
- Labels follow their object with a dot + leader line (Label3D).

## Sound (projects decide specifics)
- Music: Kurzgesagt / Branch Education-like calm electronic underscore — NOT cinematic/orchestral/dramatic. Default: `audio/music.py --cue curiosity` (chosen for Networking Animated); ducked under the voice.
- SFX: 80% subtle (whooshes, ticks, hums), 20% punchy (only key moments).
- Final mix −14 LUFS integrated.

## Narration (for scripts)
- Real-first teaching: real situation → real object → one-line bridge analogy at most → under the hood with real names/values.
- No shallow overviews: every video leaves practical skill AND real theory.
- Written for the ear: short sentences, parallel phrasing, deliberate pauses, recap reuses exact phrases. ~130 wpm.
- American English pronunciation and spelling unless a project says otherwise.

## Thumbnail recipe (V01, user-requested "simple sick thumbnail")
1280×720 still: hero 3D shot pushed right with a lens `shift`, bloom ~1.25; left side darkened with a horizontal gradient (0.92 → 0 by ~62%); episode badge (accent pill "01") + series kicker; 2–3 word title, line 2 in accent with glow, ~118 px weight 800. Code: Networking Animated `studio/src/videos/V01/Thumbnail.tsx`.

## User feedback log
- 2026-11-26 (V01): "everything looks a bit empty and the world looks bland". Objects float in a dark void on an infinite floor; few environments, simple geometry, little texture/detail, no atmosphere, little secondary motion. Future scenes need set dressing (real rooms/desks/racks/walls), detailed + textured assets, atmosphere (haze, practical lights, depth), and more life (idle motion, particles).
