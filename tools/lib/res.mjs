// Output resolution by name, for every renderer. Compositions and ad pages are built at 1080p (1920x1080, or
// 1080x1920 for vertical), so a resolution is just a scale of that: --res 4k = scale 2. 1080p is the default.
export const RES = { 480: 4 / 9, 540: 0.5, 720: 2 / 3, 1080: 1, 1440: 4 / 3, 2160: 2, "2k": 4 / 3, "4k": 2 };

/** Scale for a --res value ("720", "1080p", "4K"...); undefined when none is given. Throws on an unknown one. */
export function resScale(res) {
  if (res === undefined || res === null || res === true || res === "") return undefined;
  const k = String(res).toLowerCase().replace(/p$/, "");
  if (!(k in RES)) throw new Error(`unknown --res ${res}: use ${Object.keys(RES).join(", ")}`);
  return RES[k];
}
