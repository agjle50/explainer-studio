# Minimalistic graphics — steps + hopping dot

**Look.** Pure black (or white), hairline outlined bars rising as steps, one solid dot hopping up them with squash on landing, an orbit + spark burst at the top, one quiet Poppins line that swaps at the payoff.

**Use it for.** Progress, layers, stages (OSI layers, handshake steps, a packet climbing the stack). Calm intros and outros.

**Kit API.** `<StepsClimb lines={[a, b]} steps labels light start stepFrames/>` — `kit/src/styles/minimal.tsx`.

**Demo.** Showcase composition `Style-Minimal` — arriving data climbs L1→L7.

**Rules.** One sentence on screen at a time. At most ~8 steps.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/minimalistic-graphics` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
