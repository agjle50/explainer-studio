import { Audio } from "@remotion/media";
import React, { useMemo } from "react";
import type { LibSfxName } from "./sfxLibrary";
import { Sequence, interpolate, staticFile, useVideoConfig } from "remotion";

/** Names of the synthesised house SFX (explainer-studio/assets/sfx, synced to public/kit/sfx). */
export type SfxName =
  | "whoosh-soft"
  | "whoosh-camera"
  | "tick-label"
  | "click-soft"
  | "blip-data"
  | "hum-signal"
  | "riser-airy"
  | "packet-travel"
  | "arrive-chime"
  | "impact-deep"
  | "error-buzz"
  | "storm-swell"
  | "thud"
  | "clang"
  | "pop"
  | "boing"
  | "tweet"
  | "scribble"
  | "sparkle"
  | "waves"
  | "heartbeat";

/**
 * One sound effect at a frame. Volume defaults keep SFX under the narration.
 * `rate` changes speed AND pitch (tape-style, @remotion/media default) — handy for variation.
 * `at` may sit a few frames BEFORE a cut (J-cut, docs/guide/CRAFT.md §5).
 */
export const Sfx: React.FC<{ name: SfxName | LibSfxName; at: number; volume?: number; rate?: number }> = ({ name, at, volume = 0.5, rate = 1 }) => (
  <Sequence from={Math.round(at)} layout="none" name={`sfx:${name}`}>
    <Audio src={staticFile(`kit/sfx/${name}.wav`)} volume={volume} playbackRate={rate} />
  </Sequence>
);

/** Ambience beds (assets/sfx/ambience, made by audio/ambience.py): seamless 40 s loops, all at the same level. */
export type AmbienceBed = "ocean-surface" | "underwater" | "city-night" | "server-room" | "wind" | "space" | "room-tone";

/**
 * A place's background sound, looped from `from` to `to` (frames of the current Sequence) with fades, mixed low under
 * the narration (default volume 0.35). Cross-fade two places by overlapping their ranges by the fade length.
 */
export const Ambience: React.FC<{ bed: AmbienceBed; from: number; to: number; volume?: number; fade?: number }> = ({
  bed,
  from,
  to,
  volume = 0.35,
  fade = 24,
}) => {
  const len = Math.max(1, Math.round(to - from));
  return (
    <Sequence from={Math.round(from)} durationInFrames={len} layout="none" name={`ambience:${bed}`}>
      <Audio src={staticFile(`kit/sfx/ambience/${bed}.wav`)} loop volume={(f) => volume * Math.min(1, f / fade, (len - f) / fade)} />
    </Sequence>
  );
};

/** Soft key clicks while a command is being typed (one per `every` frames). */
export const TypingSfx: React.FC<{ from: number; frames: number; every?: number; volume?: number }> = ({ from, frames, every = 3, volume = 0.18 }) => (
  <>
    {Array.from({ length: Math.floor(frames / every) }, (_, i) => (
      <Sfx key={i} name="click-soft" at={from + i * every + ((i * 7) % 2)} volume={volume * (0.75 + ((i * 13) % 5) / 10)} rate={0.9 + ((i * 17) % 5) / 20} />
    ))}
  </>
);

// module constant: an inline `= []` default is a new array every render and would re-run the memo each frame
const NO_SPEECH: [number, number][] = [];

/** Merge speech ranges separated by less than `gap` frames (so the bed stays ducked through short pauses). */
export const mergeSpeech = (speech: [number, number][], gap: number): [number, number][] => {
  const s = [...speech].sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a - last[1] < gap) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
};

/** Duck amount 0..1 at frame `f` for sorted, merged ranges (attack before speech, release after). */
export const duckAt = (ranges: [number, number][], f: number, attack: number, release: number) => {
  let duck = 0;
  for (const [a, b] of ranges) {
    if (a - f > attack) break; // sorted: nothing later can affect f
    const k = f < a ? 1 - (a - f) / attack : f > b ? Math.max(0, 1 - (f - b) / release) : 1;
    duck = Math.max(duck, k);
  }
  return duck;
};

/**
 * Background music bed with automatic ducking under narration.
 * `speech` = [startFrame, endFrame] ranges where the voice is talking (from the TTS manifest).
 * Ranges closer than `holdGap` s are merged (no pumping between sentences); the duck starts `attack` s
 * before speech and releases over `release` s after it (docs/guide/CRAFT.md §10).
 */
export const MusicBed: React.FC<{
  src: string;
  volume?: number;
  duckTo?: number;
  speech?: [number, number][];
  fadeIn?: number;
  fadeOut?: number;
  duration: number;
  holdGap?: number;
  attack?: number;
  release?: number;
}> = ({ src, volume = 0.35, duckTo = 0.09, speech = NO_SPEECH, fadeIn = 48, fadeOut = 72, duration, holdGap = 1.0, attack = 0.25, release = 0.8 }) => {
  const { fps } = useVideoConfig();
  const ranges = useMemo(() => mergeSpeech(speech, holdGap * fps), [speech, holdGap, fps]);
  const A = Math.max(1, attack * fps),
    R = Math.max(1, release * fps);
  return (
    <Audio
      src={src.startsWith("http") ? src : staticFile(src)}
      volume={(f) => {
        const edge = Math.min(
          interpolate(f, [0, fadeIn], [0, 1], { extrapolateRight: "clamp" }),
          interpolate(f, [duration - fadeOut, duration], [1, 0], { extrapolateLeft: "clamp" }),
        );
        return edge * (volume - (volume - duckTo) * duckAt(ranges, f, A, R));
      }}
    />
  );
};
