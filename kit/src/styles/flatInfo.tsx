import React from "react";
import { continueRender, delayRender } from "remotion";
import { icons } from "lucide-react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { createHighlighterCore, type HighlighterCore, type ThemedToken } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { styleFonts } from "../fonts";
import { FLAT2, SvgText } from "./flatKit";

/**
 * Information pieces for flat explainers:
 *   <FlatIcon/>   any of ~1,600 Lucide icons (ISC licence) inside an SVG scene, by name ("Router", "Smartphone")
 *   <IconBadge/>  an icon on a round flat badge with a soft shadow and optional label (devices, ideas, steps)
 *   <Formula/>    LaTeX maths rendered by KaTeX (MIT), in SVG via foreignObject; `size` in px
 *   <CodeBlock/>  syntax-highlighted code or terminal commands (Shiki, MIT), typed out char by char from `at`,
 *                 with highlighted lines; terminal style adds a prompt and a window bar
 * Icon names: https://lucide.dev/icons (PascalCase, e.g. "Wifi", "Server", "Satellite", "Cable", "Lock").
 */

export type IconName = keyof typeof icons;

/** A Lucide icon centred on (x, y), `size` px, line style. */
export const FlatIcon: React.FC<{ name: IconName; x: number; y: number; size?: number; color?: string; stroke?: number; opacity?: number }> = ({
  name,
  x,
  y,
  size = 64,
  color = FLAT2.white,
  stroke = 2,
  opacity = 1,
}) => {
  const I = icons[name];
  return <I x={x - size / 2} y={y - size / 2} width={size} height={size} color={color} strokeWidth={stroke} opacity={opacity} absoluteStrokeWidth={false} />;
};

/** Icon on a round flat badge (badge colour + darker right half + shadow), optional label below. */
export const IconBadge: React.FC<{ name: IconName; x: number; y: number; r?: number; color?: string; iconColor?: string; label?: string; p?: number }> = ({
  name,
  x,
  y,
  r = 60,
  color = FLAT2.panelHi,
  iconColor = FLAT2.white,
  label,
  p = 1,
}) =>
  p <= 0.001 ? null : (
    <g opacity={Math.min(1, p)} transform={`translate(${x} ${y}) scale(${p}) translate(${-x} ${-y})`}>
      <circle cx={x + 4} cy={y + 7} r={r} fill={FLAT2.shadow} />
      <circle cx={x} cy={y} r={r} fill={color} />
      <path d={`M${x},${y - r} A${r},${r} 0 0 1 ${x},${y + r} Z`} fill="#000" opacity={0.12} />
      <FlatIcon name={name} x={x} y={y} size={r * 1.05} color={iconColor} stroke={2.2} />
      {label && <SvgText x={x} y={y + r + 40} text={label} size={Math.max(18, r * 0.42)} />}
    </g>
  );

// ---------- formulas (KaTeX) ----------

let katexFonts: Promise<unknown> | null = null;
const useKatexFonts = () => {
  const [handle] = React.useState(() => delayRender("KaTeX fonts"));
  React.useEffect(() => {
    katexFonts ??= Promise.all(["KaTeX_Main", "KaTeX_Math", "KaTeX_Size1", "KaTeX_Size2"].map((fam) => document.fonts.load(`40px ${fam}`))).catch(
      () => undefined,
    );
    katexFonts.then(() => continueRender(handle));
  }, [handle]);
};

