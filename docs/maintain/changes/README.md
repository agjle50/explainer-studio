# Change fragments

One small file per change, written with `node tools/changes.mjs add "Title" "What changed and why"`. They never
conflict (each change has its own file). At release the maintainer runs `node tools/changes.mjs release minor`
(or patch / major), which folds them into `docs/maintain/CHANGELOG.md` under a new version and bumps `VERSION`.
Don't edit `VERSION` or the top of `CHANGELOG.md` by hand.
