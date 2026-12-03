# Effects toolkit (the "after effects" layer)

Everything the studio can use to light, texture, grade and transition a shot, what each piece is for, which suit the
flat style, and what they cost to render. The full parameter list of every GPU effect is generated:
`docs/reference/EFFECTS-CATALOG.md` (`node tools/build/fx-catalog.mjs`). Code signatures: `docs/reference/API.md`.

There are three layers, cheapest first. Reach for the lowest layer that gives the look.

| layer | what it is | where | cost |
|---|---|---|---|
| 1. SVG light and texture | soft light, caustics, particles, haze, grain, vignette, procedural props | `kit/src/styles/flatFx.tsx`, `flatProcedural.tsx` | see "Render cost" |
| 2. GPU effects | 90 WebGPU effects over a whole shot or one element (bloom, film grain, lens blur, weather, light leaks…) | `@remotion/effects` via `FxLayer` (`kit/src/fx.tsx`) | see "Render cost" |
| 3. Transitions and motion | 22 scene transitions, motion blur, light trails | `@remotion/transitions`, `@remotion/motion-blur` | per use |

## Rules (apply to every style; flat-space.md repeats the flat-specific ones)
- **Light is never a flat shape.** Any light (sun shafts, lamps, screens, signal glow) has a soft edge, a falloff
  (bright at the source, fading with distance), some motion (drift, breathing, flicker) and variation (no two rays or
  pools alike). It also lights what it touches: a pool where rays land, a glow on the wall behind a lamp, dust lit
  inside a beam. A single flat translucent polygon is not light. Use `GodRays`, `LightPool`, `Caustics`, `Haze`.
- **Variation is generated, not picked from presets.** Repeated things get a `seed` and are drawn by a generator, so
  every one is genuinely different (outline, proportions, facets, colour shade). A 3–4 preset `variant` set is the
  fallback only for things with no generator yet. Generators so far: `ProcRock`, `Pebbles`, `rockPath` (any blob).
- **Underground means small stones.** Soil cross-sections get many tiny varied pebbles per layer (`Pebbles`, clipped
  to the land), not a few big rocks. Big rocks belong on surfaces (seabed, hills).
- **Effects serve the story.** Grade and texture whole shots quietly; strong effects (glitch, light leak, shine sweep,
  lightning) are accents of a few frames tied to a beat in the narration.
- **Tune, never ship defaults.** Many package defaults are much too strong for a flat look (the light leak covers the
  whole frame, halftone is red, chromatic aberration amount 8 smears text). Start from the presets below.
- **Text stays readable.** Distortion, blur and aberration never cover labels: put labels outside the `FxLayer`
  or keep the amounts tiny.
- **Deterministic.** Anything that moves takes `t = frame / fps` (or `f`) from the scene, never wall time. Weather
  effects need `time` passed in, or they freeze.

## Layer 1: SVG light, texture and procedural props (flat style)
All take `t` in seconds and a `seed`; all are bounded to the region you give them.

| piece | use it for | notes |
|---|---|---|
| `GodRays` | sun shafts under water, light through windows, fog | halo + core + fibres per ray, each ray different; `floorY` adds lit pools where rays land; `dust` lights particles inside the beams |
| `Caustics` | the moving light web under water and on a seabed | two noise layers sliding against each other; `fade` (default) fades with depth; open water ≤ 0.04 (0.1 was "too much" in review), ~0.1 on a seabed; default 0.06 |
| `Motes` | plankton, dust, sparkles, snow in a region | each mote its own size, path and twinkle; fades at the region edges |
| `LightPool` | lamps, windows, screens, a glow on a wall | soft radial falloff, optional flicker |
| `Haze` | depth fog bands | |
| `Grain`, `Vignette` | cheap whole-frame film texture and darker corners | HTML overlays (no GPU) |
| `Bloom` | a glow around one hero element | blurred copy, screen blend; small elements only |
| `Graded` | colour grade of a shot | CSS filter |
| `ProcRock` | a single rock | own outline, light face, shadow side, highlight, crack, speckles; light always from the upper left |
| `Pebbles` | gravel, soil stones, a path; keep it sparse (~20–50 per soil layer across a wide scene) | many small stones, never overlapping, sizes skew small; `resting` = flat side down on a surface; `clip` keeps them inside a shape; `depthFade` darkens deeper ones |
| `rockPath` | the outline maths for any irregular blob | bushes, islands, clouds |
| `shadeHex`, `mixHex` | colour helpers for generated variation | |
| `organic`, `organic3` | smooth seeded noise for any custom motion | wraps `@remotion/noise` |

