#!/usr/bin/env node
// Script linter: checks a video script (scripts/Vxx-*.md) against docs/guide/CRAFT.md BEFORE it is voiced.
//
//   node script-lint.mjs <script.md> [--wpm 150] [--pause-scale 1.3] [--out report.md]
//
// ERROR (exit 1): no **Sources:** line · no narration blocks.
// WARN (a human decides): hook (no question / turn in the first ~30 s) · scenes with no turn ("and… and… and",
//   Olson's ABT; recap/mistakes/intro scenes are lists by design) · sentences > 25 words (hard to follow by ear) ·
//   one- and two-word sentences (TTS risk) · chapters > 4 min
//   (segmenting) · on-screen text that repeats the narration (redundancy) · no misconception moment · no ending (payoff or recap).
// WARN "sounds like AI" (docs/guide/NARRATION.md): stock AI phrases and vocabulary · staccato runs of tiny sentences ·
//   too many [beat]s · monotone sentence rhythm · "X, Y, and Z" triads everywhere · "Q? [beat] One-word answer." reveals
//   used as a tic · too many "in episode N" forward references · cringe YouTube habits (hey guys, hype, "obviously") ·
//   "imagine…" as a tic · spoken markers ("so / okay / now") used as filler.
// INFO: estimated length per scene + total (words ÷ wpm + written pauses), so pacing is visible before voicing.
import fs from "node:fs";
import path from "node:path";
import { die, parseArgs } from "../lib/lib.mjs";

const a = parseArgs();
const file = a._[0];
if (!file || !fs.existsSync(file)) die("usage: script-lint.mjs <script.md> [--wpm 150] [--pause-scale 1.3] [--out report.md]");
const WPM = Number(a.wpm ?? 150);
const PS = Number(a["pause-scale"] ?? 1.3);
const md = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const out = [];
const add = (level, where, msg) => out.push({ level, where, msg });

