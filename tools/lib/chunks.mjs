// The plain (non --scenes) chunk plan for render.mjs: frames F0..F1 cut into chunks of `size` frames. Every frame is
// in exactly one chunk, in order: a gap would drop frames (and their audio) from the video, an overlap would repeat them.

/** [{ s, e }] covering F0..F1 inclusive, each at most `size` frames, the last one shorter when it doesn't divide. */
export function chunkRanges(F0, F1, size) {
  if (![F0, F1, size].every(Number.isInteger)) throw new Error(`chunk plan needs whole frame numbers (got ${F0}, ${F1}, ${size})`);
  if (F0 < 0 || F1 < F0) throw new Error(`empty or negative frame range ${F0}-${F1}`);
  if (size < 1) throw new Error(`--chunk must be at least 1 frame (got ${size})`);
  const out = [];
  for (let s = F0; s <= F1; s += size) out.push({ s, e: Math.min(F1, s + size - 1) });
  return out;
}
