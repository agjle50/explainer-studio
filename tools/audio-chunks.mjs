// Pure audio-chunk logic for tools/render.mjs: the plan, the per-chunk duration check and the cache fingerprint.
// Kept out of render.mjs so tools/tests/audio-chunks.test.mjs can prove resume still works without rendering.

/** Frame ranges for the audio chunks of [F0, F1], contiguous and inclusive; the last one may be shorter. */
export function audioChunkPlan(F0, F1, chunk, prefix = "audio-chunk") {
  if (!Number.isInteger(F0) || !Number.isInteger(F1) || F0 < 0 || F1 < F0) throw new Error(`invalid frame range ${F0}-${F1}`);
  if (!Number.isInteger(chunk) || chunk < 1) throw new Error(`invalid audio chunk size ${chunk}`);
  const plan = [];
  for (let s = F0, i = 0; s <= F1; s += chunk, i++) plan.push({ s, e: Math.min(F1, s + chunk - 1), name: `${prefix}-${String(i).padStart(4, "0")}` });
  return plan;
}

/** Exact length of a chunk in seconds (frames ÷ fps). */
export const audioChunkSeconds = (p, fps) => (p.e - p.s + 1) / fps;

/** A WAV is usable only if it has a real, expected length; NaN (truncated/unreadable) never matches. */
export const audioDurationMatches = (got, expected, tolerance = 0.05) => Number.isFinite(got) && Math.abs(got - expected) <= tolerance;

/**
 * Cache key for the audio chunks. Only things that can change the samples belong here: the composition, range, fps,
 * chunk size, sample rate and bundle code. Video settings (CRF, x264 preset, scale) are deliberately absent, so a
 * --preview → --final switch keeps the audio.
 */
export function audioFingerprint({ comp, F0, F1, fps, chunk, sampleRate, code }) {
  return JSON.stringify({ comp, F0, F1, fps, chunk, sampleRate, code });
}
