# Map route — white city, self-drawing route, pin drop

**Look.** Clean white 3D city (instanced blocks, parks with round trees, a river with bridges), a blue route that draws itself while the camera rides behind its head, a red pin that drops with one bounce, a white status card and a destination card.

**Use it for.** Physical paths: fibre from home to the exchange or data centre, traceroute hops on a map, last mile vs backbone.

**Kit API.** `<MapLights target/>`, `<MapCity seed kx kz river parks/>`, `routePath(waypoints)`, `routeAt(path, p)`, `<RouteRibbon path progress color pulse/>`, `<MapPin x z t/>`, palette `MAP` — `kit/src/three/mapCity.tsx`. Use `<Stage3D lighting={false} fx={false} shadows>`; a camera that follows = dense `createShot` keys with `ease.linear`.

**Demo.** Showcase composition `Style-MapRoute` — fibre from home to the data centre, hop counter, 18 ms card.

**Rules.** Waypoints on streets (multiples of 4). One route, one pin. Place names are decoration, not real geography.

**Status:** ported 2026-11-26, demo ready — awaiting the user's review (WORKFLOW: nothing is final until approved).
**Source:** `vendor/claude-animation-skills/skills/map-route` (MIT). Ported frame-driven (Remotion `useCurrentFrame`, no GSAP/HyperFrames), so every frame renders on its own and chunked renders resume.
