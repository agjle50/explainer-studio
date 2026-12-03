// Pure audio logic for tools/render/render.mjs, kept here so tools/tests/audio-chunks.test.mjs can prove resume and
// invalidation without rendering.
//
// How render.mjs does audio (measured 2026-12-02 on the showcase SoundTest: chunked audio is sample-identical to one
// pass, 0.0 difference at every sample and at every chunk boundary, each chunk exactly frames × rate ÷ fps samples):
//   - every video chunk writes its own audio in the SAME pass (Remotion `separateAudioTo`), so there is no second
//     pass over the frames (a 17-min video's separate audio pass took ~81 min, and once ran out of heap);
//   - each chunk's WAV carries a key (chunkAudioKey) in a side file; a chunk whose video is cached but whose key or
//     sample count is wrong gets an audio-only render of just that range;
//   - the chunk WAVs are joined losslessly (PCM, -c copy) in plan order.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** Samples a chunk of `frames` frames must have (frames × rate ÷ fps, rounded for fractional fps). */
export const expectedSamples = (frames, fps, sampleRate) => Math.round((frames * sampleRate) / fps);

/** A WAV is usable only with the exact sample count (±1 for fractional fps); NaN / null never match. */
export const samplesMatch = (got, expected) => Number.isFinite(got) && Math.abs(got - expected) <= 1;

/**
 * Stat-hash (path | size | mtime) of every audio file the composition can play: the project's public/ folder
 * (narration, music, kit SFX + ambience copied there by sync-assets). Re-voicing or re-scoring under the same file
 * name changes it; the JS bundle hash never sees it.
 */
export function audioAssetsHash(publicDir) {
  const parts = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(wav|mp3|ogg|m4a|aac|flac|opus|webm|mp4)$/i.test(e.name)) {
        const st = fs.statSync(p);
        parts.push(`${path.relative(publicDir, p)}|${st.size}|${Math.round(st.mtimeMs)}`);
      }
    }
  };
  walk(publicDir);
  return crypto.createHash("sha1").update(parts.sort().join("\n")).digest("hex");
}

/**
 * The key stored next to a chunk's WAV: everything that can change its samples, nothing that can't.
 *  - range, fps, sample rate, the composition, the audio files (assets);
 *  - code: the whole bundle hash in a normal render; in --scenes mode the chunk's own scene fingerprint plus the hash
 *    of the timeline / composition files (music level, ducking and narration placement live there, not in a scene),
 *    so editing one scene re-renders only that scene's audio.
 * Video settings (CRF, x264 preset, JPEG quality, scale) never belong here: --preview → --final keeps the audio.
 */
export function chunkAudioKey({ comp, s, e, fps, sampleRate, assets, code = null, sceneFp = null, timeline = null }) {
  const k = sceneFp ? { comp, s, e, fps, sampleRate, assets, sceneFp, timeline } : { comp, s, e, fps, sampleRate, assets, code };
  return crypto.createHash("sha1").update(JSON.stringify(k)).digest("hex");
}

/** Whether a chunk's cached WAV can be used: the right key and the exact length. */
export const chunkAudioValid = ({ storedKey, key, samples, frames, fps, sampleRate }) =>
  storedKey != null && storedKey === key && samplesMatch(samples, expectedSamples(frames, fps, sampleRate));
