# Invariants: what must always hold, proved or broken

Rules the code relies on without saying so, each from a bug we fixed. Every rule is a property test
(`tools/tests/properties.test.mjs`, `kit/tests/properties.test.ts`, `audio/tests/test_properties.py`) that runs on
seeded random cases (the same ones each run; `PROP_SEED=<n> PROP_RUNS=<n>` tries others). Where the domain is small
it is checked on **every** case, which proves it for that domain; the written proof covers the rest. Found by this
work: **3 counterexamples, 2 of them real bugs, now fixed** (marked ✖).

Helpers: `tools/tests/prop.mjs` (seeded generator, `forAll`, `exhaust`), no dependency, nothing downloaded.

## Rendering
| # | invariant | bug it came from | status |
|---|---|---|---|
| R1 | `chunkRanges(F0, F1, size)` is a partition of F0..F1: in order, no gap, no overlap, each ≤ size, ⌈(F1−F0+1)/size⌉ chunks | chunk overlap, chunk gap | **proved**: checked for every F0 ≤ 24, F1 ≤ 60, size ≤ 64 (≈ 60 k cases), random up to 200 k frames. Proof: chunk k starts at F0 + k·size and ends at min(F1, start + size − 1); the next starts one frame later; the loop stops at the first start > F1. |
| R2 | joined chunk audio differs from the whole by ≤ ½ sample per chunk, and by 0 when a chunk is a whole number of samples | audio length tolerance too loose | **proved**: each chunk rounds its own frames × rate / fps once (error ≤ ½); errors add. At 48 kHz and 24/25/30/50/60 fps a frame is whole samples, so the drift is 0; 44.1 kHz at 24 fps with odd chunks drifts ≤ ½ sample a chunk (20 chunks: 0.2 ms). |
| R3 ✖ | every `--res` gives a frame both renderers can encode (whole, even sides) | 4k is not 2x | **counterexample**: `--res 480` scales 1920 by 4/9 = 853.3; the ad templates set `canvas.width = 853`, and libx264 refuses odd widths (`es ad render --res 480` could never finish; reproduced with ffmpeg). Remotion already trims to 852. **Fixed**: the ad renderer crops to even sides before encoding (as Remotion does), which also covers the projects' own copies of the template. Now proved for every `RES` entry and both orientations: at most one column/row lost. |
| R4 | the tools' frame maths (`tools/lib/cues.mjs`) is the kit's `makeTimeline`: scene starts, lengths, sentence frames, `t.at()` | cue frames ignore the lead-in; manim lead/outro | holds on 200 random manifests (fps 24–60, lead, outro, prefixes as queries). Not a proof: they are two copies of one formula, round((t + lead) × fps); the test is what keeps them one. |
| R5 | scenes tile the video: scene 0 starts at 0, each starts where the last ends, the last ends at `durationInFrames`, no scene is negative | — | **proved** for ordered scene starts: from(k+1) = f(start(k+1)) = from(k) + dur(k) by definition, and f(x) = round((x + lead) fps) is non-decreasing, so dur ≥ 0. Unordered starts in a manifest would break it; `audio/tts.py` writes them in order. |
| R6 | a sentence's absolute frame is round((start + lead) × fps) in whichever scene it sits | cue frames ignore the lead-in | **proved**: scene-relative frame + scene start = f(start) − from + from. |
| R7 | `norm`/`wnorm` are idempotent; an exact sentence wins over one it only starts | "Server." hit "Client, and server." | holds (random); idempotence: both only lowercase and drop/replace characters they no longer produce. |

## Jobs and audits
| # | invariant | bug | status |
|---|---|---|---|
| J1 | a sweep loses nothing and doubles nothing (keep ∪ remove = all); finished ≤ `MAX_FINISHED`; running rows first, by start time; finished newest first; sweeping again changes nothing; a progress update never moves a row | rows swap; folder without a cap | holds (random, 200 job sets). |
| J2 ✖ | "a running job never disappears from the list" | stalled jobs never detected | **counterexample to the stronger rule**: if more than `MAX_FINISHED` (20) processes die at once, all turn failed and the cap keeps the newest 20. By design (the cap is the folder limit); what holds and is tested: a *live* job is never removed, and while ≤ 20 die at once every one of them is shown failed. |
| J3 | stalled ⇔ running, has a percent, and no update for `STALL_MS`; ETAs are never negative, `null` below 1 % or at 100 %, and shrink as the fraction grows (fixed elapsed time) | stalled jobs never detected | **proved**: (1 − p)/p is decreasing on (0, 1). |
| J4 | `fmtEta` is "" exactly when the seconds are missing, negative or infinite | — | holds. |
| A1 | only growth past both limits (percent and absolute) is a regression; shrinkage never is | trend ignores the absolute limit | holds; follows from the two comparisons. |
| A2 | the audit ETA is the sum of the steps not yet finished and never grows as steps finish | eta counts finished steps | **proved**: removing a non-negative term can't grow a sum (±1 for rounding). |

## Setup
| # | invariant | bug | status |
|---|---|---|---|
| S1 | `unpinnedRemotion` lists exactly the remotion/@remotion/* packages off the kit's version; after pinning them it lists none | es new left the template's latest Remotion | holds. |
| S2 | every step gets a real tier; adding a judgement word always routes to the top tier; an unknown step is never below top | judgement steps sent to a small model; unknown under-powered | **proved** by the order of `tierFor`'s tests: JUDGEMENT is checked first, and the fallback is top. |

## Audio
| # | invariant | bug | status |
|---|---|---|---|
| U1 | constant-power pan: L² + R² = x² at every position; left of centre is louder left | pan law not constant-power | **proved**: cos² + sin² = 1. |
| U2 | loudness follows gain: × g dB moves integrated loudness (above the −70 LUFS gate) and momentary loudness by exactly g | calibration off by 3 dB; relative gate removed; momentary averages | **proved**: block powers scale by 10^(g/10); both gates are thresholds on the same scaled quantity (the relative one moves with it, the absolute one is far away). |
| U3 | true peak ≥ sample peak | true-peak ceiling not enforced | holds (oversampling keeps every original sample). |
| U4 | the limiter never passes its ceiling and never makes a sample louder | limiting headroom ignored | **proved**: gain = a minimum over the window of min(1, ceiling / peak), and the final `np.minimum` caps it by the sample's own need. |
| U5 | halving keeps half the tempo and the beat phase with more onset strength; otherwise nothing changes | halve keeps the wrong phase / the fast tempo | holds. |
| U6 | the downbeat is the strongest of the 4 phases (0 with fewer than 4 beats) | downbeats ignore the accents | holds. |
| U7 ✖ | captions built from any narration pass the caption rules (`subs.lint`): readable time on screen, 2 × 42, gaps | captions too short to read | **counterexample** (8 of 120 random narrations): a fast word with speech right after got 0.26–0.8 s, and "Yes." between two sentences 0.04 s. **Fixed**: a squeezed caption first takes the silence *before* it; one with no room on either side merges into the neighbour it fits with. Lint also assumed unlimited silence before the first caption (fixed: its room starts at 0:00). Now holds on 2 500 random narrations (5 seeds). |
| U8 | caption chunks keep every word, in order; SRT times round-trip to the millisecond | — | holds. |

## What is not here
Rules that need a browser, a GPU or a voice model (renders, `es qa`, TTS) stay example-tested and covered by the
smoke renders. Each fix above also has a deliberate bug in `tools/tests/mutations.json` (`es test-guard --mutate`).
A solver (Z3) could turn the "holds" rows on integer domains into proofs; it is a download (~30 MB), so not used
without a yes.