Review sheet: showcase comp `LightRocksTest` (`mode` prop: 0 no light, 1 SVG light, 2 SVG light + GPU looks).

## Layer 2: GPU effects (`@remotion/effects`, 90 effects)
Wrap a shot (or part of one) in `FxLayer`:

```tsx
import { FxLayer, looks, accents, weather } from "@kit";
<FxLayer effects={[...looks.filmic(f), ...looks.dreamy()]}>{shot}</FxLayer>
```

`FxLayer` is `HtmlInCanvas` sized to the video. It needs HTML-in-canvas and WebGPU, which Remotion's bundled Chrome 158
switches on by itself. Verified on this machine (FxTest comp, 2026-11-27): glow, lightLeak, chromaticAberration,
lensBlur, filmBurn, snowFall, rainFall, halftone, vignette, lightning, shine, scanlines. The Remotion Studio preview
needs a Chrome that supports it too (149+ with the flag); renders always work.

**Tuned presets** (`kit/src/fx.tsx`):

| preset | what | when |
|---|---|---|
| `looks.filmic(f)` | soft vignette (0.32) + fine animated grain (0.045) | default polish for any finished shot |
| `looks.dreamy()` | gentle bloom on bright things (threshold 0.62) | night scenes with lamps, screens, signal glow |
| `looks.neon()` | stronger bloom | space, data, glowing UI |
| `looks.underwater(t)` | slow, small turbulent wobble | under-water shots without labels inside the layer |
| `looks.glitch(amount)` | chromatic aberration | a few frames on an error or fault beat |
| `accents.shineSweep(p)` | light sweep across the frame, p 0→1 | reveals, "aha" moments |
| `accents.leak(p, seed, hue)` | light leak, p 0→1 over ~1 s | scene changes, warm memories |
| `accents.trail(dir, dist)` | streaks behind bright moving things | signals, packets, comets |
| `weather.rain(t)`, `weather.snow(t)` | precipitation driven by scene time | storms, mood |

**The rest of the 90, by family** (parameters: `EFFECTS-CATALOG.md`):
- *Light and glow:* glow, shine, lightLeak, lightTrail, lightning, starburst, rings, longShadows, dropShadow, bevelAlpha, emboss.
- *Film, lens and texture:* noise, whiteNoise, speckle, filmBurn, vignette, lensBlur, blur, regionBlur, zoomBlur,
  linearProgressiveBlur, radialProgressiveBlur, chromaticAberration, scanlines, tvSignalOff, halftone,
  halftoneLinearGradient, paper, burlap, flannel, roughenEdges.
- *Colour and grade:* colorCorrection, curves, levels, lut, exposure, brightness, contrast, saturation, vibrance, hue,
  tint, duotone, whiteBalance, shadowsHighlights, grayscale, invert, thermalVision, colorKey, linearGradient,
  linearGradientTint.
- *Distortion and warp:* turbulentDisplace, noiseDisplacement, wave, waves, barrelDistortion, fisheye, magnify,
  sphere, cylinder, cornerPin, skew, scale, xyTranslate, mirror, shrinkwrap, liquidContours, tear, shatter.
- *Wipes and reveals (as effects):* irisWipe, radialWipe, venetianBlinds, pageTurn, pixelDissolve, pixelate,
  linearProgressivePixelate, radialProgressivePixelate, evolve.
