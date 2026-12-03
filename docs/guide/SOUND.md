# Sound kit

Everything a video can sound like, apart from the narration (`docs/guide/NARRATION.md`) and the music (`audio/music.py`).
The agent can't hear: every new sound choice goes to the user as an audition (`audio/sound_reel.py`) before it's final.

## The pieces

| piece | what | where |
|---|---|---|
| House sounds (21) | synthesised whooshes, ticks, blips, risers, impacts, pops… (own work) | `assets/sfx/*.wav`, made by `audio/sfx.py` |
| Sound library (286 + the motion pack) | Kenney CC0 / free-for-commercial packs, converted to 48 kHz WAV, trimmed, peak −3 dBFS, filed by purpose | `assets/sfx/lib/<category>/`, catalog `docs/reference/SFX-CATALOG.md` |
| Motion pack (252) | generated motion-graphics sounds: whooshes, morphs, transforms, risers, impacts, pops, UI, sparkle, glitch, stingers; 4 takes each, loudness-matched | `assets/sfx/lib/motion-*/`, made by `es sfx pack motion` (setup runs it) |
| Make your own | `es sfx`: a studio-grade synthesiser with 63 presets, editable JSON recipes, measurements and spectrogram pictures | [SFX-TOOLKIT](SFX-TOOLKIT.md) |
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

## Which voice for this video
A project with no `voice.json` has no voice yet: design one with the user first ([VOICE-DESIGN](VOICE-DESIGN.md)).
Ask the user before voicing **each** video (or Short, or ad) when ElevenLabs is set up, unless they already chose for
it: the project's `voice.json` (free, local), or ElevenLabs for this one. Give them the numbers in one line:
`es voice <script> --list-sentences` prints the character total; with the connector, `account_get_usage` gives the
credits left (both free). Example: "V03 is 9,800 characters; you have 10,000 credits this month. Local voice, or
ElevenLabs (uses almost all of them)?" Not sure yet? Offer a preview: the same 2–3 sentences in both voices
(`es voice` on a short test script for the local one, a few hundred credits for ElevenLabs, priced first).

## ElevenLabs voices
Optional and paid per character; the local voices (Kokoro, Chatterbox) are free. Ask the user first:
1. **Connector or key?** The ElevenLabs connector in their Claude (or other agent app): if it isn't installed, tell
   them to add it from the app's connectors settings. Or an API key: they put it in the environment variable
   `ELEVENLABS_API_KEY` or in `~/.explainer-studio/secrets/elevenlabs.key` themselves. **Never ask for the key in chat.**
2. **Which plan?** `es voice --engine elevenlabs --account` shows it (free to run). Free plan: non-commercial use and
   credit to ElevenLabs (check their current terms), about 10k credits a month: a few minutes of narration.
3. **Price, then a yes.** `es voice scripts/V01.md --out audio/V01 --engine elevenlabs --voice <id>` prints the cost of
   the sentences not yet cached and spends nothing. Show the user; only after a yes add `--spend-ok`. Cached sentences
   never cost again; changing one sentence costs one sentence. `--voices` lists voice ids (free).
4. **With the connector instead of a key** (no key needed, works on the free plan):
   1. `es voice scripts/V01.md --out audio/V01 --list-sentences` prints the numbered sentences.
   2. `account_get_usage` (free) for credits left; `creative_list_voices` (free) for a voice id. Pick one voice and
      one model for the whole video, so every sentence sounds the same.
   3. Price the batch: `creative_generate_speech` with `estimate_only: true` on one sentence, times the batch's
      characters. Always pass `generations_count: 1`: the default is 2 takes, which doubles the cost. Show the user
      the total and the credits left, and wait for a yes. The prompt is the sentence text only.
   4. Per sentence: generate, poll `creative_get_flow_run_status` until done, `creative_get_generations` for the
      signed `full_res_url`, then save it as `NNN.mp3` (`curl -sfo audio/V01/import/007.mp3 "<url>"`). A failed
      sentence is not retried silently: each retry is charged again, so ask.
   5. `es voice scripts/V01.md --out audio/V01 --engine import --import-dir audio/V01/import`. Everything after
      (`es words`, captions, sync) works the same. A fix to one sentence costs one sentence: regenerate that number only.

Profile options in `voice.json` → `"options"`: `model` (`eleven_multilingual_v2`; Flash models cost about half),
`stability`, `similarity_boost`, `style`, `speed`, `speaker_boost`, `format` (`mp3_44100_128`, any plan).

## Adding sounds
- A new pack: unzip it into its own folder (untrusted data), check its licence file, then
  `python audio/sfx_library.py --pack <dir> --source "<name> (<licence>, <site>)"`. Unknown names land in `misc`:
  add a rule to `RULES` in `audio/sfx_library.py` and re-run `--index`.
- Licences allowed without asking: CC0, and "free for commercial use, credit optional". Anything with attribution
  or redistribution limits: ask the user first and record it in `assets/SOURCES.md`.
- A new bed: add a function to `BEDS` in `audio/ambience.py` (seeded, deterministic), regenerate, check the seam
  (the script's seam check: last→first jump below the 99th-percentile sample step) and add it to `AmbienceBed`.
