# Low-poly PS1 look

**Looks like:** PS1-era games (reference for us only; never on screen or in code names).

**Look.** Rendered at 1/3 resolution with a nearest-neighbour upscale, vertices snapped to the pixel grid (wobble), 15-bit Bayer dither, flat-shaded Lambert, 16–64 px code-drawn textures, warm brown fog, small yellow captions with a thin black outline.

**Use it for.** True, slightly strange history moments: the first web server's "do not power down" note, the first email, a lonely server room at night.

**Kit API.** `<LowPolyStage shot pixel fog ambient overlay>`, `lowPolyMaterials(res)` → `lam()` / `basic()`, `ps1(material, res)`, `pixelTex(w, h, draw)`, `useLowPolyRes(pixel)`, `<LowPolyCaption text opacity/>` — `kit/src/three/lowPoly.tsx`. The shot needs `{ near: 0.08, far: 80 }` (scene in metres).

**Demo.** Showcase composition `Style-LowPoly` — the first web server, one computer with a note.

**Rules.** Lowercase captions, no full stops. Wide lens close to the subject. Named for the look of "low poly shorts" videos; not affiliated.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/low-poly` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
