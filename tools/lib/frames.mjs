// Still-frame checks shared by the render tools (es audit's smoke step).
import { run } from "./lib.mjs";

/** Brightest pixel of an image, 0–255 full range (through gray: YUV black reads 16), or null when unreadable. */
export const maxLuma = (png) => {
  const r = run("ffmpeg", ["-v", "error", "-i", png, "-vf", "format=gray,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-", "-f", "null", "-"], {
    capture: true,
    allowFail: true,
  });
  const m = /YMAX=([\d.]+)/.exec(r.stdout ?? "");
  return m ? Number(m[1]) : null;
};

/** Every image is black (nothing drawn: the silent failure of a 3D effect that draws before it has settled). */
export const allBlack = (pngs, limit = 8) => {
  const y = pngs.map(maxLuma);
  return y.length > 0 && y.every((v) => v !== null && v < limit);
};
