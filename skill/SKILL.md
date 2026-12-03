---
name: explainer-studio
description: Make narrated, animated explainer videos and video courses (flat motion graphics or 3D, with voice, music, sound effects, captions) with the Explainer Studio framework at {{STUDIO}} (Remotion + three.js + local TTS). Use when the user asks to make, plan, script, continue, render, review or fix an explainer / educational video, course, Short or animated lesson, to turn notes into videos, or to add assets, tools or styles to the framework.
---

# Explainer Studio

The framework at `{{STUDIO}}` has one operating manual for every agent: **read `{{STUDIO}}/AGENTS.md` first** and
follow it (start sequence, the user's rules, task → command → doc, token habits). Then `{{STUDIO}}/local/RULES.md` if
it exists: this user's own rules override the defaults.

Run everything through the one command: `node {{STUDIO}}/es.mjs <command>` (`es help` lists them; inside a project
folder it fills in `--project`). Continuing a project: `es next`. Framework health: `es audit`. Long jobs show live in the `explainer-jobs` pane
(`/jobs`), so don't repeat their progress in chat except at step changes.

This file is generated from `skill/SKILL.md` in the framework (`es setup --skill` installs it); keep the real content
in AGENTS.md so every agent reads the same rules.
