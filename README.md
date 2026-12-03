# Explainer Studio

A framework for making narrated, animated explainer videos and whole video courses **with an AI agent** (Claude,
Codex, Cursor, Gemini, Copilot, DeepSeek… any agent that reads [`AGENTS.md`](AGENTS.md)): flat motion graphics in the
style of the big science channels (the standard look), semi-realistic 3D hardware, or any of eleven ready styles.
Everything is built in code with **Remotion + three.js** (plus **Manim** for maths that moves, Gaussian splats for
scans and volumes), every sound measured with **librosa**, narrated locally (**Kokoro**, or **Chatterbox** for a natural
human voice), scored with an original procedural composer, and finished with a sound library, ambience beds and
automatic foley. It all runs on your own computer.

![The flat scene kit](docs/guide/styles/flat-kit-sheet.png)

![Light and procedural props](docs/guide/styles/flat-light-sheet.png)

## Find your way around

| you want to… | go to |
|---|---|
| use it (human) | this page, then [docs/INDEX.md](docs/INDEX.md) |
| use it (AI agent) | [AGENTS.md](AGENTS.md): the one operating manual |
| run something | `es help` (every command by stage) · [tools/README.md](tools/README.md) |
| learn how a video gets made | [docs/guide/WORKFLOW.md](docs/guide/WORKFLOW.md) |
| find a component, sound or effect | `es find <name>` · [docs/reference/CATALOG.md](docs/reference/CATALOG.md) |
| see which tool makes which part of a video | [docs/guide/TOOLS.md](docs/guide/TOOLS.md) |
| make a short ad for a business | [addons/motion-ad/README.md](addons/motion-ad/README.md) |
| make a maths explainer | [addons/manim/GUIDE.md](addons/manim/GUIDE.md) |
| change the framework | [docs/maintain/PHILOSOPHY.md](docs/maintain/PHILOSOPHY.md) (first) · [docs/maintain/ENGINEERING.md](docs/maintain/ENGINEERING.md) · [docs/maintain/MAINTAINING.md](docs/maintain/MAINTAINING.md) |

```
explainer-studio/
  AGENTS.md        the operating manual every agent starts from
  es.mjs  es.cmd   the one command (node es.mjs <command>; `es install` puts `es` on your PATH)
  kit/             core, topic-agnostic Remotion code ("@kit")                  → kit/README.md
  packs/           topic libraries ("@pack/networking", common, characters)    → packs/README.md
  audio/           narration, word timing, music, sound effects (Python)      → audio/README.md
  assets/          sound library, music, textures, fonts, HDRIs (+ SOURCES.md)
  tools/           the scripts behind es, by stage: setup · write · voice · build · look · render · publish · maintain
  docs/            guide/ (how to make videos) · reference/ (catalogs, templates) · maintain/ (engineering, lessons, changelog)
  addons/          self-contained styles with their own engine: motion-ad (short brand / app / product ads)
  showcase/studio/ every style and kit piece as a demo composition            → showcase/README.md
  skill/           the Claude Code entry point (points to AGENTS.md)
  local/           your own rules and taste (never pushed; template in local.example/)
```

## Quick start

**Easiest: let your agent do it.** Ask it to *"install Explainer Studio from https://github.com/agjle50/explainer-studio"*.
It asks where you want it, clones it, checks your machine, offers to install anything missing and walks you through the
rest (including where your video projects should live).

