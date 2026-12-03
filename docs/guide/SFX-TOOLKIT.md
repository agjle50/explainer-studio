# Sound toolkit: make your own sound effects (`es sfx`)

A studio-grade synthesiser for sound effects, driven by numbers so an agent that can't hear can still design,
check and fix sounds. Free, offline, fast (about 0.15 s a sound), no model, no network, no credits.
48 kHz, 64-bit float inside, 24-bit stereo WAV out, true peak ≤ −1 dBTP, loudness matched per category.

```
es sfx list                               63 presets by category, one line each
es sfx make whoosh --out w.wav            render a preset
   --dur 0.9 --pitch 1.2 --seed 4         longer, higher, another take
   --variants 4                           four takes that belong together (w-01.wav … w-04.wav)
   --set key=value                        a preset's own option, if it has one
es sfx recipe morph > my.json             print a preset as an editable recipe …
es sfx make my.json --out mine.wav        … and render your own
es sfx measure a.wav b.wav [--json]       the numbers (below); exits 1 if a sound has a problem
es sfx look a.wav b.wav --out s.png       waveform + spectrogram picture, so you can *see* the sounds
es sfx pack motion [--per 4]              (re)generate the motion library: 252 sounds → assets/sfx/lib/motion-*
```

## Which tool for which job
1. **A sound in the library already fits?** Use it: `docs/reference/SFX-CATALOG.md`, `<Sfx name="lib/motion-whoosh/whoosh-02" />`.
2. **Close, but wrong length, pitch or feel?** `es sfx make <preset> --dur … --pitch … --seed …`.
3. **Nothing fits?** `es sfx recipe <nearest preset> > x.json`, change the layers, `es sfx make x.json`.
4. **Real-world sound (a voice, a specific object)?** A free pack (ask before downloading; `audio/sfx_library.py
   --pack <dir> --source "<name> (<licence>, <site>)"`), or ElevenLabs sound effects through the connector, which
   cost credits: price it first and generate only on a yes, then import the files the same way with
   `--source "ElevenLabs sound effects (<plan>, check the terms)"`.

Every sound you make: run `es sfx measure` (it prints problems) and `es sfx look` (check the shape: a hit is a
bright vertical line, a whoosh an arch, a riser a ramp that stops on the cut). The user approves new sounds by ear
(`audio/sound_reel.py`), as with every sound choice.

## Reading `es sfx measure`
`whoosh.wav  0.92s · -18.0 LU max · -21.0 LUFS · -6.4 dBTP · bright 2.2 kHz · hit 0.43s (attack 220 ms, tail 0.26s) · stereo 0.70`

| number | means | good for motion graphics |
|---|---|---|
| LU max | loudest 400 ms (max momentary, EBU R128): how loud it *feels* | per category, see below |
| LUFS | integrated loudness (BS.1770) | lower than LU max for sounds with tails |
| dBTP | true peak, inter-sample peaks included | ≤ −1 (problems above −0.5) |
| bright | spectral centroid | whoosh 1–4 kHz, sparkle > 4 kHz, impact/sub < 300 Hz |
| hit | when the loudest moment is | **put this on the visual beat**, not the file start |
| attack / tail | rise into the hit / fall to −40 dB after it | hits < 30 ms attack; risers long attack, no tail |
| stereo | L/R correlation: 1 mono, 0 wide, < 0 out of phase | 0.3–1; below −0.1 vanishes on phones |

Category loudness (LU max): whoosh −18, transition −16, impact −12, pop −19, UI −22, sparkle −19, glitch −17,
stinger −13. Short clicks and hard hits may sit lower: reaching the target would need more than 2 dB (4 dB for
impacts) of limiting, and the toolkit keeps the punch instead.

## Recipes
A recipe is JSON: `{"dur", "seed", "pitch", "tail", "layers": [...], "master": {...}}`. Layers are summed; each
starts at `at` seconds and lasts `dur`. `pitch` scales every frequency. `tail` (auto) is room for reverb and delay.

