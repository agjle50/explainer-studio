# kit/ · core code (`@kit`)

Topic-agnostic Remotion building blocks every project imports as `@kit` (wired by `kit/remotion-kit.cjs` and the
project's tsconfig). Find a piece with `es find <name>`; the full list is [docs/reference/CATALOG.md](../docs/reference/CATALOG.md),
signatures in [docs/reference/API.md](../docs/reference/API.md), the look at a glance in
`docs/guide/styles/flat-kit-sheet.png`.

| file / folder | what's in it |
|---|---|
| `src/timeline.tsx` | the narration-driven timeline: `makeTimeline`, `NarratedVideo`, `useScene` (cue by sentence or word) |
| `src/styles/` | the flat scene kit (earth, scenery, people, props, light, charts, icons, formulas, code, shot recipes) and the ported styles |
| `src/three/` | 3D: Stage3D, lighting, shots, PostFX (with N8AO), materials, procedural textures, map city, voxel, low-poly, splat shapes. Imported by path (heavy, optional libraries): `@kit/three/Effects` (react-postprocessing), `@kit/three/Splats` (Spark), `@kit/three/ShaderPlane` (GLSL) |
| `glsl-loader.cjs` | shader files as strings with `#include` inlined; lygia only in a non-commercial project |
| `src/beats.ts` | music sync from `es beats`: `beatPulse`, `snapToBeat` |
| `src/audio.tsx`, `src/foley.tsx`, `src/sfxLibrary.ts` | sound effects, ambience beds, music ducking, automatic foley, the 538-sound library (generated) |
| `src/fx.tsx` | 90 GPU effects with flat-style presets, transitions, motion blur |
| `src/overlay/`, `src/shorts.tsx`, `src/anim.ts`, `src/fonts.ts`, `src/theme.ts` | overlays, Shorts toolkit, easing helpers, fonts, theme |
| `tests/` | unit tests (`es test`) |
| `package.json` | the versions the kit is tested with + security pins (`overrides`); `es new` installs exactly these |

Rules for code here: [docs/maintain/ENGINEERING.md](../docs/maintain/ENGINEERING.md) (deterministic, every frame cheap).
