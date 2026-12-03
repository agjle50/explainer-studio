# Line-art tree (source skill: dan-koe)

**Looks like:** Dan Koe (reference for us only; never on screen or in code names).

**Look.** Black and white hairlines: one dot grows into a binary tree, one level per beat; the tips are dots that pulse at the end; a ring + slow spark drift closes it; the tree sways once.

**Use it for.** Growth and fan-out (one network linking to two, the DNS hierarchy, broadcast storms, routing tables).

**Kit API.** `<BranchTree lines depth seed light start label={(depth) => string}/>` — `kit/src/styles/lineTree.tsx`.

**Demo.** Showcase composition `Style-LineTree` — one network links to another… that's the internet (counter bottom-right).

**Rules.** depth 7–9; each extra level doubles the segments. Look only — never the creator's name or branding.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/dan-koe` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