/** LaTeX maths at (x, y) = its centre. In an SVG scene. `tex` e.g. "2^{8} = 256" or "\\frac{distance}{speed}". */
export const Formula: React.FC<{ tex: string; x: number; y: number; size?: number; color?: string; w?: number; h?: number; display?: boolean }> = ({
  tex,
  x,
  y,
  size = 56,
  color = FLAT2.white,
  w = 1400,
  h = 300,
  display = true,
}) => {
  useKatexFonts();
  const html = React.useMemo(() => katex.renderToString(tex, { displayMode: display, throwOnError: true, output: "html" }), [tex, display]);
  return (
    <foreignObject x={x - w / 2} y={y - h / 2} width={w} height={h}>
      <div
        style={{ width: w, height: h, display: "flex", alignItems: "center", justifyContent: "center", color, fontSize: size }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </foreignObject>
  );
};

// ---------- code (Shiki) ----------

let highlighter: Promise<HighlighterCore> | null = null;
const getHighlighter = () =>
  (highlighter ??= createHighlighterCore({
    themes: [import("shiki/themes/tokyo-night.mjs")],
    langs: [
      import("shiki/langs/bash.mjs"),
      import("shiki/langs/shellscript.mjs"),
      import("shiki/langs/powershell.mjs"),
      import("shiki/langs/json.mjs"),
      import("shiki/langs/python.mjs"),
      import("shiki/langs/javascript.mjs"),
      import("shiki/langs/http.mjs"),
      import("shiki/langs/ini.mjs"),
    ],
    engine: createJavaScriptRegexEngine(),
  }));

export type CodeLang = "bash" | "shellscript" | "powershell" | "json" | "python" | "javascript" | "http" | "ini" | "text";

const useTokens = (code: string, lang: CodeLang) => {
  const [tokens, setTokens] = React.useState<ThemedToken[][] | null>(null);
  const [handle] = React.useState(() => delayRender(`shiki ${lang}`));
  React.useEffect(() => {
    if (lang === "text") {
      setTokens(code.split("\n").map((line) => [{ content: line, offset: 0, color: "#c0caf5" }]));
      continueRender(handle);
      return;
    }
    getHighlighter().then((hl) => {
      setTokens(hl.codeToTokens(code, { lang, theme: "tokyo-night" }).tokens);
      continueRender(handle);
    });
  }, [code, lang, handle]);
  return tokens;
};

/**
 * Highlighted code in a flat window. Types itself out from `at` at `cps` characters per second (all at once if `at`
 * is undefined). `terminal` adds a "$ " prompt per command line and a terminal window bar; `highlight` = 1-based lines.
 */
export const CodeBlock: React.FC<{
  code: string;
  lang?: CodeLang;
  x: number;
  y: number;
  w?: number;
  f?: number;
  at?: number;
  cps?: number;
  fps?: number;
  size?: number;
  terminal?: boolean;
  title?: string;
  highlight?: number[];
}> = ({ code, lang = "bash", x, y, w = 1100, f = 0, at, cps = 28, fps = 24, size = 30, terminal = false, title, highlight = [] }) => {
  const tokens = useTokens(code, lang);
  const mono = `${styleFonts.jetbrainsMono()}, Consolas, monospace`;
  const lines = code.split("\n");
  const lh = size * 1.5;
  const bar = 54;
  const h = bar + 30 + lines.length * lh;
  let budget = at === undefined ? Infinity : Math.max(0, ((f - at) / fps) * cps);
  return (
    <g>
      <rect x={x + 6} y={y + 9} width={w} height={h} rx={22} fill={FLAT2.shadow} />
      <rect x={x} y={y} width={w} height={h} rx={22} fill="#1a1b2e" />
      <rect x={x} y={y} width={w} height={bar} rx={22} fill="#24253d" />
      <rect x={x} y={y + bar - 20} width={w} height={20} fill="#24253d" />
      {["#ff5f7e", "#ffc93b", "#3fd28f"].map((c, i) => (
        <circle key={c} cx={x + 34 + i * 30} cy={y + bar / 2} r={9} fill={c} />
      ))}
      {(title || terminal) && <SvgText x={x + w / 2} y={y + bar / 2 + 9} text={title ?? "terminal"} size={22} color="#8b8fb8" weight={500} />}
      <foreignObject x={x} y={y + bar + 14} width={w} height={h - bar - 14}>
        <div style={{ fontFamily: mono, fontSize: size, lineHeight: `${lh}px`, color: "#c0caf5", whiteSpace: "pre", paddingLeft: 28 }}>
          {(tokens ?? []).map((line, i) => {
            const hl = highlight.includes(i + 1);
            const prompt = terminal && !lines[i].startsWith(" ") && lines[i].trim() !== "" && !lines[i].startsWith("#");
            return (
              <div
                key={i}
                style={{
                  height: lh,
                  background: hl ? "rgba(255, 201, 59, 0.13)" : undefined,
                  borderLeft: hl ? `5px solid ${FLAT2.gold}` : "5px solid transparent",
                  marginLeft: -28,
                  paddingLeft: 23,
                }}
              >
                {prompt && <span style={{ color: FLAT2.mint }}>$ </span>}
                {line.map((t, j) => {
                  if (budget <= 0) return null;
                  const shown = t.content.slice(0, Math.max(0, Math.floor(budget)));
                  budget -= t.content.length;
                  return (
                    <span key={j} style={{ color: t.color, fontStyle: (t.fontStyle ?? 0) & 1 ? "italic" : undefined }}>
                      {shown}
                    </span>
                  );
                })}
                {(() => {
                  budget -= 1; // the newline costs one character, so lines type in order
                  return null;
                })()}
              </div>
            );
          })}
        </div>
      </foreignObject>
    </g>
  );
};
