import React from "react";
import { Audio } from "@remotion/media";
import { AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { MusicBed } from "./audio";

/**
 * Narration-driven timeline. `audio/tts.py` writes manifest.json (every scene and sentence with
 * start/end seconds). Scenes take their length from the voice; animations cue off sentences.
 * Cue by TEXT, not index, so script edits don't shift every animation:
 *   const t = useScene();  t.at("eight bits together")  → frame (scene-relative) where that sentence starts
 */
export type Manifest = {
  sampleRate: number;
  duration: number;
  scenes: Record<string, { start: number; end: number }>;
  sentences: { i: number; scene: string | null; text: string; start: number; end: number; words?: { w: string; s: number; e: number }[] }[];
};

export type SceneTime = {
  id: string;
  /** absolute frame where the scene starts (includes lead-in) */
  from: number;
  /** scene length in frames (narration + tail) */
  dur: number;
  fps: number;
  /** scene-relative frame where the sentence containing `text` starts (or ends with edge="end") */
  at: (text: string, edge?: "start" | "end") => number;
  /** scene-relative [start, end] frames of the sentence containing `text` */
  span: (text: string) => [number, number];
  /** scene-relative frames of every sentence, in order */
  sentences: { text: string; from: number; to: number }[];
  /**
   * scene-relative frame where the WORD (or consecutive words) `phrase` is spoken — needs word timings
   * (`audio/words.py`). Optional `within` narrows the search to the sentence containing that text.
   * Falls back to the sentence start when the manifest has no word timings.
   */
  word: (phrase: string, within?: string) => number;
  /** every word of the scene with scene-relative frames (empty without word timings) */
  words: { w: string; from: number; to: number }[];
};

const SceneCtx = React.createContext<SceneTime | null>(null);
export const useScene = () => {
  const s = React.useContext(SceneCtx);
  if (!s) throw new Error("useScene() outside a <NarratedVideo> scene");
  return s;
};

export type TimelineOptions = {
  fps?: number;
  /** seconds of picture before the narration starts */
  lead?: number;
  /** seconds held after each scene's last sentence before the next scene (absorbed from the gap) */
  tail?: number;
  /** seconds after the last word */
  outro?: number;
};

export const makeTimeline = (m: Manifest, opts: TimelineOptions = {}) => {
  const fps = opts.fps ?? 24;
  const lead = opts.lead ?? 1.5;
  const outro = opts.outro ?? 4;
  const f = (sec: number) => Math.round((sec + lead) * fps);
  const ids = Object.keys(m.scenes);
  const scenes: Record<string, SceneTime> = {};
  ids.forEach((id, k) => {
    const start = k === 0 ? 0 : f(m.scenes[id].start);
    const next = k + 1 < ids.length ? f(m.scenes[ids[k + 1]].start) : f(m.duration) + Math.round(outro * fps);
    const sents = m.sentences.filter((s) => s.scene === id).map((s) => ({ text: s.text, from: f(s.start) - start, to: f(s.end) - start }));
    // Lookups run on EVERY frame (scenes call t.at / t.word in their body), so everything is normalised once and
    // every answer is cached: an uncached t.word(…, within) re-searched the sentences once per word in the scene,
    // ~1.6 M string normalisations a frame in a 45-cue scene (+0.6 s/frame, measured on Networking V01 scene 2).
    // Match priority: exact sentence → sentence starting with the phrase → sentence containing it.
    // (Plain "contains" made "Server." hit "Client, and server." first.)
    const norm = (x: string) =>
      x
        .toLowerCase()
        .replace(/[\s"“”'’.,!?;:]+/g, " ")
        .trim();
    const normed = sents.map((s) => norm(s.text));
    const found = new Map<string, (typeof sents)[number]>();
    const find = (text: string) => {
      const cached = found.get(text);
      if (cached) return cached;
      const q = norm(text);
      let k = normed.indexOf(q);
      if (k < 0) k = normed.findIndex((s) => s.startsWith(q));
      if (k < 0) k = normed.findIndex((s) => s.includes(q));
      if (k < 0) throw new Error(`scene "${id}": no sentence contains "${text}"`);
      found.set(text, sents[k]);
      return sents[k];
    };
    const raw = m.sentences.filter((s) => s.scene === id);
    const wnorm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
    const words = raw.flatMap((s) => (s.words ?? []).map((w) => ({ w: w.w, n: wnorm(w.w), from: f(w.s) - start, to: f(w.e) - start, sentence: s.text })));
    const wordCache = new Map<string, number>();
    const word = (phrase: string, within?: string) => {
      const key = `${phrase}\u0000${within ?? ""}`;
      const cached = wordCache.get(key);
      if (cached !== undefined) return cached;
      let hit: number | undefined;
      if (!words.length) hit = within ? find(within).from : find(phrase).from;
      else {
        const q = phrase.split(/\s+/).map(wnorm).filter(Boolean);
        const target = within ? find(within).text : null;
        const pool = target ? words.filter((w) => w.sentence === target) : words;
        for (let i = 0; hit === undefined && i + q.length <= pool.length; i++) if (q.every((t, j) => pool[i + j].n === t)) hit = pool[i].from;
      }
      if (hit === undefined) throw new Error(`scene "${id}": no words "${phrase}"${within ? ` in "${within}"` : ""}`);
      wordCache.set(key, hit);
      return hit;
    };
    scenes[id] = {
      id,
      from: start,
      dur: next - start,
      fps,
      at: (text, edge = "start") => (edge === "start" ? find(text).from : find(text).to),
      span: (text) => [find(text).from, find(text).to],
      sentences: sents,
      word,
      words: words.map(({ w, from, to }) => ({ w, from, to })),
    };
  });
  const durationInFrames = f(m.duration) + Math.round(outro * fps);
  /** absolute speech ranges (frames) for music ducking */
  const speech: [number, number][] = m.sentences.map((s) => [f(s.start), f(s.end)]);
  return { fps, lead, durationInFrames, scenes, speech };
};

export type Timeline = ReturnType<typeof makeTimeline>;

/**
 * Renders a whole narrated video: each scene component inside its own Sequence (with a short
 * crossfade), the narration track, and an optional ducked music bed.
 */
export const NarratedVideo: React.FC<{
  timeline: Timeline;
  scenes: Record<string, React.FC>;
  narration: string; // public path, e.g. "narration/V01.wav"
  music?: { src: string; volume?: number; duckTo?: number };
  crossfade?: number; // frames
}> = ({ timeline, scenes, narration, music, crossfade = 10 }) => (
  <AbsoluteFill style={{ backgroundColor: "#05070b" }}>
    {Object.values(timeline.scenes).map((s, i, all) => {
      const C = scenes[s.id];
      if (!C) return null;
      const last = i === all.length - 1;
      return (
        <Sequence key={s.id} from={s.from} durationInFrames={s.dur + crossfade} name={s.id} premountFor={24}>
          <SceneCtx.Provider value={s}>
            {/* the last scene's Sequence runs past the composition end, so its fade-out must finish at s.dur */}
            <Fade dur={last ? s.dur : s.dur + crossfade} cross={crossfade} fadeOut={last}>
              <C />
            </Fade>
          </SceneCtx.Provider>
        </Sequence>
      );
    })}
    <Sequence from={Math.round(timeline.lead * timeline.fps)} layout="none" name="narration">
      <Audio src={staticFile(narration)} />
    </Sequence>
    {music && <MusicBed src={music.src} volume={music.volume} duckTo={music.duckTo} speech={timeline.speech} duration={timeline.durationInFrames} />}
  </AbsoluteFill>
);

/**
 * Cross-dissolve: the INCOMING scene fades in over `cross` frames on top of the outgoing one, which stays
 * fully opaque underneath (its Sequence runs `cross` frames into the next scene). Fading both at once would
 * dip the picture to ~75 % brightness at the midpoint (audit 2026-11-26b, B1). Only the last scene fades out.
 */
const Fade: React.FC<{ dur: number; cross: number; fadeOut: boolean; children: React.ReactNode }> = ({ dur, cross, fadeOut, children }) => {
  const frame = useCurrentFrame(); // relative to the scene's Sequence
  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  const inO = interpolate(frame, [0, cross], [0, 1], clamp);
  const o = fadeOut ? Math.min(inO, interpolate(frame, [dur - cross, dur], [1, 0], clamp)) : inO;
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};
