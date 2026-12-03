// Music sync from `es beats music.wav` (librosa): beats, downbeats and onsets as video frames. Import the JSON in a
// scene and land cuts and accents on the music. Pure functions of the frame: deterministic.
//   import beats from "../../public/music/bed.beats.json";
//   const glow = beatPulse(frame, beats.beatFrames, { from: musicStart });   // 1 on each beat, fading
//   <Sequence from={snapToBeat(cueFrame, beats.downbeatFrames)}>              // a cut moved onto the downbeat

export type BeatMap = { tempo: number; fps: number; beatFrames: number[]; downbeatFrames: number[]; onsetFrames: number[] };

/** index of the last mark at or before `frame` (−1 when before the first); marks sorted ascending */
export const lastIndex = (frame: number, marks: number[]): number => {
  let lo = 0;
  let hi = marks.length - 1;
  let r = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (marks[mid] <= frame) {
      r = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return r;
};

/**
 * 1 on a mark, decaying exponentially (halving every `half` frames) until the next; 0 before the first.
 * `from`: the frame the music starts at in this composition (the marks count from the music's start).
 */
export const beatPulse = (frame: number, marks: number[], { half = 3, from = 0 }: { half?: number; from?: number } = {}): number => {
  const i = lastIndex(frame - from, marks);
  if (i < 0) return 0;
  return Math.pow(0.5, (frame - from - marks[i]) / half);
};

/** the mark nearest `frame` (ties go to the earlier), in composition frames */
export const nearestBeat = (frame: number, marks: number[], from = 0): number => {
  if (!marks.length) return frame;
  const i = lastIndex(frame - from, marks);
  const a = i >= 0 ? marks[i] : marks[0];
  const b = i + 1 < marks.length ? marks[i + 1] : a;
  return from + (Math.abs(frame - from - a) <= Math.abs(b - (frame - from)) ? a : b);
};

/** move `frame` onto the nearest mark when it is within `window` frames of one; otherwise leave it */
export const snapToBeat = (frame: number, marks: number[], window = 6, from = 0): number => {
  const n = nearestBeat(frame, marks, from);
  return Math.abs(n - frame) <= window ? n : frame;
};
