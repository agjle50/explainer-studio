# Which model for which step

The rule: **the best model where taste and judgement decide the video, the cheapest one that does the job exactly
everywhere else**, and long logs never in the main conversation. Quality is never traded: a cheaper model only gets
work whose result a tool checks (a lint passes, a render finishes, a cue matches).

## Tiers
| tier | Claude (Claude Code) | price per million tokens (in / out) | for |
|---|---|---|---|
| **top** | Opus 5.5 · Fable 5.2 when a step keeps missing | $4 / $20 · $8 / $40 | taste and judgement: plans, scripts, scene design, visual review, the user's notes, framework code |
| **mid** | Sonnet 5.5 | $2 / $10 | exact, bounded work: small fixes a check confirms, fact checks with sources |
| **small** | Haiku 5.5 | $0.10 / $0.50 | running a command and reporting its result, running checks and listing problems |

Other agent apps map the tiers to their own models (top: their most capable; mid: their everyday model; small: their
fastest).

## Per step (WORKFLOW order)
| step | tier | who does it |
|---|---|---|
| onboarding, project brief, series plan, style brief, tool plan | top | the main conversation |
| concept inventory, script, humanizer pass | top | main |
| fact check of a script | mid | `es-researcher` |
| one check (script-lint, lint-scene, cues, facts, ad-check, ad-lint: 50–600 bytes each, measured) | — | main, directly |
| a batch of checks (every scene of a video, every video of a series) | small | `es-checker` |
| fixing what a check listed (cue phrase, lint warning, typo, pronunciation) | mid | `es-fixer` |
| voice, words, revoice, music, sync, stills, previews, renders, qa, audit, check, test-guard, setup | small | `es-runner` (runs it, waits, reports ✔ ✖ ⚠ and paths) |
| scene building (code), effects, layout | top | main |
| looking at stills and contact sheets, judging the picture | top | main |
| the user's timestamped notes → what to change | top | main |
| publish kit (title, description, chapters) | mid | main, or `es-researcher` for claims |
| framework changes, manual audits | top | main |

## How it works in Claude Code
- **Helper agents** (`skill/agents/`, installed into `~/.claude/agents/` by `es setup`): `es-runner` and
  `es-checker` run on Haiku 5.5, `es-fixer` and `es-researcher` on Sonnet 5.5. The main conversation hands them work
  through the Agent tool (one short brief: the command, the folder, what to report) and gets back a few lines instead
  of a log. Give each the facts it needs; it starts cold.
- **The main conversation** runs on the model the user picks (recommended: Opus 5.5). Claude Code can't switch it by
  itself, and switching mid-conversation forfeits its prompt cache, so don't suggest it per step. `es next` names the
  tier the next step needs; when a whole session will be one routine kind of work (a night of renders, a batch of
  lint fixes), say once at its start that a cheaper model would do, and let the user decide.
- Don't delegate a single short command: the brief costs more than its output (one lint prints 50–600 bytes).
  Delegate what prints a lot, takes long, or repeats over many files.
- Effort: helper agents run at low or medium effort; the main conversation at the user's setting.
