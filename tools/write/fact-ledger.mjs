#!/usr/bin/env node
// Fact ledger: every number and date the narration says, next to where it comes from.
// Narration spells numbers out for the voice ("nineteen forty-seven", "ninety-nine percent"); this turns them back
// into values and looks for each value in the script's own plan/Sources text and in any --sources files (concept
// inventory, research notes). A number found nowhere is flagged: find a source or cut it. Exits 0 (it's a report).
//
//   node tools/write/fact-ledger.mjs <script.md> [--sources plan/Vxx-concepts.md,notes.md] [--min 13] [--out ledger.md]
// --min: ignore plain numbers below this (default 13: "two states", "eight bits" are definitions, not facts);
//        years, percentages and fractions are always checked.
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs } from "../lib/lib.mjs";

const a = parseArgs();
const file = a._[0];
if (!file || !fs.existsSync(file)) die("usage: fact-ledger.mjs <script.md> [--sources a.md,b.md] [--min 13] [--out ledger.md]");
const MIN = Number(a.min ?? 13);
const md = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const extra = String(a.sources ?? "")
  .split(",")
  .filter(Boolean)
  .map((f) => fs.readFileSync(path.resolve(f), "utf8"))
  .join("\n");
// source text = the script minus its narration blocks (plan, Sources line, on-screen notes) + the extra files
const sourceText = (md.replace(/```narration[\s\S]*?```/g, " ") + "\n" + extra).replace(/(\d),(\d{3})/g, "$1$2");

const UNITS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALES = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
const isNumWord = (w) => w in UNITS || w in TENS || w in SCALES;

/** Parse a run of number words. Handles "two hundred and fifty-six", "nineteen forty-seven" (year), "two point four". */
const parseWords = (ws) => {
  const point = ws.indexOf("point");
  if (point > 0) {
    const whole = parseWords(ws.slice(0, point)).value;
    const dec = ws
      .slice(point + 1)
      .map((w) => UNITS[w])
      .filter((x) => x !== undefined)
      .join("");
    return { value: Number(`${whole}.${dec}`), kind: "decimal" };
  }
  // year shapes: [11-99] + [1-99] with no scale word ("eighteen eighty-one", "nineteen sixty-three")
  const groups = [];
  let cur = null;
  for (const w of ws) {
    if (w === "and") continue;
    if (w in SCALES) {
      groups.push({ scale: w });
      cur = null;
      continue;
    }
    const v = UNITS[w] ?? TENS[w];
    if (cur && cur.v >= 20 && cur.v % 10 === 0 && v < 10 && !cur.done) {
      cur.v += v;
      cur.done = true;
    } else {
      cur = { v, done: v < 20 };
      groups.push(cur);
    }
  }
  if (groups.length === 2 && groups.every((g) => "v" in g) && groups[0].v >= 11 && groups[0].v <= 99 && groups[1].v >= 1 && groups[1].v <= 99)
    return { value: groups[0].v * 100 + groups[1].v, kind: "year" };
  let total = 0;
  let part = 0;
  for (const g of groups) {
    if ("v" in g) part += g.v;
    else if (g.scale === "hundred") part = (part || 1) * 100;
    else {
      total += (part || 1) * SCALES[g.scale];
      part = 0;
    }
  }
  return { value: total + part, kind: "number" };
};

const found = (v) => {
  const cands = [String(v)];
  if (typeof v === "number") {
    for (const [n, w] of [
      [1e12, "trillion"],
      [1e9, "billion"],
      [1e6, "million"],
    ])
      if (v >= n && Math.abs(Math.round((v / n) * 100) - (v / n) * 100) < 1e-6) cands.push(`${+(v / n).toFixed(2)} ${w}`);
  }
  return cands.some((c) => new RegExp(`(^|[^\\d.])${c.replace(/\./g, "\\.")}([^\\d]|$)`, "i").test(sourceText));
};

