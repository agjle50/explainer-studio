# Designing the narration voice with the user (`es voice-lab`)

There is **no default voice**. A project's voice is designed with the user, by ear, before anything is voiced:
`es voice` stops when the project has no `voice.json`. The user has full control, and the interview teaches them
how the voice works, so later they can just say "a bit deeper" or "calmer in the intro" and know what will change.

Rules for the agent:
- **One question at a time**, each with a preview to listen to. Never describe a voice instead of playing it.
- **Show the card of every take**: its full settings and what changed from the take it started from. The user
  should always be able to say "go back to 03 but with 05's warmth".
- **Name the knob behind every change**, in one plain line: "Deeper: I lowered the pitch 1.5 semitones
  (tone.pitch −1.5); same person, same timing." This is how the user learns the mental model.
- Change **one thing per take** unless the user asks for several, so they hear what each knob does.
- Takes are loudness-matched (−20 LUFS): a louder take never wins by being louder.
- The agent can't hear. The user judges; the agent proposes, measures and explains.
- ElevenLabs costs credits: price first, generate only on a yes (SOUND.md); the take joins the lab with
  `es voice-lab add <file> --engine elevenlabs --voice <id> --credits <n>`.

## The interview
Use the project's own script for the preview lines when there is one (`--lines scripts/V01.md --n 4`): the voice is
judged on what it will actually say.

1. **Who is the narrator?** Ask before any audio: man, woman or either; age; accent (American, British, any);
   energy (calm documentary, warm friend, upbeat host). The answers pick the starting voices.
2. **Engine round.** `es voice-lab engines --lines scripts/V01.md`: the same lines in every installed engine. Send
   the takes and the cards. Explain the trade-offs: Kokoro is fast (about 15 min an episode) with preset voices;
   Chatterbox is the most natural here (about 4 h an episode), its timbre set by a reference clip; Qwen3-TTS takes
   delivery directions in plain words (about 4 h); ElevenLabs is paid by the character and usually the most
   polished. Ask: which sounds closest to the narrator they described?
3. **Who speaks** (the biggest change). Within the chosen engine, two or three voices or speakers that fit step 1.
4. **Depth and body.** Ask: deeper or lighter? Fuller or thinner? Try `tone.pitch` −1 and −2 (and the engine's own
   way: a deeper voice, Qwen's instruct), then `tone.warmth`.
5. **Clarity.** Closer and crisper, or softer and darker? `tone.presence`, and `polish` (de-essing, even level).
6. **Delivery.** Calmer or more energy? Chatterbox `exaggeration`, ElevenLabs `stability`/`style`, Qwen `instruct`.
7. **Pace.** More space or tighter? `pauseScale` first (never stretches the voice); Kokoro and ElevenLabs `speed`.
   Never slow Chatterbox with `speed` (time-stretching it gave echo).
8. **Consistency.** Play the same line twice: steadier or livelier? Chatterbox `temperature`, ElevenLabs `stability`.
9. **Save.** `es voice-lab save <take> --to voice.json --why "<their words>"`: the settings and the reason go into
   the project. Show the final card, and the one-line map of what each setting does for this voice.

`es voice-lab knobs [engine]` prints every knob with its range and effect; `es voice-lab phrases` maps the words
people use ("deeper", "warmer", "less robotic") to knobs. Show the user both at the end so they can steer it themselves.

## Changing it later
The user can ask in their own words at any time ("a touch deeper in all videos", "calmer for the outro"): run
`es voice-lab try --from <their saved take> --set …`, play it next to the saved one, and save only on a yes.
Re-voicing reuses the engine's cache: tone, pauseScale and polish changes are instant; only voice, engine or
engine option changes re-voice the sentences.