**By hand.** Requirements: **Node 20+**, **git**, **ffmpeg** and **Python** on PATH (`node es.mjs doctor` lists
what's missing, `--install` installs it). Tested on Windows 10 with integrated graphics (Ryzen 5 3500U, 8 GB); macOS
and Linux are supported by the tools. Pick a short folder that isn't cloud-synced:

```powershell
git clone https://github.com/agjle50/explainer-studio.git <your folder>
cd <your folder>
node es.mjs setup --no-vendor          # audio env (locked), voice models (sha256-checked), ambience beds, the skill, the jobs pane, `es` on PATH
npm ci --prefix showcase/studio        # the showcase studio (every style as a demo)
node es.mjs config --projects "<a folder for your video projects>"
```

Then ask your agent for a video ("make me an explainer about how Wi-Fi works"). The first time it runs the onboarding
([docs/guide/ONBOARDING.md](docs/guide/ONBOARDING.md)): checks your machine, explains what it can do and what it needs
from you, and asks the starting questions.

Optional: `es setup --engine chatterbox` (natural voice, ~4 GB), `es setup` without `--no-vendor` (reference
toolkits, ~1.3 GB), `--blender` (Blender MCP). Measure the machine once for render settings:
`es benchmark --project showcase/studio --comp Style-Breakdown --frames 40-87`.

## How a video gets made

Plan → look & sound (style brief, style frames) → script (human narration, fact-checked) → voice → animatic → build
scenes → previews on your phone → final render + delivery QA → upload kit. At each checkpoint the agent shows options
and waits for your approval. Details: [docs/guide/WORKFLOW.md](docs/guide/WORKFLOW.md).

## Staying up to date

Improvements made while you work are live for all your projects at once (projects point at the framework, they don't
copy it). Other people's improvements: `es update` (safe fast-forward pull, re-runs only the setup steps that changed,
runs the checks, shows what's new); `es doctor` tells you when updates are waiting. Details:
[docs/maintain/MAINTAINING.md](docs/maintain/MAINTAINING.md).

## Quality gates

```powershell
es audit                         # full every time: security, tests real, renders, performance, usage, updates: one line each
es check                         # typecheck, unit tests, formatting, docs links, version pins, Python lint
es smoke                         # renders first/middle/last frame of every composition
es qa output/V01.mp4             # delivery: codec, loudness −14 LUFS, true peak, flashes (WCAG 2.3.1)
es script-lint scripts/V01.md    # story, ear, TTS and sounds-human checks before voicing
```

`check` runs in GitHub Actions on every push; `es render --final` runs `qa` automatically.

## Efficient by design

Renders, voicing and sound run locally and cost no AI usage. What costs usage is the agent reading and looking, so
scripts do that work: `es next` (where a project stands), `es cues` (a scene's timing), `es find` (a component's props),
`es lint-scene` (cue typos without rendering), `es audit` (the whole health check). Every command prints a brief summary
and saves its full log; docs are opened by section; stills come as small contact sheets; bundles, render chunks and
audio are reused when nothing changed. Start each big step in a fresh session and batch your feedback.

## Security

Local toolchain, no server, no accounts or secrets. Downloads are HTTPS + SHA-256 pinned, the Chatterbox model is
revision + hash pinned, dependencies are locked and audited (`es audit`: npm + pip, 0 known vulnerabilities; security
pins for transitive dependencies in `kit/package.json`), tools never pass user input through a shell, CI runs with
read-only permissions and commit-pinned actions. Details: [SECURITY.md](SECURITY.md).

## Licensing

Framework code and generated assets (house sounds, ambience beds, music cues): **MIT** ([LICENSE](LICENSE)). Third-party
material keeps its own licence (full list in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `assets/SOURCES.md`):
- **Remotion** is free for individuals and companies of up to 3 people; larger companies need a Remotion company
  licence (remotion.dev/license). The same applies to the Remotion-licensed packages (effects, transitions, lottie…).
- Sound library: Kenney (CC0). Icons: Lucide (ISC). Formulas: KaTeX (MIT). Code highlighting: Shiki (MIT).
- Kokoro model: Apache-2.0. Chatterbox: MIT. Earth textures: NASA (public domain). HDRIs: Poly Haven (CC0).
  Fonts: SIL OFL.
- Ported styles from claude-animation-skills: MIT (notice kept). lemo-opuscar's style prompts: CC BY-NC 4.0. The
  Clawd character in ClaudeAnimationBase belongs to Anthropic and is not licensed.
