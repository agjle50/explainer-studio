# Styles menu

Decided with the user 2026-11-26:
- **The user picks.** If a request doesn't name a style, ask — show this menu with a recommendation.
- **Mixing is free-form.** Always ask: *one main style only, or a mix?* A mix can be per video or per scene (e.g. Branch Dark hardware + a Circuit Board insert for data flow). Record the answer in the project's STATUS.md.
- **Implementation = port into the Remotion kit (option A).** A style from the menu is rebuilt in our pipeline the first time a project uses it, reading the source spec (e.g. `vendor/lemo-opuscar/styles/<slug>/STYLE.md`) — so narration, Terminal, SFX, music, render tools all keep working. Ported styles live in `kit/src/styles/<slug>/` (code) + `docs/guide/styles/<slug>.md` (our spec: what we kept/changed from the source), with a preview still and a CATALOG entry. Status of each port is tracked in the table below.
- Everything on this page is on the menu, including pixelfx (pixel-art effects/style) and ClaudeAnimationBase (hand-painted cartoon — technique only; the Clawd character is Anthropic's and isn't licensed).

## Name cheat sheet: our name → the real look it's based on
Our neutral names, with the well-known look each one copies (added 2026-11-26 at the user's request so names aren't confusing).
The real names are for **these docs only**: videos never show them, and code/file names stay neutral.
| Our name | Looks like | Demo (showcase) | Spec |
|---|---|---|---|
| **flat space** (**standard**, detailed) | Kurzgesagt (flat vector worlds, glowing light, rich background life) | Networking video 1 cold open | `flat-space.md` |
| **Branch Dark** | Branch Education (semi-real 3D hardware, dark studio) | Networking Animated V1 (deleted 2026-11-26) | `branch-dark.md` |
| **flat space** | Kurzgesagt (flat vector space, glowing planets, rounded tags) | `Style-FlatSpace` | `flat-space.md` |
| **3D cartoon short** | Zack D. Films (3D cartoon "what if" shorts) | `Style-Films3D` | `cartoon-3d.md` |
| **line-tree** | Dan Koe (black-and-white hairline art) | `Style-LineTree` | `line-tree.md` |
| **voxel build** | Minecraft (blocky voxel world built block by block) | `Style-Voxel` | `voxel-build.md` |
| **low-poly** | PS1-era games (wobbly low-poly 3D, dithering) | `Style-LowPoly` | `low-poly.md` |
| **stick-figure** | stick-figure explainer reels (generic) | `Style-Stick` | `stick-figure.md` |
| **breakdown** | exploded-view product teardowns (generic) | `Style-Breakdown` | `breakdown.md` |
| **map-route** | navigation-app route animations (generic) | `Style-MapRoute` | `map-route.md` |
| **graph** | minimal growth-chart reels (generic) | `Style-Graph` | `graph.md` |
| **minimalistic-graphics** | minimal black-and-white line motion (generic) | `Style-Minimal` | `minimalistic-graphics.md` |

## Ported styles (ready in the kit)
| Style | Source | Status | Used by |
|---|---|---|---|
| **flat space, detailed** (standard since 2026-11-27) | claude-animation-skills port + flat scene kit | ✅ approved | Networking Animated (main style) |
| Branch Dark | own | ✅ approved | was Networking's main style until 2026-11-27 |
| graph · minimalistic-graphics · line-tree · flat space · breakdown · map-route · low-poly · voxel build · stick-figure · 3D cartoon short | claude-animation-skills (§4) | 🟡 ported, demo ready — awaiting review | showcase `Styles/` demos |

## 0. Standard style: "flat space, detailed" (approved 2026-11-27)
The user made the detailed flat-space look (Kurzgesagt-like) the standard: recommend it first when a project hasn't chosen a style.
The user's bar: **"way more details, superb"**. Spec, detail rules and the approved execution: `docs/guide/styles/flat-space.md`.

## 0b. Motion ad: short brand / app / product ads (add-on, `addons/motion-ad`)
For a business: an 8–20 s SaaS or app promo, product launch, logo animation, spec ad, or a 3D product shot, rendered
to 4K. Its own engine (HTML canvas + headless Chrome, three.js or Blender for level 3), its own rules (every shot
transforms into the next, subject dead centre, always moving, one light, shallow depth of field, real UI cleaned up,
a clear call to action) and a storyboard the user approves before anything is built. Not narrated at explainer depth:
voiceover and music are optional. Start: [addons/motion-ad/README.md](../../addons/motion-ad/README.md) and its
[GUIDE](../../addons/motion-ad/GUIDE.md); commands `es ad-new`, `es ad-stills`, `es ad-render`, `es ad-sheet`, `es ad-mix`.

