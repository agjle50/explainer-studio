# Explainer Studio

A framework for making narrated, animated explainer videos and whole video courses **with Claude**: flat motion
graphics in the style of the big science channels (the standard look), semi-realistic 3D hardware, or any of eleven
ready styles. Everything is built in code with **Remotion + three.js**, narrated locally (**Kokoro**, or
**Chatterbox** for a natural human voice), scored with an original procedural composer, and finished with a sound
library, ambience beds and automatic foley. It all runs on your own computer.

It is written to be read by Claude as much as by people. Every session starts from a one-page quick reference, so
nothing is figured out twice, and the framework gets better every time it's used.

![The flat scene kit](docs/styles/flat-kit-sheet.png)

![Light and procedural props](docs/styles/flat-light-sheet.png)

## Quick start

**Easiest: let Claude do it.** In Claude Code, say *"Install Explainer Studio from https://github.com/agjle50/explainer-studio"*. Claude asks
where you want it, clones it there, checks your machine, offers to install anything missing, and walks you through
the rest (including where your video projects should live: inside the framework folder or somewhere else).

**By hand.** Requirements: **Node 20+**, **git**, **ffmpeg** and **Python** on PATH (`node tools/doctor.mjs` lists
what's missing and `--install` installs it). Tested on Windows 10 with integrated graphics (Ryzen 5 3500U, 8 GB);
macOS and Linux paths are supported by the tools. Pick a short folder that isn't cloud-synced:

```powershell
git clone https://github.com/agjle50/explainer-studio.git <your folder>
cd <your folder>
node tools/setup.mjs --no-vendor      # audio env (locked), voice models (sha256-checked), ambience beds, the Claude skill
npm ci --prefix showcase/studio       # the showcase studio (every style as a demo)
node tools/config.mjs --projects inside   # or: --projects "<a folder of your choice>" (where video projects go)
```

Then open Claude Code anywhere and ask for a video ("make me an explainer about how Wi-Fi works"). The first time,
Claude runs the onboarding (`docs/ONBOARDING.md`): it checks your machine (`node tools/doctor.mjs`), offers to install
anything missing, explains what it can do and what it needs from you, and asks the starting questions.

Optional: `node tools/setup.mjs --engine chatterbox` (natural voice, ~4 GB), `node tools/setup.mjs` without
`--no-vendor` (reference toolkits, ~1.3 GB), `--blender` (Blender MCP). Measure the machine once for render settings:
`node tools/benchmark.mjs --project showcase/studio --comp Style-Breakdown --frames 40-87`.

## Staying up to date

Improvements made while you work are live for all your projects at once (projects point at the framework, they
don't copy it). To get other people's improvements: `node tools/update.mjs` (safe fast-forward pull, re-runs only
the setup steps that changed, runs the checks, shows what's new); the doctor tells you when updates are waiting.
Your personal rules and taste live in `local/RULES.md`, which is never pushed (template: `local.example/`).
Details: [`docs/MAINTAINING.md`](docs/MAINTAINING.md).

## How a video gets made

Plan → look & sound (style brief, style frames) → script (human narration, fact-checked) → voice → animatic → build
scenes → previews on your phone → final render + delivery QA → upload kit. At each checkpoint Claude shows options
and waits for your approval. Details: [`docs/WORKFLOW.md`](docs/WORKFLOW.md).

## What's inside

```
explainer-studio/
  kit/src/              core, topic-agnostic code ("@kit")
    styles/             flat scene kit: Earth, scenery, people + characters (poses, actions, expressions, talking),
                        procedural rocks/pebbles, light (god rays, caustics, motes), charts, icons, formulas, code,
                        shot recipes; plus graph, minimal, line-tree, stick-figure styles
    fx.tsx              90 GPU effects (@remotion/effects) with tuned presets; transitions; motion blur
    foley.tsx, audio.tsx  automatic foley, sound effects, ambience beds, music ducking
    three/              Stage3D, lighting, shots, PostFX, materials, procedural textures, map city, voxel, low-poly
    timeline.tsx        narration-driven timeline: cue animations on a sentence or a word
  packs/<topic>/        topic libraries ("@pack/<topic>"): networking (devices, cables, diagrams: bits, packets,
                        layers, sequence, IP), common, characters
  audio/                tts.py (Kokoro / Chatterbox → wav + captions + timing), words.py (word timings + voice
                        check), music.py, sfx.py, ambience.py, sfx_library.py, sound_reel.py
  assets/               sound library (286, CC0), house sounds, music cues, HDRIs, textures, fonts (SOURCES.md)
  tools/                doctor · setup · new-project · scene-stubs · stills · review · preview · animatic · render
                        (chunked, resumable, scene cache) · smoke · qa · visual-qa · chapters · publish · fact-ledger ·
                        script-lint · queue · benchmark · check · test · catalog-gen · fx-catalog · kit-sheet
  showcase/studio/      every style and kit piece as a demo composition
  docs/                 QUICKREF (start here) · ONBOARDING · WORKFLOW · CATALOG · CRAFT · NARRATION · STYLES ·
                        EFFECTS · SOUND · ENGINEERING · LESSONS · CHANGELOG
  skill/SKILL.md        the Claude skill (setup installs it into ~/.claude/skills/explainer-studio)
```

## Quality gates

```powershell
node tools/check.mjs --project showcase/studio   # typecheck, unit tests, formatting, docs links, versions, Python lint
node tools/smoke.mjs --project showcase/studio   # renders first/middle/last frame of every composition
node tools/qa.mjs output/V01.mp4                 # delivery: codec, loudness −14 LUFS, true peak, flashes (WCAG 2.3.1)
node tools/script-lint.mjs scripts/V01.md        # story, ear, TTS and sounds-human checks before voicing
```

`check` runs in GitHub Actions on every push. `render.mjs --final` runs `qa` automatically.

## Efficient by design

Renders, voicing and sound run locally and cost no Claude usage. What costs usage is Claude reading and looking, so:
sessions start from a one-page quick reference and the project's generated `CONTEXT.md`; docs are opened by section;
stills come as small contact sheets; your timestamped notes become exact frames (`tools/review.mjs`); mechanical work
(lint, fact checks, visual QA, smoke tests, upload kit) is done by tools; bundles and render chunks are reused when
nothing changed. Start each big step in a fresh session and batch your feedback.

## Security

Local toolchain, no server, no accounts or secrets. Downloads are HTTPS + SHA-256 pinned, the Chatterbox model is
revision + hash pinned, dependencies are locked and audited (0 known vulnerabilities at release), tools never pass
user input through a shell, CI runs with read-only permissions and commit-pinned actions. Details: [`SECURITY.md`](SECURITY.md).

## Licensing

Framework code and generated assets (house sounds, ambience beds, music cues): **MIT** (`LICENSE`). Third-party
material keeps its own licence (full list in `THIRD_PARTY_NOTICES.md` and `assets/SOURCES.md`):
- **Remotion** is free for individuals and companies of up to 3 people; larger companies need a Remotion company
  licence (remotion.dev/license). The same applies to the Remotion-licensed packages (effects, transitions, lottie…).
- Sound library: Kenney (CC0). Icons: Lucide (ISC). Formulas: KaTeX (MIT). Code highlighting: Shiki (MIT).
- Kokoro model: Apache-2.0. Chatterbox: MIT. Earth textures: NASA (public domain). HDRIs: Poly Haven (CC0).
  Fonts: SIL OFL.
- Ported styles from claude-animation-skills: MIT (notice kept). lemo-opuscar's style prompts: CC BY-NC 4.0. The
  Clawd character in ClaudeAnimationBase belongs to Anthropic and is not licensed.
