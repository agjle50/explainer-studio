import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";

// Approved look (2026-11-26 style test): dark cinematic studio + Branch-Education realism.
export const theme = {
  bg: "#05070b",
  floor: "#0d1016",
  text: "#ffffff",
  textDim: "#b9c8dc",
  kicker: "#7fb6e8",
  accent: "#3ccaff", // "data / signal" cyan
  ok: "#35ff9a",
  warn: "#ffb84d",
  bad: "#ff5a5f",
  panelBg: "rgba(8,14,24,0.72)",
  panelBorder: "rgba(140,200,255,0.28)",
  leader: "rgba(160,220,255,0.75)",
};

const inter = loadInter("normal", { weights: ["400", "600", "700"], subsets: ["latin"] });
const mono = loadMono("normal", { weights: ["400", "600"], subsets: ["latin"] });

export const fonts = { sans: inter.fontFamily, mono: mono.fontFamily };

// Type scale for 1920×1080 (see docs/guide/styles/branch-dark.md)
export const type = {
  kicker: 20,
  title: 34,
  labelTitle: 30,
  labelRow: 23,
  body: 28,
};
