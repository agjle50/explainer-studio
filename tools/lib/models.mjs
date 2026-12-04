// Which model tier a workflow step needs (docs/guide/MODELS.md), for es next. Judgement wins: a step that mixes a
// render with the user's notes is judgement work, so it gets the top tier.

export const TIERS = {
  top: "Opus 5.5 (Fable 5.2 if it keeps missing)",
  mid: "Sonnet 5.5",
  small: "Haiku 5.5",
};

const JUDGEMENT =
  /\b(brief|plan|series|script|concept|story|design|style|scene|layout|notes?|feedback|review|decid|choose|voice interview|look|polish|fix(es)?)\b/i;
const EXACT = /\b(fact[- ]?check|facts|lint|warnings?|cue phrases?|pronunciation|typo)\b/i;
const ROUTINE = /\b(render|preview|voic(e|ing)|words|revoice|music|stills|qa|audit|check|setup|upload|publish|sync)\b/i;

/** { tier, model, helper } for a next-step description; helper is the agent to hand it to, or null for the main chat. */
export function tierFor(step) {
  const s = String(step ?? "");
  if (JUDGEMENT.test(s)) return { tier: "top", model: TIERS.top, helper: null };
  if (EXACT.test(s)) return { tier: "mid", model: TIERS.mid, helper: /fact/i.test(s) ? "es-researcher" : "es-fixer" };
  if (ROUTINE.test(s)) return { tier: "small", model: TIERS.small, helper: "es-runner" };
  return { tier: "top", model: TIERS.top, helper: null }; // unknown: never under-power a step
}

/** One line for es next. */
export const modelLine = (step) => {
  const t = tierFor(step);
  return `  model: ${t.tier} · ${t.model}${t.helper ? ` · hand it to ${t.helper}` : " · the main conversation"} (docs/guide/MODELS.md)`;
};