## 0c. Maths explainers (Manim add-on, `addons/manim`)
For maths that moves: derivations that transform term by term, proofs drawn step by step, functions plotted, a
matrix acting on a grid, vector fields. Manim (the community edition, MIT) renders each such shot to a transparent
clip timed to the narration (`es_manim.cue("phrase")`), and the Remotion scene places it over the style's world, so
voice, captions, music and SFX work as usual. Use it as a whole style (dark board, chalk-bright colours, LaTeX) or as
inserts inside any other style. Static formulas stay in Remotion (`Formula`, KaTeX). Setup once: `es setup --manim`.
Start: [addons/manim/GUIDE.md](../../addons/manim/GUIDE.md); command `es manim`. Which tool for which shot:
[TOOLS](TOOLS.md).

## 1. Former house style: "Branch Dark" (built, approved 2026-11-26)
Semi-realistic 3D hardware (Branch Education) in a slightly dark cinematic studio. Spec: `docs/guide/styles/branch-dark.md`. Code: `kit/` + packs. Reference render: Networking Animated `output/test/packet-test.mp4`.

## 2. Lemo-Opuscar — 99 film styles (`vendor/lemo-opuscar`)
Each style = a detailed `styles/<slug>/STYLE.md` (look, materials, colour logic, type, motion, sound) + a demo film made in code. Gallery: https://lemomo-ai.github.io/lemo-opuscar/
License: code MIT, docs/style prompts CC BY-NC 4.0 (fine for personal use), films we make are ours.
Its own pipeline: a web page with `render(t)` → headless Chrome frame by frame (`core/render`), Kokoro TTS + Whisper check, procedural foley, a **sampler with real instrument libraries for original scores** (`core/audio/sampler.py`), two-pass loudnorm −14 LUFS.

Categories (examples most relevant to technical explainers in **bold**):
- Edit & Documentary — caption-news, newsreel, **visual-investigation**, news-package…
- Painting & Illustration — watercolor, **colored-pencil** (science illustration)…
- Sketch & Board — **whiteboard**, chalkboard, sketchnote, stick-explainer, **ipad-sketch**, marker-paper…
- Traditional Crafts — ink-wash, shadow-puppet, ukiyoe, papercut, stained-glass…
- Print & Printmaking — risograph, halftone-dossier, woodcut, engraving, pop-art…
- Graphic & Type — **swiss-motion**, **pictogram-motion**, bauhaus-shapes, **flat-space-explainer** (scale zoom)…
- Line Diagrams — **blueprint**, **iso-infographic**, **teardown** (exploded product), **hardcore-info** (line-art cutaway), **precise-mechanism** (colour-coded mechanism), instruction-manual, assembly-line-diagram…
- Cartoons — rubber-hose, cel-anime-80s, midcentury-toon, comic-history, manga-panels…
- Games — pixel-rpg, hd-2d, microgame, game-show
- Film & Tape — **ascii-crt** (CRT terminal), silent-film, double-exposure…
- Screens & Interfaces — **dark-keynote**, **hologram-hud**, desktop-flythrough, spreadsheet, one-bit-dither…
- Light & Lines — **circuit-board** (data as light on copper), flow-field, **oscilloscope-math**, neon-tubes…
- 3D & Miniature — brick-toy, paper-popup, tilt-shift, **lowpoly-island**, **glass-product**, memphis-diorama, **isometric-picture-book**…
- Instruments & Evidence — satellite-briefing, briefing-board…
Full index: `vendor/lemo-opuscar/styles/README.md`.

