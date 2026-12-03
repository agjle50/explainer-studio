# explainer-jobs

Live progress bars for Explainer Studio in a pane beside the chat. Every long job the framework runs (a render, a
preview, voicing, a motion-ad render, a queued job) writes a small progress file to `~/.explainer-studio/jobs/`; this
mod reads them every two seconds and shows one bar per running job with its step, percent, detail and time left.
Stalled jobs (no update for two minutes, for example a sleeping laptop) show in yellow, failed ones in red, and jobs
that finished in the last six hours are listed underneath. The pane opens by itself when a job starts, a short summary
sits in the status line while one runs, and `/jobs` opens the pane any time. No setup: it reads what the framework
already writes.

To install it in Claude Code for good: copy this folder into a plugin directory you load (for example with
`--plugin-dir`, or `CLAUDE_CODE_PLUGIN_DIRS`), or let an agent that writes mods put it in its mods folder.
