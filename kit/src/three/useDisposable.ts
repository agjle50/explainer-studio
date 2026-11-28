import { useEffect, useMemo } from "react";

/**
 * useMemo for GPU resources (geometries, materials, textures) that must be freed.
 * When `deps` change (e.g. every frame for an animated path) the previous object is
 * disposed after the new one is committed, and the last one is disposed on unmount.
 * Without this, per-frame `new THREE.TubeGeometry(...)` leaks GPU memory for the whole
 * render chunk (found in the 2026-11-26 audit).
 */
export const useDisposable = <T extends { dispose: () => void }>(factory: () => T, deps: unknown[]): T => {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const obj = useMemo(factory, deps);
  useEffect(() => () => obj.dispose(), [obj]);
  return obj;
};
