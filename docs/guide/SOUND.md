# Sound kit

Everything a video can sound like, apart from the narration (`docs/guide/NARRATION.md`) and the music (`audio/music.py`).
The agent can't hear: every new sound choice goes to the user as an audition (`audio/sound_reel.py`) before it's final.

## The pieces

| piece | what | where |
|---|---|---|
| House sounds (21) | synthesised whooshes, ticks, blips, risers, impacts, pops… (own work) | `assets/sfx/*.wav`, made by `audio/sfx.py` |
| Sound library (286) | Kenney CC0 / free-for-commercial packs, converted to 48 kHz WAV, trimmed, peak −3 dBFS, filed by purpose | `assets/sfx/lib/<category>/`, catalog `docs/reference/SFX-CATALOG.md` |
| Ambience beds (7) | seamless 40 s stereo loops, all at the same level: ocean-surface, underwater, city-night, server-room, wind, space, room-tone | `assets/sfx/ambience/`, made by `audio/ambience.py` |
| Automatic foley | kit pieces make their own sounds inside `<Foley>` | `kit/src/foley.tsx` |
| Audition reel | every bed + a few sounds per category, names spoken | `python audio/sound_reel.py --out reel.mp3` |

Library categories: `ui-click` (clicks, switches, ticks, selects), `ui-window` (open, close, maximise, drop),
`ui-confirm` (confirmations, bongs, glass, plucks), `ui-error` (errors, glitches), `ui-notify` (questioning tones),
`data` (digital tones, sweeps, power-ups, zaps, phasers), `laser`, `machine` (computer noise, engines, doors),
`impact` (metal hits, crunches, low explosions).

## Using them

```tsx
<Sfx name="lib/ui-confirm/confirmation-01" at={f0} volume={0.4} />   // any library or house sound, type-checked
<Ambience bed="underwater" from={sea} to={sea + 600} />               // a place's background, looped, faded
<Foley> …scene… </Foley>                                               // kit pieces sound by themselves
<FoleySound role="success" at={delivered} />                          // one role-based sound anywhere (SVG too)
```

**Foley roles** (pools of house + library sounds; the pick is stable and never repeats back to back):
`pop` (Popped with `at`), `label` (LabelSet, per label), `cut` (Shots, a little before the cut), `zoom`
(ZoomThrough), `draw` (DrawPath), `success`, `error`, `data`, `type`.

## Mixing rules
- Narration first. Ambience sits ~13 dB under the voice (default volume 0.35 on beds at −24 dBFS RMS); foley and
  SFX are short and quiet (role defaults 0.14–0.3). Music is ducked under the voice by `MusicBed`.
- Every place has a bed: a scene change cross-fades beds (overlap their ranges by the fade length).
- 80 % subtle, 20 % punchy (house rule from the first style). Punchy sounds mark story beats, not decoration.
- Same sound twice in a row sounds cheap: use pools (foley does) or `rate` to vary.
- Final mix is mastered to −14 LUFS by `render.mjs --final`; `tools/look/qa.mjs` checks loudness and true peak.

## Adding sounds
- A new pack: unzip it into its own folder (untrusted data), check its licence file, then
  `python audio/sfx_library.py --pack <dir> --source "<name> (<licence>, <site>)"`. Unknown names land in `misc`:
  add a rule to `RULES` in `audio/sfx_library.py` and re-run `--index`.
- Licences allowed without asking: CC0, and "free for commercial use, credit optional". Anything with attribution
  or redistribution limits: ask the user first and record it in `assets/SOURCES.md`.
- A new bed: add a function to `BEDS` in `audio/ambience.py` (seeded, deterministic), regenerate, check the seam
  (the script's seam check: last→first jump below the 99th-percentile sample step) and add it to `AmbienceBed`.
