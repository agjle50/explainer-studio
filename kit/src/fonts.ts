import { loadFont as loadInterTight } from "@remotion/google-fonts/InterTight";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadLora } from "@remotion/google-fonts/Lora";
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";
import { loadFont as loadPixelify } from "@remotion/google-fonts/PixelifySans";
import { loadFont as loadPoppins } from "@remotion/google-fonts/Poppins";

/**
 * Extra style fonts (all OFL Google Fonts; also mirrored as woff2 in assets/fonts for non-Remotion use).
 * Lazy + memoised: a style only pays for the font it uses. Call at module level in the style file.
 */
const once = <T>(f: () => T) => {
  let v: T | undefined;
  return () => (v ??= f());
};
export const styleFonts = {
  poppins: once(() => loadPoppins("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin"] }).fontFamily),
  interTight: once(() => loadInterTight("normal", { weights: ["700", "800"], subsets: ["latin"] }).fontFamily),
  pixelify: once(() => loadPixelify("normal", { weights: ["700"], subsets: ["latin"] }).fontFamily),
  lora: once(() => loadLora("normal", { weights: ["400", "600"], subsets: ["latin"] }).fontFamily),
  montserrat: once(() => loadMontserrat("normal", { weights: ["600", "800"], subsets: ["latin"] }).fontFamily),
  /** code, bits, addresses (OFL) */
  jetbrainsMono: once(() => loadJetBrainsMono("normal", { weights: ["400", "600", "700"], subsets: ["latin"] }).fontFamily),
};
