# addons/motion-ad · short motion ads for brands, apps and products

An add-on style for an 8–20 s ad a business can use: a SaaS or app promo, a product launch, a logo animation, a 3D
product shot, or an ad that runs into real footage. Built as code, rendered to 4K, no AI image or video generator.
It runs on its own engine (an HTML canvas page rendered by headless Chrome; Blender for photoreal level 3), separate
from the Remotion kit the explainers use. Contributed by the framework's owner; MIT like the rest of the framework.

**Agents: read [GUIDE.md](GUIDE.md) before starting** (the workflow, the three levels, the style rules, keeping it
above board). Storyboard first, every time: nothing is built before the user approves it.

## Commands (run from anywhere; paths are relative to where you run them)
| step | command |
|---|---|
| one-time setup | `es setup --motion-ad` (its own locked Python venv; needs Google Chrome, or `CHROME=<path>`) |
| start an ad folder | ask first: 3D, 2D or both? `es ad-new "<folder>" --type 3d` (app UI in 3D space), `--type 2d` (illustrations, puppet animation) or `--type mixed` (2D shapes and 3D objects in one shot) |
| storyboard | fill `<folder>/storyboard.html`, screenshot it, get it approved |
| check (no render) | `es ad-check` in the ad folder: page contract, missing files, unpinned libraries (seconds, not a 4K render) |
| look at it | `es ad-stills index.html out 0.5 1.2 2 --gpu --sheet sheet.jpg` (stills + labelled review sheet in one step) |
| check the motion | `es ad-lint index.html --gpu`: still moments, off-centre action, cross dissolves, hard cuts, fades (a fast low-res pass) |
| render | `es ad-render index.html "Brand ad - 4K.mp4" --fps 25 --scale 2 --gpu` (one render at a time; progress in `es jobs`) |
| sound | the motion library `assets/sfx/lib/motion-*` and `es sfx make <preset>` (Explainer Studio), or `es ad-sfx sounds/` (small free kit); `es ad-mix …` (effects on the beats); [references/sound-and-music.md](references/sound-and-music.md) |
| illustrations | `es ad-key`, `es ad-split`, `es ad-grid` ([references/engine-2d-puppet.md](references/engine-2d-puppet.md)) |
| into real footage | `es ad-compose …` ([references/into-footage.md](references/into-footage.md)) |
| photoreal (level 3) | `scripts/blender/` with Blender ([references/blender.md](references/blender.md)) |

## Speed and quality (measured 2026-12-03)
Drawing a frame takes ~4 ms; encoding it inside Chrome took 155 ms (1080p) to 556 ms (4K) on one thread. The renderer
now encodes frames in a pool of in-page workers (same encoder, same 0.95 quality) while the next frame draws:
1080p 36.6 → 24 s, 4K 118 → 84 s for a 200-frame ad, output bit-identical (PSNR ∞). `--encoders N` sets the pool
(default cores − 2). Chrome: an installed Chrome, `CHROME=<path>`, or the headless Chrome Remotion keeps in the
showcase studio.

## Files
`GUIDE.md` the workflow and rules · `references/` one topic each (style rules, 3D engine, 2D puppet, Blender, footage,
sound, pitfalls) · `templates/` the page templates and the storyboard · `scripts/` the renderer, engines (`gl3d.js`,
`puppet.js`), review and sound tools, `new.mjs` · `requirements.lock` pinned Python packages (checked by `es audit`).