- *Patterns and generators:* fractalNoise, checkerboard, gridlines, dotGrid, lines, contourLines, pattern, tile,
  zigzag, outline.
- *Weather:* rainFall, snowFall.

## Layer 3: transitions and motion
- **Transitions** (`@remotion/transitions`, with `TransitionSeries` and `linearTiming` / `springTiming`):
  blur-slide, book-flip, clock-wipe, cross-zoom, crosswarp, cube, dissolve, dreamy-zoom, fade, film-burn, flip, iris,
  linear-blur, none, push-cut, ripple, slide, swap, three-dimensional-scene, wipe, zoom-blur, zoom-in-out.
  Flat style: prefer fade, slide, wipe, iris and the kit's camera zoom-throughs (`ZoomThrough`); keep cube, book-flip
  and crosswarp for a deliberate gag.
- **Motion blur** (`@remotion/motion-blur`): `CameraMotionBlur` (shutterAngle, samples) for fast camera moves;
  `Trail` (layers, lagInFrames, trailOpacity) for a streak behind one moving thing. Each sample re-renders the
  children, so cost scales with `samples`: use on short fast moments only.
- **Other installed helpers:** `@remotion/noise` (organic motion), `@remotion/paths` (draw-on, path length, points on
  a path), `@remotion/shapes` (stars, polygons, pies), `@remotion/animation-utils`, `@remotion/layout-utils` (fit text),
  `@remotion/rounded-text-box`, `@remotion/lottie` (play Lottie JSON animations), `@remotion/gif`,
  `@remotion/svg-3d-engine` (extrude flat SVG into simple 3D), `@remotion/starburst` and `@remotion/light-leaks` (old
  components; use the `starburst()` / `lightLeak()` effects instead).

## Render cost (this machine)
Measured on `LightRocksTest`, 96 frames at 1920×1080, while the long voicing batch was also using the CPU, so the
absolute numbers are pessimistic; compare the rows with each other.

| setup | 96 frames | per frame | vs none |
|---|---|---|---|
| no light effects (props, pebbles, seaweed only) | 45 s | 0.47 s | — |
| + SVG light (`Caustics` ×2, `GodRays` with dust and floor pools, `Motes`) | 51 s | 0.53 s | +13 % |
| + GPU looks over the whole frame (`looks.filmic` + `looks.dreamy` in `FxLayer`) | 64 s | 0.67 s | +42 % |

So the SVG light is cheap enough to use everywhere it belongs; the whole-frame GPU pass costs about a third more
render time and slightly lowers contrast (the grain lifts the darks), so it is a per-project choice (style brief §9),
not a default. For a 20-minute video at 24 fps (28,800 frames) the GPU pass adds roughly 1–1.5 hours at this rate.

## Installed packages and licences
All pinned to the project's Remotion version (4.0.547) in both studios and listed as kit peer dependencies.
- MIT: noise, paths, motion-blur, shapes, animation-utils, layout-utils, rounded-text-box.
- Remotion licence (free for individuals and small teams; check `remotion.dev/license` before any company use):
  transitions, light-leaks, lottie, starburst, effects, svg-3d-engine, gif.
- Not installed: `@remotion/skia` (pulls in the large Skia/CanvasKit engine, nothing here needs it yet) and
  `@remotion/rive` (needs the Rive runtime and .riv assets). Shader libraries: lygia is installed for **non-commercial projects only**
  (Prosperity License 3.0; `es new --non-commercial`, kit `ShaderPlane`, the loader refuses it elsewhere);
  gl-transitions was not taken (MIT, but works on images only, covered by `@remotion/transitions`).
- Also installed (2026-12-03): `@react-three/postprocessing` (MIT, kit `Effects`), `n8ao` (ISC, PostFX `ao`),
  `@sparkjsdev/spark` (MIT, kit `Splats`). Which to use when: docs/guide/TOOLS.md.