## 3. Other toolkits in `vendor/`
- `pixelfx` — 244 pixel-art effects as small pieces of code (fire, explosions, water, ice, lightning, sci-fi, impacts, projectiles…, many 'acted' by a character) + a skill for making more. Gallery: https://patch-gg.github.io/pixelfx/ . MIT.
- `ClaudeAnimationBase` — hand-painted cartoon animation kit (p5.js + p5.brush): painting/timing/camera/light helpers, storyboard → shots → contact sheets → MP4. Watercolour fills are slow without a GPU. MIT; its Clawd character belongs to Anthropic (not licensed for reuse).
- `mcp-for-blender` — lets an agent drive Blender (modelling/rendering higher-detail assets). A tool, not a style. MIT.
- `librosa` — audio analysis, installed in the audio venv and used by `es analyze` / `es beats` (tempo, beats, onsets, pitch, pauses). A tool, not a style: every audio measurement goes through it or the sfx meters (docs/guide/TOOLS.md). ISC.
- `humanizer` — the humanizer skill (26 AI-writing patterns). Not a style: it's the narration humanizer pass (docs/guide/NARRATION.md §3a). MIT.
- `three.js` — the 3D library itself (we already use it via npm); the repo adds examples, shaders, addons and sample assets as reference. MIT.

## 4. claude-animation-skills — 10 reel styles (`vendor/claude-animation-skills`, MIT)
![The 10 ported styles, one demo frame each](styles/reel-styles.jpg)

Made for 9:16 reels (1080×1920, 30 fps) upstream; our ports work at 16:9 and 9:16. Quick styles are one ~4 s scene from a JSON spec (GSAP/three.js + HyperFrames); the two engines make whole explainer reels. Demos: novitckii.com/resources/animation-skills and /animation-styles.
| Style | Look | Engine | Port status |
|---|---|---|---|
| `zach-d-films` (alias `zach-3d-films`) → our **3D cartoon short** | 3D cartoon "what if" explainer: blue studio sky, cartoon people with big faces, props, slow-mo impacts, sparks, red force ripple, 1–3 word captions | three.js engine | 🟡 `cartoon-3d.md` · `Style-Films3D` |
| `stick-figure` | Bright cartoon world, stick people with big expressive faces, whip transitions, 1–2 word captions, code-made music/SFX | canvas engine | 🟡 `stick-figure.md` · `Style-Stick` |
| `kurzgesagt` → our **flat space** | Flat-vector space: navy-purple sky, twinkling stars, flat planets with dark crescent + glow, bright rounded tags | GSAP quick | 🟡 `flat-space.md` · `Style-FlatSpace` |
| `low-poly` | PS1-era low-poly 3D: chunky pixels, wobbly vertices, dithering, small yellow captions | three.js quick | 🟡 `low-poly.md` · `Style-LowPoly` |
| `minecraft` → our **voxel build** | Blocky voxel world built block by block, code-drawn textures, windows light up | three.js quick | 🟡 `voxel-build.md` · `Style-Voxel` |
| `breakdown` | 3D exploded view: an object comes apart layer by layer, leader lines + labels on every part | three.js quick | 🟡 `breakdown.md` · `Style-Breakdown` (great fit for hardware teardowns) |
| `map-route` | White 3D city, a route draws itself, camera follows, pin drop, ETA countdown, destination card | three.js quick | 🟡 `map-route.md` · `Style-MapRoute` |
| `graph` | Minimal line graph drawing itself, one big number counts up with the tip; black on white or inverse | GSAP quick | 🟡 `graph.md` · `Style-Graph` (+ `-Reel`) |
| `minimalistic-graphics` | Black-and-white hairline steps, one white dot hops up, quiet line of text | GSAP quick | 🟡 `minimalistic-graphics.md` · `Style-Minimal` |
| `dan-koe` → our **line-tree** | Black-and-white line art: a dot grows into a branching hairline tree, tips light up | GSAP quick | 🟡 `line-tree.md` · `Style-LineTree` |
Note: "Kurzgesagt", "Zach D. Films", "Dan Koe" and "Minecraft" describe a look/format only; our videos never use their names, logos or characters, and our code uses the neutral names (flat space, 3D cartoon short, line-tree, voxel build); docs show the real name beside ours (cheat sheet above). The user may ask for them by either name.
Ported 2026-11-26 as frame-driven Remotion modules (no GSAP/HyperFrames, no headless-browser WebGL wait): they work at 16:9 and 9:16, render in chunks and resume, and share the kit's narration timeline, SFX, music and render tools. What we kept / changed per style: `docs/guide/styles/<name>.md`.

## How to port a style (checklist)
1. Read its spec (STYLE.md / guide) fully; note palette, materials, type, motion grammar, sound.
2. Build the smallest reusable pieces in `kit/src/styles/<slug>/` (stage/lighting/post, materials, type component, transitions).
3. Write `docs/guide/styles/<slug>.md` (our version of the spec).
4. Make a 5-second style test → user approval → add to the table above + CATALOG + LESSONS (anything learned).
