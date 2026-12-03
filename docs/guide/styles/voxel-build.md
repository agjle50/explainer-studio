# Voxel build (look only; source skill: minecraft)

**Looks like:** Minecraft (reference for us only; never on screen or in code names).

**Look.** Blocky world: 16×16 code-drawn pixel textures (grass, dirt, cobble, planks, logs, leaves, glass, iron, lamp, LED); blocks drop in with a bounce + squash in build order, the last block slams in, windows glow, a pixel-font word lands.

**Use it for.** Building something up piece by piece: a network from devices, a packet from headers, a data centre, a protocol stack.

**Kit API.** `makeVoxelTextures(seed)`, `voxelTex(draw16)`, `Block`, `blockMatrix(block, t)`, `<VoxelBuild blocks t materials/>` (one InstancedMesh per block type) — `kit/src/three/voxel.tsx`. Pixel font: `styleFonts.pixelify()`.

**Demo.** Showcase composition `Style-Voxel` — a comms hut and mast, block by block → "online."

**Rules.** Every texture drawn in code. Never Mojang's textures, logos, characters or the game's name on screen. One build, one payoff.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/minecraft` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
