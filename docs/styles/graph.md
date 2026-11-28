# Graph — self-drawing line + count-up number

**Look.** Black on white (or `dark` inverse). One smooth Catmull-Rom line draws itself left to right; a huge Inter Tight number counts up in lock-step with the tip; small grey axis labels; dotted drop line + pulse ring when it lands.

**Use it for.** One statistic that changes over time (people online, bandwidth per year, price per GB). One number per shot.

**Kit API.** `<LineGraph values labels label prefix suffix decimals final dark start drawFrames/>` — `kit/src/styles/graph.tsx`. Adapts to 16:9 and 9:16.

**Demo.** Showcase composition `Style-Graph`, `Style-Graph-Reel` — people online 1995→2025 (ITU estimates).

**Rules.** Real data only; cite it. `final` lets the count land on a rounded figure. Hold at least 1 s after the land.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/graph` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
