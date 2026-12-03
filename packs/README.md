# packs/ · topic libraries (`@pack/<topic>`)

A pack holds what only one subject needs; anything topic-agnostic belongs in `kit/`. A project picks its packs when
it's made (`es new "Name" --packs networking`) and imports them as `@pack/<topic>`. Find a piece with `es find <name>`.

| pack | what's in it |
|---|---|
| `networking/` | devices, cables, packets (3D and flat), the chip and switch landscape (`flatChip`), signals and their machines (`flatSignal`), diagrams (bits, packets, layers, sequence, IP); previews in `networking/previews/` |
| `common/` | generic 3D props (phone, wall switch, globe) |
| `characters/` | the cartoon human for 3D scenes (poses, IK arms) |

A new pack: `packs/<topic>/src/index.ts` exporting its pieces, then a line in
[docs/reference/CATALOG.md](../docs/reference/CATALOG.md).
