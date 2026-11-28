# How the framework improves over time

The framework is one git repository. Projects don't copy it: they point at it (`@kit`, `@pack/<topic>` through
`kit/remotion-kit.cjs`), so an improvement made while working on any video is live for every project on that machine
at once. Nothing to pull locally.

## The loop
1. **Use it.** While making videos, Claude promotes anything reusable into `kit/` or a pack, writes lessons to
   `docs/LESSONS.md`, logs assets in `assets/SOURCES.md`, and adds CHANGELOG lines (rules in `skill/SKILL.md`).
2. **Close the round.** At a natural milestone, Claude runs `node tools/check.mjs` and `node tools/smoke.mjs` on the
   framework (`showcase/studio`) and on every registered project (`~/.explainer-studio/projects.json`, filled by
   `tools/new-project.mjs`), bumps `VERSION`, and proposes one commit.
3. **Commit and push**: you decide when. Tag releases (`git tag v1.2.0`) so people can see what changed.
4. **Update anywhere else**: `node tools/update.mjs` on another machine or someone else's clone. It refuses when there
   are uncommitted changes or diverged history, pulls fast-forward only, re-runs only the setup steps the update needs
   (audio env, skill, packages, vendor), runs the checks (`--projects` also tests every registered project), and
   prints what's new. `node tools/doctor.mjs` mentions waiting updates at the start of a session.

## Versions
`VERSION` follows semantic versioning: **patch** for fixes, **minor** for new features (new components, tools,
styles), **major** when existing projects need changes (renamed components, changed props, new required setup).
Major changes get a "Breaking:" line in `docs/CHANGELOG.md` saying exactly what a project must change.

## What goes where
| it's… | it goes in |
|---|---|
| reusable code, a technique, a fixed bug, a better default | the framework (kit, packs, docs) |
| one project's decisions (title, script choices, voice for that series) | the project's `STATUS.md` |
| your personal working style and taste | `local/RULES.md` (git-ignored, never pushed; template `local.example/`) |
| secrets, machine profile, generated files | nowhere in git (`.gitignore` covers them) |

## Contributions from other people
They work on a branch of their clone and open a pull request. CI (`.github/workflows/check.yml`) runs the
framework checks on it; the maintainer reviews and merges. Their own taste stays in their `local/`.
