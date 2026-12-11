# docs/ · index

Agents: [AGENTS.md](../AGENTS.md) is the one page to start from; open these only for the task at hand, and only the
section you need. Humans: start at [README.md](../README.md).

## guide/ · how to make videos
| doc | read it when |
|---|---|
| [WORKFLOW](guide/WORKFLOW.md) | planning anything: the checkpoints, previews, what needs the user's approval |
| [CRAFT](guide/CRAFT.md) | structuring a video: hooks, beat sheet, pacing, shots, delivery rules |
| [NARRATION](guide/NARRATION.md) | writing a script that sounds human (read it whole) |
| [STYLES](guide/STYLES.md), [styles/](guide/styles/) | choosing and executing a look (flat space is the standard) |
| [TOOLS](guide/TOOLS.md) | **the tool plan**: which tool makes which part of a video (three.js, Remotion, Manim, Spark, shaders, librosa) and the licence gates |
| [MODELS](guide/MODELS.md) | **which model for which step** (top / mid / small tiers, Claude models, the helper agents) |
| [EFFECTS](guide/EFFECTS.md) | light, GPU effects, transitions, motion blur |
| [SOUND](guide/SOUND.md) | sound library, ambience beds, automatic foley, mixing |
| [VOICE-DESIGN](guide/VOICE-DESIGN.md) | design the narration voice with the user: `es voice-lab` interview, every knob, previews with settings cards |
| [SFX-TOOLKIT](guide/SFX-TOOLKIT.md) | make your own sound effects: `es sfx` presets, recipes, measure, look, motion pack |
| [ONBOARDING](guide/ONBOARDING.md) | first use on a machine |
| [motion-ad GUIDE](../addons/motion-ad/GUIDE.md) | a short ad for a business (its own engine; storyboard first) |
| [manim GUIDE](../addons/manim/GUIDE.md) | maths that moves: Manim clips timed to the narration, composited into the scene |

## reference/ · look things up (grep, don't read whole)
| doc | what's in it |
|---|---|
| [CATALOG](reference/CATALOG.md) | every component, pack piece and tool with a one-line purpose (`es find <name>` searches it) |
| [API](reference/API.md) | every export with its signature (generated) |
| [SFX-CATALOG](reference/SFX-CATALOG.md) | every sound name by category (generated) |
| [EFFECTS-CATALOG](reference/EFFECTS-CATALOG.md) | every GPU effect and its parameters (generated) |
| [templates/](reference/templates/) | **project brief** (the questionnaire before any plan), style brief, concept inventory, script template |

## maintain/ · changing the framework
| doc | what's in it |
|---|---|
| [PHILOSOPHY](maintain/PHILOSOPHY.md) | **read before changing the framework**: never worse on quality, speed, security or usage; scripts over context; real tests (`es test-guard`) |
| [ENGINEERING](maintain/ENGINEERING.md) | how framework code must be written (determinism, performance, media, tools) |
| [MAINTAINING](maintain/MAINTAINING.md) | versions, updates, releases, conflicts, the end-of-round routine |
| [INVARIANTS](maintain/INVARIANTS.md) | what must always hold (chunks, timeline, jobs, audio, captions), each proved or with its counterexample; the property tests |
| [LESSONS](maintain/LESSONS.md) | what went wrong before and why (grep the symptom first) |
| [CHANGELOG](maintain/CHANGELOG.md), [changes/](maintain/changes/) | what changed, per version; unreleased fragments |
| [audits/](maintain/audits/) | the full audits, with what was measured |
