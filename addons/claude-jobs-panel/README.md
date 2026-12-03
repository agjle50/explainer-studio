# explainer-jobs

Live progress bars for Explainer Studio in a pane beside the chat. Every long job the framework runs (a render, a
preview, voicing, a motion-ad render, a queued job) writes a small progress file to `~/.explainer-studio/jobs/`; this
mod reads them every two seconds and shows one bar per running job with its step, percent, detail and time left.
Stalled jobs (no update for two minutes, for example a sleeping laptop) show in yellow, failed ones in red, and jobs
that finished in the last six hours are listed underneath. The pane opens by itself when a job starts, a short summary
sits in the status line while one runs, and `/jobs` opens the pane any time. No setup: it reads what the framework
already writes.

Install it once and every Claude Code session has it. The framework repo is its own plugin marketplace:

    /plugin install explainer-jobs --marketplace agjle50/explainer-studio

or, from a local clone: `claude plugin marketplace add <path to explainer-studio>` then
`claude plugin install explainer-jobs@explainer-studio --scope user`. Claude Code installs a copy, so after changing
this folder: bump `version` in `.claude-plugin/plugin.json`, then run `claude plugin marketplace update explainer-studio`
and `claude plugin update explainer-jobs@explainer-studio`, and restart Claude Code.
