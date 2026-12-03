# Philosophy: how this framework is changed

Read this before changing anything in the framework (code, tools, docs, assets). It is short on purpose. The detail
lives in [ENGINEERING](ENGINEERING.md) (how code is written) and [MAINTAINING](MAINTAINING.md) (releases); this page is
the standard every change is held to, by any agent or person.

## The one rule
**Every change leaves the framework at least as good on every axis: quality, speed, performance, security, efficiency,
usage, real tests and simplicity.** A new feature (a voice tool, a sound kit, a panel) is held to the same bar: it
may add, never degrade.
A change that makes one thing better and quietly makes another worse is not done. If a trade-off is unavoidable, say
so to the user, with numbers, and let them choose.

## The second rule: ask, never guess
**When anything is ambiguous, incomplete or contradicts something else, ask the user; never fill the gap with a
guess.** This holds for agents (a brief with a missing answer, a request that can mean two things, a source that
disagrees with another) and for tools (an input that could mean two things stops with a ✖ naming what is missing; it
never picks a silent default that changes the result). Ask with options and a recommendation, in one short message,
then record the answer (the project's STATUS.md, or the framework doc it belongs in) so it is never asked twice.
A default is fine only when it is written down, shown to the user before it is used, and cheap to change.

## 1. Quality is never traded away
- The video is the product. Pixels, sound and timing are never made worse to save time, money or effort.
- Prefer the result a top motion designer, sound designer and engineer would sign: no "good enough for a demo".
- Measure before claiming: a render, a still, a loudness number, a benchmark. "Should work" is not a result.

## 1b. The best tool for each job, and only the tools the job needs
- Every part of a video is made with the tool that gives the best result for it: three.js (R3F) for 3D, Remotion
  for 2D motion graphics, Manim for animated maths, Spark for photoreal scans, librosa for every audio measurement.
  The full table, and how to pick, is [docs/guide/TOOLS.md](../guide/TOOLS.md).
- Add a tool to a video only when it does something the others can't do as well: each extra tool costs install
  time, render time and things to keep working. Fewer tools at the same quality wins; never lower quality to use
  fewer.
- Before building, tell the user the tool plan (which tool makes which part, and why) and get a yes (TOOLS.md
  "The tool plan"). A licence limits a tool's use (lygia: non-commercial only): the brief's answer decides.

## 2. Scripts do the work, not the AI's context
- Anything repeatable becomes a script behind `es`: reading, checking, measuring, converting, planning. An agent
  reads a script's short result, never the raw data (logs, manifests, catalogs, frames, waveforms).
- Output is brief by default (✔ ✖ ⚠ lines); detail goes to a log file whose path is printed.
- If you did the same multi-step thing twice by hand, the second time you write the tool.
- An AI can't hear and sees stills, not motion: tools turn sound and motion into numbers (loudness, peak, timing,
  motion, centre of attention) so decisions are made on measurements. Every sound analysis (tempo, beats, downbeats,
  onsets, pitch, voice brightness, pauses, pace) goes through librosa (`audio/analyze.py`, `es analyze`); the meters
  librosa doesn't have (BS.1770 loudness, true peak) and the sound-effect meter (`es sfx measure`) stay in
  `audio/sfxkit.py`. One meter per number, so numbers compare across tools.

## 3. Fast, light, efficient
- Nothing waits on the network or a model unless it must; checks are cached; long work runs in the background with
  a progress bar (`es jobs`), never busy-polled.
- Measure speed before and after a performance change (`es audit` times every step). A change that slows a common
  path needs a reason the user accepted.
- No leaks: temp folders, browser profiles, processes, file handles and caches are cleaned up or bounded.

## 4. Secure by default
- No secrets in the repo, logs, URLs or chat. Keys live in the user's environment or a private file the framework
  never commits; an agent never types, prints or asks for a secret's value in chat.
- No shell strings built from input; `spawn` with argument arrays. No `eval`. Downloads only from sources the user
  approved, pinned and logged with their licence (`assets/SOURCES.md`).
- Dependencies are locked and audited (`es audit` runs npm audit and pip-audit); a known vulnerability is a failure.
- Anything that spends the user's money or credits (ElevenLabs, paid APIs) is priced first and run only on a yes.

## 5. Tests are real
- A test exists to fail when the code is wrong. A test that can't fail is worse than none: it lies.
- **Never weaken a test to make it pass.** No deleting, skipping (`.skip`, `.only`, `todo`, `skipUnless` without a
  real reason), loosening an assertion, or replacing a check with `assert(true)`. If the code is right and the test is
  wrong, fix the test *and say why in the commit*; if a behaviour changed on purpose, the test changes with it and the
  change fragment says so.
- `es test-guard` enforces this: it fails on skipped or assertion-free tests and on any test file that lost tests
  since the recorded baseline (`tools/tests/baseline.json`; accepting a drop needs `--accept "reason"`, which is logged
  in the file and shows in review). `es test-guard --mutate` breaks the real code on purpose (list:
  `tools/tests/mutations.json`) and requires the tests to catch every break. New code gets a test and a mutation.
  Before any break it runs each test target on the real code: a target that already fails (or doesn't parse) would
  make every bug look caught, so the guard stops there. Each bug names the tests that own it (`tests`), so the check
  stays fast.
- `es audit` runs both, every time. A change isn't finished until `es audit` is green.
- The guard itself is safe: before it breaks a file it saves the original, and any later guard run (`es check`
  runs one) puts it back, so a stopped run can never leave a deliberate bug in the code.

## 6. Small, clear, documented
- Reuse before adding: `es find`, the CATALOG, `kit/`, `packs/`. One way to do each thing.
- Every change: a changelog fragment (`es changes add`), docs that match (`es check` lints links and placeholders),
  a line in LESSONS when something surprised you.
- Ask the user before design or architecture decisions, before spending, before downloading, before pushing.

## 7. Every audit is full
`es audit` checks everything, every time; there is no light audit. Renders are always included (it takes minutes).
| axis | what es audit checks |
|---|---|
| security | npm audit and pip-audit (0 known vulnerabilities, or each one accepted by the user with a reason in `tools/maintain/security-exceptions.json`: a warning that fails again when its reason may no longer hold), model files pinned by revision and SHA-256 |
| software | `es check`: types, lint, format, docs, unit tests; every motion-ad template passes and renders |
| tests are real | `es test-guard --mutate`: no skipped or empty tests, no lost tests, every test target passing before any bug, every deliberate bug caught (§5) |
| performance and speed | every step timed against the previous audit; slower by more than 30 % and 10 s is a warning |
| efficiency | smoke renders of the showcase (every kit feature's demo) and every project, failing any composition whose sampled frames are all black; no leaks (jobs, disk, `.parts` folders) |
| usage | what an agent must read (AGENTS.md, INDEX, each CONTEXT.md, the audit's own output) against the last audit |
| updates | newer npm and pip packages, model revisions, framework and jobs-panel versions: reported, never applied silently |
`--offline` skips only what needs the network (security, updates) and labels the run "not full". An update is a
change like any other: tested, audited, and agreed with the user.

## Checklist for every change
1. Read the relevant ENGINEERING section and grep LESSONS for the area.
2. Make the change as a script or kit function where possible; keep output brief.
3. Add or update tests; add a mutation for new logic; never weaken an existing test.
4. Run `es check`, then `es audit` (always full, §7); fix every ✖, explain every ⚠.
5. Measure: speed, quality, sound, before vs after, when the change touches them.
6. `es changes add "Title" "what and why"`; tell the user what changed, what was measured, what wasn't verified.
