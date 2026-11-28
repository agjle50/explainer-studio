# Breakdown — exploded view with numbered leader labels

**Look.** Our dark studio; a device comes apart layer by layer (top layer first, staggered) and slowly turns, then numbered callouts draw out to a right-hand column (mono number, bold name, mono note).

**Use it for.** Hardware teardowns: router, switch, NIC, SFP module, laptop, phone, server, patch panel, fibre connector.

**Kit API.** `explodeY(parts, frame, {start, dur, stagger, order, back})`, `explodedPoint(local, lift, {rotY, rotX, pos, scale})` — `kit/src/three/explode.ts`; `<LeaderLabels shot items start stagger settleFrame column accent numbered end/>` — `kit/src/overlay/LeaderLabels.tsx` (auto-stacks and numbers top to bottom).

**Demo.** Showcase composition `Style-Breakdown` — exploded home router (cover, heatsink, SoC, radios, ports, base).

**Rules.** At most 6 labels; notes are facts. Leave the right ~35% for the label column (camera `shift` left). Pick a `settleFrame` after the parts have stopped.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/breakdown` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
