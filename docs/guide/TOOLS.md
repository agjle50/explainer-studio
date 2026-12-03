# Tools: the best tool for each part of a video

The rule ([PHILOSOPHY](../maintain/PHILOSOPHY.md) §1b): every part of a video is made with the tool that gives the
best result for it, and a video uses only the tools it needs. Quality comes first; among tools of equal quality,
pick the one already in the video, the faster one, the lighter one.

## The tool plan (after the brief, before building)
When the project brief (`docs/reference/templates/project-brief.md`) and the style brief are answered, send the user
the tool plan in one short message and wait for a yes. Nothing is built before it.

```
Tool plan for "How Wi-Fi works" (V01, 12 min, flat space, detailed)
| part                         | tool                                 | why                                        |
| radio waves around a house   | three.js (Stage3D + PostFX, AO on)    | real 3D depth and light                    |
| packet diagrams, labels      | Remotion (kit flat components)        | crisp 2D, cue-timed to the narration       |
| the signal-strength formula  | Manim, transparent clip over the scene | the equation transforms step by step      |
| music under the intro        | composer + es beats (librosa)         | cuts land on the beat                      |
| voice                        | <the user's choice: local or ElevenLabs> |                                         |
Not used: Spark (no scans), lygia (commercial project), Effects (PostFX covers the look).
Cost: about 40 min of render on this machine; Manim adds about 2 min of pre-render.
```
Record the approved plan in the project's STATUS.md ("Tool plan"). A later change of tool is told to the user first.
If the brief leaves a part unclear (is it 2D or 3D? does the maths move?), ask; never guess (PHILOSOPHY "ask, never
guess").

## Pick by job
| the part is… | best tool | why | use instead when… |
|---|---|---|---|
| a 3D world, object, machine, camera move | **three.js through R3F**: `Stage3D` + `PostFX` (kit), packs | real depth, light, materials; deterministic per frame | the shot is flat by design (then Remotion) |
| 2D motion graphics: diagrams, labels, UI, charts, captions, title cards | **Remotion** with the kit's flat components | crisp vector, cue-timed (`useScene().at()`), cheapest to render | the shot needs real 3D light or depth |
| an equation shown on screen (static, or appearing) | **Remotion `Formula`** (KaTeX, kit `flatInfo.tsx`) | no extra tool, renders inside the scene | the maths itself moves (next row) |
| maths that moves: a derivation transforming, a proof drawn step by step, a graph plotted, a transform, a vector field | **Manim** (`addons/manim`, `es manim`), a transparent clip in the scene | the best tool for animated maths; LaTeX-exact | a static formula (Formula) or a 3D surface the camera flies round (three.js) |
| a real place or object scanned (photoreal) | **Spark splats** (kit `Splats`, a `.spz`/`.ply` scan) | photoreal at real-time cost | modelled 3D looks better for the style (most stylised looks) |
| a volume: galaxy, nebula, smoke cloud, dust | **Spark procedural splats** (`galaxySplats`, `cloudSplats`) | soft volumes particles can't fake | a flat style (2D particles in Remotion) |
| a procedural backdrop or texture: noise, gradients, plasma, patterns | **ShaderPlane** with your own GLSL; **lygia** functions only in a non-commercial project | one GPU pass, any resolution | a still texture or the style's own backdrop is enough |
| post: bloom, depth of field, ambient occlusion, grain, tone, vignette | **PostFX** (inside Stage3D; `ao` for contact shadows) | the approved studio look | an effect PostFX lacks (glitch, chromatic aberration, outline, god rays, LUT): **Effects** in a bare ThreeCanvas, never both |
| a short business ad (8–20 s) | **motion-ad add-on** (`es ad-new`) | its own engine and rules for ads | a narrated explainer (the main pipeline) |
| a high-detail 3D asset to model | **Blender** through the Blender MCP (`es setup --blender`) | modelling tools three.js lacks | the kit or a pack already has it |
| voice | the user's choice per video: a local engine (Kokoro, Chatterbox, Qwen3, VoxCPM) or ElevenLabs (priced first) | ask every video ([SOUND](SOUND.md#which-voice-for-this-video)) | — |
| music | the composer (`audio/music.py`) or a library bed | original, licence-free | — |
| sound effects | the library (`assets/sfx`) or `es sfx make` | — | — |
| **any audio measurement** | **librosa** (`es analyze beats\|voice\|sfx`, `es beats`) and the meters in `es sfx measure` (loudness, peak, brightness) | the agent can't hear: one way to turn sound into numbers | never by ear-guessing, never a second home-made analysis |
| music sync (cuts and accents on the beat) | `es beats music.wav` → `beatPulse` / `snapToBeat` (kit `beats.ts`) | frame-exact, deterministic | — |

## Keep usage down without losing quality
- One canvas per shot; one 3D engine per shot. Don't mix Manim, splats and 3D in one shot unless the story needs all three.
- Pre-render what doesn't change: a Manim clip is rendered once (draft with `--draft` first, final at the video's
  size) and composited; re-render it only when its scene changes.
- Budget splat counts (start at 20 000 for a procedural volume; scans: decimate before use) and AO quality ("High"
  only on hero shots).
- A new tool for one shot needs a reason the user accepted in the tool plan.

## Licence gates
| tool | licence | the gate |
|---|---|---|
| lygia | Prosperity 3.0: free for non-commercial use only | the brief's commercial answer; `es new --non-commercial` installs it and the shader loader refuses it otherwise |
| ElevenLabs audio on a free plan | non-commercial, credit ElevenLabs | the brief's commercial answer: a commercial video uses a local voice or a paid plan |
| Manim, Spark, react-postprocessing, n8ao, librosa | MIT / ISC | none (logged in `assets/SOURCES.md`) |
| TinyTeX (Manim's LaTeX) | GPL-2 / TeX Live licences | a tool, not shipped in videos |