**Values that move.** Anywhere a number goes you can give a curve: `5`, `[a, b, c]` (evenly spaced over the layer),
`[[sec, v], …]` (breakpoints), or `{"pts": …, "ease": "in" | "out" | "inout" | "expo"}`. Frequencies glide in log
space, the way ears hear pitch.

### Layer types
| type | fields | for |
|---|---|---|
| `noise` | `color` white/pink/brown/blue/violet, `band: {freq, oct}` (a moving band, smooth), `width` 0–1 | air, whooshes, rumble, texture |
| `tone` | `wave` sine/tri/saw/square/pulse (band-limited), `freq`, `vibrato: {rate, depth}` (semitones), `fm: {ratio, index}`, `unison: {voices, detune, spread}`, `partials: [[ratio, amp, decay], …]` | pitch, sweeps, bodies, bells, metal |
| `grains` | `density` (per second), `freq`, `spread` (octaves), `glen: [min, max]`, `wave` sine/noise/click, `perc` | sparkle, glitter, data, ratchets, crackle |
| `sample` | `file`, `reverse` | building on a real recording |

Every layer also takes: `at`, `dur`, `gain` (dB), `pan` (−1…1, a curve pans it), `env`, `filters`, `fx`.

**`env`**: `{"a": attack, "ca": attack curve (1 linear, 2–3 slow swell), "decay": seconds to −60 dB (percussive),
"hold", "r": release, "cr"}`, or breakpoints in dB `[[0, -60], [0.3, 0], [0.8, -60]]`.

**`filters`**: list of `{"type": lp|hp|bp|notch|peak|lowshelf|highshelf, "freq", "q", "gain", "slope": 12|24|48}`.
A curve `freq` sweeps smoothly (no zipper noise).

### Effects (`fx` on a layer, or in `master.fx`)
| type | fields | for |
|---|---|---|
| `reverb` | `size` (seconds), `mix`, `damp` (how fast highs die), `pre` | space: 0.3 small room, 1–2 hall, 3 cinematic |
| `delay` | `time`, `fb`, `mix`, `pingpong` | echoes; tiny time + high fb = flanger |
| `drive` | `db`, `mode` tanh/soft/fold, `mix` (4× oversampled) | weight, grit, warmth |
| `crush` | `bits`, `rate`, `mix` | digital, retro, glitch |
| `comp` | `thresh`, `ratio`, `attack`, `release`, `knee`, `makeup` | glue, punch |
| `move` | `pan` (curve), `dist` (metres, curve), `doppler` | fly-bys: level, air absorption and real Doppler pitch |
| `gate` | `rate` (Hz curve), `duty`, `depth` | stutter, chop |
| `tremolo` | `rate`, `depth` | pulse, shimmer, tension |
| `speed` | `speed` (curve, 1 normal) | tape stop, spin-up, warp |
| `widen` | `amount` | stereo width that stays mono-safe |
| `reverse` | – | reverse swells (applied to everything so far) |
| `filter` | as a filter | a filter after other effects |

**`master`**: `{"fx": […], "loud": LU max target | "lufs": integrated target, "peak": -1, "max_limit": 2,
"hp": 25, "trim": true, "fade_in", "fade_out"}`. Without a target the sound is peak-normalised to `peak`.

## Sound design for motion graphics (what the presets encode)
- **Sync the hit, not the file.** Offset each sound by its `hit` so the loudest moment lands on the frame where the
  shape lands. Whooshes peak at ~55 % of their length, risers at their end, swells at their very last frame.
- **One shape becoming another = `morph`** (tone glide + texture); mechanical changes = `transform`; whole-scene
  changes = `whoosh-reverse` into `transition-hit`, or `riser` → cut → `sub-drop`.
- **Layer by frequency:** a sub (thump/sub sweep), a body (noise band), a top (click, air, grains). Each layer's
  job shows in `es sfx look`.
- **Vary repeats:** use `--variants` or library takes `-01…-04`; the same sample twice in a row sounds cheap.
- **Space glues:** a short shared room (`reverb size 0.3–0.6, mix 0.1`) on everything makes a set feel recorded
  together; big reverbs only for big moments.
- **Restraint:** 80 % subtle (UI, pops, soft whooshes), 20 % punchy (impacts, stingers) on the story beats.
