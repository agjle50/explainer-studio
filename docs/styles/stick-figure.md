# Stick-figure explainer

**Look.** Bright saturated cartoon world on a 2D canvas: thick ink outlines (#221c22), stick people with big white heads and expressive faces (8 eye kinds, 7 mouths), parallax camera drift, whip-pan cuts with motion blur, comic bursts and puffs, 1–2 word lowercase Poppins captions, grain + vignette.

**Use it for.** Fast, playful shorts (a packet's trip, why Wi-Fi drops, who invented ping).

**Kit API.** `<StickCanvas draw={(ctx, t) => …} design/>` + the vendored library as `S.*` (`drawStick`, `applyCam`, `drawSky`, `drawCloud`, `drawSea`, `drawCrate`, `drawBarrel`, `drawShip`, `drawLantern`, `burst`, `puff`, `star5`, `sweat`, `text`, `kf`, `shake`, `PAL`, `POSE`) with typed `StickOpts`, `Face`, `Cam`; `walkLegs`, `walkArms` — `kit/src/styles/stick/`. Edit with the shorts toolkit: `ShotList` (whip), `ChunkCaption`, `chunkWords`, `Grade2D`, `DipToBlack` — `kit/src/shorts.tsx`.

**Demo.** Showcase composition `Style-Stick` — a packet thrown to the router, then three packets take three roads.

**Rules.** About 10–12 setups per 40 s, most 2–4 s. Keep faces out of the caption band (~70–80% down). `hat: "none"` unless you want the pirate bandana. Captions lowercase, no punctuation.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/stick-figure` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