// ---- parse: scene sections (## Scene N · Title) with their On screen text and narration block
const sections = md.split(/\n(?=## Scene )/).slice(1);
const scenes = sections.map((sec) => {
  const title = (sec.match(/^## Scene\s+[^\n·:]*[·:.-]\s*(.+?)\s*(\(≈.*\))?\n/) ?? [])[1] ?? sec.split("\n")[0];
  const narr = [...sec.matchAll(/```narration\n([\s\S]*?)```/g)].map((m) => m[1]).join("\n");
  const id = (narr.match(/##\s*scene:\s*(\S+)/) ?? [])[1] ?? "?";
  const onScreen = (sec.match(/\*\*On screen:\*\*([^\n]*(?:\n(?!\*\*|```|##)[^\n]*)*)/) ?? [])[1] ?? "";
  const text = narr
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");
  return { title, id, text, onScreen };
});
if (!scenes.length || !scenes.some((s) => s.text.trim())) die(`${file}: no "## Scene" sections with \`\`\`narration blocks`);
if (!/\*\*Sources?:\*\*/.test(md)) add("ERROR", "header", "no **Sources:** line — every factual claim needs a source (CRAFT §3)");
if (!/\*\*Depth:\*\*\s*(maximum|focused)/i.test(md))
  add("WARN", "header", "no **Depth:** maximum | focused line — ask the user how deep to go, then write the concept inventory (NARRATION §2b)");

const words = (t) => (t.replace(/\[(beat|pause [\d.]+)\]/g, " ").match(/[A-Za-z0-9'’%.-]+/g) ?? []).filter((w) => /[A-Za-z0-9]/.test(w));
const sentencesOf = (t) =>
  t
    .replace(/\[(beat|pause [\d.]+)\]/g, " ")
    .replace(/\n+/g, " ")
    .split(/(?<=[.?!>])\s+(?=["“‘(\[<]?[A-Z0-9<])/) // "<" = template placeholders
    .map((s) => s.trim())
    .filter(Boolean);
const TURN = /\b(but|yet|however|instead|except|so|therefore|which means|that's why|that is why|because|until|unless|turns out|actually)\b/i;
// Stock phrases that make narration sound machine-written (docs/guide/NARRATION.md §3; Wikipedia "Signs of AI writing" + V1).
const AI_PHRASES = [
  [/\bdelv(e|es|ing)\b/i, "delve"],
  [/\btapestry\b/i, "tapestry"],
  [/\b(a|is a|stands as a) testament\b/i, "testament"],
  [/\bpivotal\b/i, "pivotal"],
  [/\bunderscor(e|es|ing)\b/i, "underscore"],
  [/\bshowcas(e|es|ing)\b/i, "showcase"],
  [/\bvibrant\b/i, "vibrant"],
  [/\bintricate|intricacies\b/i, "intricate"],
  [/\bmultifaceted\b/i, "multifaceted"],
  [/\b(digital|ever-evolving|evolving|modern|tech) landscape\b/i, '"… landscape"'],
  [/\bseamless(ly)?\b/i, "seamless"],
  [/\bharness(es|ing)?\b/i, "harness"],
  [/\bunlock(s|ing)? (the|a|new|its)\b/i, "unlock"],
  [/\bgame[- ]changer\b/i, "game-changer"],
  [/\brevolutioni[sz]e/i, "revolutionize"],
  [/\bever-evolving\b/i, "ever-evolving"],
  [/\brealm of\b/i, "realm of"],
  [/\bembark/i, "embark"],
  [/\b(let's|let us) dive\b|\bdive (right )?in(to)?\b|\bdeep dive\b/i, "dive in / deep dive"],
  [/\bbuckle up\b/i, "buckle up"],
  [/\bhere'?s the (kicker|thing|twist|catch)\b/i, "here's the kicker/thing/twist"],
  [/\bhere'?s where it gets\b/i, "here's where it gets…"],
  [/\bhere'?s the part (people|most people|everyone) miss/i, "here's the part people miss"],
  [/\blet that sink in\b/i, "let that sink in"],
  [/\bit'?s (important|worth|crucial) (to note|noting|to remember)\b/i, "it's important/worth noting"],
  [/\bin (conclusion|summary)\b/i, "in conclusion/summary"],
  [/\bat its core\b/i, "at its core"],
  [/\bin (today'?s|a) (digital |modern |fast-paced )?world\b/i, "in today's world"],
  [/\bthe (magic|beauty) of\b/i, "the magic/beauty of"],
  [/\bplays? an? (crucial|vital|pivotal|key|important) role\b/i, "plays a crucial role"],
  [/\b(serves|stands) as\b/i, 'serves/stands as (say "is")'],
  [/\bnot only\b[^.?!]*\bbut also\b/i, "not only… but also"],
  [/\b(it'?s|it is|that'?s|this is) not (just )?(a |an |the )?\w+( \w+)?[,;:—–-]+\s*(it'?s|it is|that'?s|this is)\b/i, "\"it's not X, it's Y\""],
  [/\bisn'?t just\b/i, "isn't just"],
  [/\block it in\b/i, "lock it in"],
  [/\bpicture this\b/i, "picture this"],
  [/\benter:/i, '"Enter: X"'],
  [/\bsimply put\b/i, "simply put"],
  [/\bwhether you'?re\b/i, "whether you're…"],
  [/\b(fascinating|mind-blowing|incredible journey)\b/i, "fascinating / mind-blowing"],
  // cringe YouTube habits (NARRATION §3c)
  [/\bhey (guys|everyone|there)\b|\bwhat'?s up,? (guys|everyone)\b/i, "hey guys / what's up (cringe opener)"],
  [/\bsmash (that|the) like\b|\b(like and subscribe|make sure (to|you) subscribe|hit (that|the) bell)\b/i, "like & subscribe (cringe)"],
  [/\bwithout further ado\b/i, "without further ado"],
  [/\bin (this|today'?s) video,? (we|i)('ll| will| are going to)\b/i, '"in this video we will…" (show it, don\'t announce it)'],
  [/\byou won'?t believe\b/i, "you won't believe"],
  [
    /\bmind[ =-]*blown\b|\bplot twist\b|\bspoiler alert\b|\bfun fact\b|\bbut wait,? there'?s more\b|\bthe rest is history\b|\bstay tuned\b/i,
    "mind blown / plot twist / fun fact / stay tuned",
  ],
  [/\b(literally insane|insane|crazy|literally)\b/i, "insane / crazy / literally (hype words)"],
  [/\b(obviously|as you can (clearly )?see|simple,? right)\b/i, "obviously / as you can see / simple, right? (talks down)"],
  [/\bever wondered\b|\bhave you ever wondered\b/i, '"ever wondered…?" opener'],
  [/\b(um|uh|erm)\b/i, 'um / uh (TTS makes fillers sound fake; use a pause or "well")'],
  // humanizer patterns (staging instead of stating)
  [/[—–]|\s--\s/, "em/en dash (pick a comma, full stop or colon; TTS reads dashes as odd pauses)"],
  [/\bquietly\b/i, "quietly"],
  [/(^|[.?!]\s+)(honestly|look|real talk)[?!.]/im, 'staged "Honestly?" / "Look." opener'],
  [
    /\bthe real (question|win|story|point|answer)\b|\bwhat really matters\b|\bthe heart of the matter\b/i,
    '"the real question / what really matters" (sounds deep, says nothing)',
  ],
  [/\bthat'?s the (whole )?(point|beauty|magic)\b|\bthat distinction matters\b|\bread that again\b/i, 'one-line closer ("that\'s the point")'],
  // humanizer v4.0.0 (vendor/humanizer/SKILL.md), narration-relevant patterns: NARRATION §3a
  [/\b(every|each)\. (single|one)\. \w+/i, '§2 dramatic emphasis ("every. single. day.")'],
  [/\b(the deeper issue|in reality|the (language|currency|architecture) of)\b/i, "§3 saying that sounds deep"],
  [
    /\b(let'?s (explore|break (this|it) down|be honest)|here'?s what you need to know|the thing is|heads up|quick note|the hard part is|the part that matters is)\b/i,
    '§4 staged run-up ("let\'s break this down", "the thing is")',
  ],
  [
    /\b(to be clear|don'?t get me wrong|this is not to say|a tempting approach|one might be tempted|an obvious approach would be|it would be easy to just|i'?m not saying)\b/i,
    '§5 arguing with no one ("to be clear", "don\'t get me wrong")',
  ],
  [/\b(could potentially|might arguably|may possibly|it'?s also possible that|in some cases it may)\b/i, "§9 stacked qualifiers (could potentially …)"],
  [
    /\b(additionally|bolstered|garner(s|ed)?|interplay|enhanc(e|es|ing)|align(s)? with|enduring|valuable|vibrant|crucial)\b/i,
    "§12 overused AI word (additionally / crucial / enhance / valuable …)",
  ],
  [
    /\b(setting the stage for|reflects? a broader|indelible mark|evolving landscape|continues to thrive|a step in the right direction|the future looks bright|exciting times ahead|(enduring|lasting) legacy|marks? a (shift|turning point))\b/i,
    "§13 inflated significance (setting the stage for / exciting times ahead …)",
  ],
  [
    /, (highlighting|underscoring|emphasi[sz]ing|reflecting|symboli[sz]ing|showcasing|cultivating|encompassing)\b/i,
    '§15 ", highlighting / reflecting …" -ing rider (say the concrete consequence)',
  ],
  [
    /\b(profound|nestled|in the heart of|groundbreaking|renowned|breathtaking|stunning|diverse array|must-see|exemplifies)\b/i,
    "§16 sales language (groundbreaking / stunning / renowned …)",
  ],
  [
    /\b(experts (argue|agree|say|believe)|observers have|industry reports|some critics|several publications|studies show)\b/i,
    "§17 borrowed authority (name the source or cut it)",
  ],
  [/\b(functions as|operates as|boasts)\b/i, '§18 avoiding is/has ("functions as", "boasts")'],
  [/\b(i hope this helps|great question|let me know|of course!|certainly!)\b/i, "§22 chatbot residue"],
  [
    /\b(as of my last|based on (the )?available information|it is believed that|while specific details are limited|not (widely|publicly) (documented|available))\b/i,
    "§23 knowledge-limit disclaimer",
  ],
  [/\bas (shown|seen) (below|above)\b|\bin this (section|video),? (we|i)\b/i, "§25 talking about the video instead of its subject"],
];
// "Imagine…" is fine once or twice; as every opener it's a tic.
const IMAGINE = /\bimagine\b/gi;
// humanizer §7: three sentences in a row starting with the same word ("It… It… It…")
const firstWord = (t) => (t.match(/^["“‘(]*([A-Za-z']+)/) ?? [])[1]?.toLowerCase();
const MISCONCEPTION = /\b(people think|you might think|common mistake|mistakes?|myth|misconception|it's not|isn't|wrong|actually)\b/i;
const secs = (t) => {
  const w = words(t).length;
  const beats = (t.match(/\[beat\]/g) ?? []).length * 0.45 * PS;
  const pauses = [...t.matchAll(/\[pause ([\d.]+)\]/g)].reduce((x, m) => x + Number(m[1]), 0);
  const paras = (t.trim().match(/\n\s*\n/g) ?? []).length * 0.75 * PS;
  const sents = sentencesOf(t).length * 0.32 * PS;
  return (w / WPM) * 60 + beats + pauses + paras + sents;
};

let total = 0;
const timeline = [];
for (const [k, s] of scenes.entries()) {
  const where = `Scene ${k} (${s.id})`;
  const dur = secs(s.text);
  timeline.push([s.id, s.title, total, dur]);
  total += dur;
  const sents = sentencesOf(s.text);
  for (const t of sents) {
    const n = words(t).length;
    if (n === 1)
      add(
        "WARN",
        where,
        `one-word sentence "${t}" — Kokoro garbles these, Chatterbox sometimes; keep it only if it's a deliberate beat, then check by ear (LESSONS)`,
      );
    else if (n === 2) add("WARN", where, `two-word sentence "${t}" — check it by ear after voicing`);
    if (n > 25) add("WARN", where, `${n}-word sentence — hard to follow by ear; split it: "${t.slice(0, 70)}…"`);
  }
  const listScene = /recap|check yourself|mistakes|intro|next time|summary/i.test(`${s.title} ${s.id}`); // lists by design
  if (!listScene && sents.length >= 6 && !TURN.test(s.text))
    add("WARN", where, 'no turn ("but / so / therefore / because…") — reads as "and… and… and" (ABT, CRAFT §14)');
  // ---- sounds human? (docs/guide/NARRATION.md)
  const nWords = words(s.text).length;
  const beatsN = (s.text.match(/\[beat\]/g) ?? []).length;
  if (nWords >= 60 && beatsN / nWords > 0.035)
    add("WARN", where, `${beatsN} [beat]s in ${nWords} words — people pause for meaning, not after every line; keep beats for reveals (NARRATION §4)`);
  const lens = sents.map((t) => words(t).length);
  const tiny = sents.map((t, i) => lens[i] <= 4 && !t.includes("<")); // "<…>" = template placeholder
  for (let i = 0; i + 2 < tiny.length; i++)
    if (tiny[i] && tiny[i + 1] && tiny[i + 2]) {
      add("WARN", where, `staccato run "${sents.slice(i, i + 3).join(" ")}" — three tiny sentences in a row sounds like an ad; join them (NARRATION §3)`);
      break;
    }
  for (let i = 0; i + 2 < sents.length; i++) {
    const w0 = firstWord(sents[i]);
    if (w0 && !["and", "but", "so"].includes(w0) && w0 === firstWord(sents[i + 1]) && w0 === firstWord(sents[i + 2])) {
      add("WARN", where, `three sentences in a row start with "${w0}" — vary or merge them (humanizer §7, NARRATION §3a)`);
      break;
    }
  }
  if (lens.length >= 8) {
    const mean = lens.reduce((x, y) => x + y, 0) / lens.length;
    const sd = Math.sqrt(lens.reduce((x, y) => x + (y - mean) ** 2, 0) / lens.length);
    if (sd < 3.5)
      add("WARN", where, `monotone rhythm (sentence lengths ${mean.toFixed(0)} ± ${sd.toFixed(1)} words) — mix long and short sentences (NARRATION §4)`);
  }
  // a real list: three short items (1–2 words each) that ends the clause ("red, green and blue.")
  const triads = (s.text.match(/\b[\w'-]+(?: [\w'-]+)?, [\w'-]+(?: [\w'-]+)?,? (and|or) [\w'-]+(?: [\w'-]+)?(?=[.,;:!?)]|\s*$)/gim) ?? []).length;
  if (nWords >= 80 && triads / nWords > 1 / 150)
    add("WARN", where, `${triads} "X, Y, and Z" lists in ${nWords} words — triads everywhere is an AI tell; give one example properly (NARRATION §3)`);
  if (dur > 240) add("WARN", where, `≈ ${(dur / 60).toFixed(1)} min — longer than a 2–4 min chapter; consider splitting (segmenting, CRAFT §1)`);
  // redundancy: a run of ≥ 8 narration words repeated verbatim on screen
  const ow = words(s.onScreen.replace(/[`*]/g, " ")).map((w) => w.toLowerCase());
  const nw = words(s.text).map((w) => w.toLowerCase());
  const grams = new Set(nw.map((_, i) => nw.slice(i, i + 8).join(" ")).filter((g) => g.split(" ").length === 8));
  if (ow.some((_, i) => grams.has(ow.slice(i, i + 8).join(" "))))
    add("WARN", where, "on-screen text repeats ≥ 8 words of the narration — show labels/values, not the sentence (redundancy, CRAFT §1)");
}

// AI phrases + script-wide tics
const all = scenes.map((s) => s.text).join("\n");
for (const [re, name] of AI_PHRASES) {
  const hits = scenes.filter((s) => re.test(s.text)).map((s) => s.id);
  if (hits.length) add("WARN", `scene ${[...new Set(hits)].join(", ")}`, `sounds fake: ${name} — say it the way you'd say it to a friend (NARRATION §3)`);
}
const reveals = (all.match(/\?\s*(\[beat\]|\[pause [\d.]+\])?\s*[A-Z][\w'-]*( [\w'-]+)?\./g) ?? []).length;
if (reveals > 3) add("WARN", "script", `${reveals} "Question? [beat] Short answer." reveals — great once or twice, a tic after that (NARRATION §3)`);
const fwd = (all.match(/\b(in|until|by) episode \w+(-\w+)?/gi) ?? []).length;
if (fwd > 4) add("WARN", "script", `${fwd} "in episode N" forward references — each one tells the viewer "not now"; keep the two that matter (NARRATION §2)`);
const imagines = (all.match(IMAGINE) ?? []).length;
if (imagines > 2) add("WARN", "script", `${imagines} × "imagine…" — fine once or twice, a tic after that (NARRATION §3c)`);
// spoken markers ("Okay, so…", "Now,", "Well,") make it sound like talking; too many and it sounds like filler
const markers = (all.match(/(^|[.?!]\s+)(so|okay|ok|now|well|right|anyway|alright)\b[,]?/gim) ?? []).length;
const allWords = words(all).length;
if (allWords >= 300 && markers / allWords > 1 / 60)
  add(
    "WARN",
    "script",
    `${markers} sentence-opening "so / okay / now / well…" in ${allWords} words — natural in moderation, filler when every other line (NARRATION §3b)`,
  );

// hook: a question or a turn in roughly the first 30 s of narration (after a series intro)
const first = scenes.find((s) => !/intro/i.test(s.id)) ?? scenes[0];
const firstWords = words(first.text)
  .slice(0, Math.round((WPM * 30) / 60))
  .join(" ");
if (!/\?/.test(first.text.slice(0, 400)) && !TURN.test(firstWords) && !/\bisn'?t\b/i.test(firstWords))
  add("WARN", `Scene (${first.id})`, "hook: no question or turn in the first ~30 s — open a curiosity gap that matches the title (CRAFT §2, §14)");
if (!scenes.some((s) => MISCONCEPTION.test(s.text) || /mistake|myth/i.test(s.title)))
  add("WARN", "script", "no misconception moment — confronting a common wrong idea teaches better than a clean explanation alone (CRAFT §14)");
if (!scenes.slice(-3).some((s) => /recap|check yourself|summary|review|payoff|ending/i.test(s.title + " " + s.id)))
  add("WARN", "script", "no ending: close with the story's payoff (answer the opening question) or a recap (CRAFT §2, NARRATION §2)");
if (scenes.length < 3) add("WARN", "script", "fewer than 3 scenes — YouTube shows chapters only with ≥ 3");

const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
const errors = out.filter((o) => o.level === "ERROR").length;
const report = [
  `# Script lint — ${path.basename(file)}`,
  "",
  `≈ ${fmt(total)} narration at ${WPM} wpm, pauses ×${PS} · ${scenes.length} scenes · ${errors} error(s), ${out.length - errors} warning(s)`,
  "",
  "| | where | finding |",
  "|---|---|---|",
  ...(out.length ? out.map((o) => `| ${o.level} | ${o.where} | ${o.msg.replace(/\|/g, "/")} |`) : ["| ✔ | — | no findings |"]),
  "",
  "| scene | title | starts | length |",
  "|---|---|---|---|",
  ...timeline.map(([id, t, s, d]) => `| ${id} | ${t} | ${fmt(s)} | ${fmt(d)} |`),
  "",
].join("\n");
if (a.out) fs.writeFileSync(path.resolve(a.out), report);
for (const o of out) console.log(`${o.level === "ERROR" ? "✖" : "⚠"} ${o.where}: ${o.msg}`);
console.log(`≈ ${fmt(total)} at ${WPM} wpm · ${scenes.length} scenes · ${errors} error(s), ${out.length - errors} warning(s)${a.out ? ` → ${a.out}` : ""}`);
if (errors) process.exit(1);
