# 3D cartoon short (look and format only; source skills: zach-d-films, alias zach-3d-films)

**Looks like:** Zack D. Films (reference for us only; never on screen or in code names).

**Look.** Bright blue gradient sky studio, shadow-only ground, soft daylight + rim, cartoon people with big faces, props, slow-motion impacts, sparks, glowing streaks, red force ripple, depth of field, light grain, quick whip cuts, 1–3 word captions.

**Use it for.** "What if" / "could X stop Y" shorts: could a router survive a drop, how fast is a packet really, what happens if you unplug the internet.

**Kit API.** `<SkyStudio unit={100}/>` (`kit/src/three/SkyStudio.tsx`) inside `<Stage3D lighting={false} shadows grain tone="aces" dof/>`; people `CartoonHuman` / `makeHuman` + `POSES`, `lerpPose`, `ikArm`; props `pistol`, `gunArm`, `bullet` (flatten morph), `sword`, `shield`, `mace`, `arrow`, `bow` (`update(draw)`), `stand` — `@pack/characters`; FX `Sparks`, `Streak`, `GlowSprite`, `ForceRipple` — `kit/src/three/fx.tsx`; edit with the shorts toolkit.

**Demo.** Showcase composition `Style-Films3D` — a person points, a packet streaks to the router, sparks, whip cut.

**Rules.** Format: hook → misconception → "But" twist → building examples → payoff; dip to black on the twist. Never the channel's name or branding; "the style" means the format.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/zach-d-films` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
