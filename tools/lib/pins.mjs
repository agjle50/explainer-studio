// Remotion packages must all be the kit's exact version: two Remotions in one project break rendering and the kit's
// tests ("Multiple versions of Remotion detected"). create-video's template installs some at their latest.

/** Names of remotion / @remotion/* packages in `deps` that aren't at version `rv` (exactly). */
export const unpinnedRemotion = (deps, rv) => Object.keys(deps ?? {}).filter((n) => (n === "remotion" || n.startsWith("@remotion/")) && deps[n] !== rv);