const rows = [];
const blocks = [...md.matchAll(/```narration\n([\s\S]*?)```/g)];
for (const b of blocks) {
  const scene = (b[1].match(/##\s*scene:\s*(\S+)/) ?? [])[1] ?? "?";
  const text = b[1]
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join(" ")
    .replace(/\[(beat|pause [\d.]+)\]/g, " ");
  const sentences = text.split(/(?<=[.?!])\s+/).filter((s) => s.trim());
  for (const sent of sentences) {
    const toks =
      sent
        .toLowerCase()
        .replace(/-/g, " ")
        .match(/[a-z]+|\d[\d,.]*\d|\d|[,;:]/g) ?? []; // punctuation ends a number
    const facts = [];
    for (let i = 0; i < toks.length; i++) {
      if (/^\d/.test(toks[i])) {
        facts.push({ value: Number(toks[i].replace(/,/g, "")), kind: "number", said: toks[i], i });
        continue;
      }
      const aScale = toks[i] === "a" && (toks[i + 1] ?? "") in SCALES; // "a hundred and twenty-eight"
      if (!aScale && (!isNumWord(toks[i]) || toks[i] in SCALES)) continue;
      let j = aScale ? i + 1 : i;
      const run = aScale ? ["one"] : [];
      while (
        j < toks.length &&
        (isNumWord(toks[j]) ||
          (toks[j] === "point" && isNumWord(toks[j + 1] ?? "")) ||
          (toks[j] === "and" && /^(hundred|thousand)$/.test(run[run.length - 1] ?? "") && isNumWord(toks[j + 1] ?? "")))
      )
        run.push(toks[j++]);
      // a bit pattern read aloud ("zero one zero zero one zero zero zero")
      if (run.length >= 4 && run.every((w) => w === "zero" || w === "one")) {
        const bits = run.map((w) => (w === "zero" ? "0" : "1")).join("");
        facts.push({ value: bits, kind: "bits", said: run.join(" "), i });
        i = j - 1;
        continue;
      }
      // "two thirds" style fractions
      if (run.length === 1 && /^(thirds?|quarters?|halves|half)$/.test(toks[j] ?? "")) {
        const den = { third: 3, thirds: 3, quarter: 4, quarters: 4, half: 2, halves: 2 }[toks[j]];
        facts.push({ value: Math.round((UNITS[run[0]] / den) * 1000) / 1000, kind: "fraction", said: `${run[0]} ${toks[j]}`, i, frac: [UNITS[run[0]], den] });
        i = j;
        continue;
      }
      const p = parseWords(run);
      facts.push({ ...p, said: run.join(" "), i });
      i = j - 1;
    }
    for (const fct of facts) {
      const next = toks[fct.i + fct.said.split(" ").length] ?? "";
      const pct = next === "percent";
      if ((fct.kind === "number" || fct.kind === "year") && !pct && typeof fct.value === "number" && fct.value < MIN) continue;
      // a percentage must appear AS a percentage in the sources (a bare "83" inside a hex address isn't a source)
      let ok = pct ? new RegExp(`(^|[^\\d.])${fct.value}\\s*(%|percent)`, "i").test(sourceText) : found(fct.value);
      if (fct.kind === "fraction")
        ok = new RegExp(`${["", "", "½", "⅔", "¾"][fct.frac[1]] || "∅"}|${fct.frac[0]}/${fct.frac[1]}|${fct.said.replace(" ", "[- ]")}`, "i").test(sourceText);
      rows.push({
        scene,
        value: fct.kind === "fraction" ? `${fct.frac[0]}/${fct.frac[1]}` : `${fct.value}${pct ? " %" : ""}`,
        said: fct.said,
        kind: pct ? "percent" : fct.kind,
        ok,
        sent,
      });
    }
  }
}

const missing = rows.filter((r) => !r.ok);
const report = [
  `# Fact ledger — ${path.basename(file)}`,
  "",
  `${rows.length} numbers/dates in the narration · ${missing.length} not found in the sources${a.sources ? ` (+ ${a.sources})` : ""}`,
  "",
  "| | scene | value | said as | in the sentence |",
  "|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.ok ? "✔" : "⚠"} | ${r.scene} | ${r.value} | ${r.said} | ${r.sent.slice(0, 110).replace(/\|/g, "/")} |`),
  "",
].join("\n");
const out = a.out ? path.resolve(a.out) : file.replace(/\.md$/, "") + ".facts.md";
fs.writeFileSync(out, report);
for (const r of missing) console.log(`⚠ ${r.scene}: ${r.value} ("${r.said}") not in the sources — ${r.sent.slice(0, 90)}`);
console.log(`✔ fact ledger: ${rows.length} facts, ${missing.length} unsourced → ${out}`);
