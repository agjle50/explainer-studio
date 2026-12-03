import React from "react";
import { createPortal } from "react-dom";
import { useCurrentFrame } from "remotion";
import { Sfx, type SfxName } from "./audio";
import type { LibSfxName } from "./sfxLibrary";

/**
 * Automatic foley: the kit's animated pieces make their own small sounds (a pop-in pops, a label ticks, a cut swishes,
 * a camera zoom whooshes, a path drawing hums with data), so a scene sounds finished without placing every sound by
 * hand. Opt-in per video: wrap the video in <Foley> (off by default so hand-mixed videos never double up).
 *
 *   <Foley volume={0.8}> …scenes… </Foley>     turn it on (volume scales every foley sound)
 *   <Foley off>                                  explicitly off for a section
 *   <FoleySound role="success" at={f0} />        one role-based sound anywhere (inside SVG too)
 *
 * Which components sound: Shots (cut), ZoomThrough (zoom), LabelSet (label per label), DrawPath (draw),
 * Popped with `at` (pop). Roles pick from pools of house + library sounds (docs/guide/SOUND.md); the pick is seeded by the
 * cue frame, so it's stable across renders and neighbours differ. Sounds render through a portal into a hidden
 * container outside any SVG.
 */
export type SoundName = SfxName | LibSfxName;
export type FoleyRole = "pop" | "label" | "cut" | "zoom" | "draw" | "success" | "error" | "data" | "type";

export const FOLEY_ROLES: Record<FoleyRole, { pool: SoundName[]; volume: number; lead?: number }> = {
  pop: {
    pool: ["pop", "lib/ui-click/select-01", "lib/ui-click/select-03", "lib/ui-click/select-05", "lib/ui-confirm/pluck-01", "lib/ui-confirm/pluck-02"],
    volume: 0.22,
  },
  label: { pool: ["tick-label", "lib/ui-click/tick-01", "lib/ui-click/tick-02", "lib/ui-click/tick-03", "lib/ui-click/click-03"], volume: 0.18 },
  cut: { pool: ["whoosh-soft"], volume: 0.18, lead: 4 },
  zoom: { pool: ["whoosh-camera"], volume: 0.22, lead: 2 },
  draw: { pool: ["packet-travel", "lib/data/phaser-up-01", "lib/data/phaser-up-03", "lib/data/two-tone-01"], volume: 0.14 },
  success: { pool: ["arrive-chime", "lib/ui-confirm/confirmation-01", "lib/ui-confirm/confirmation-02", "lib/ui-confirm/glass-01"], volume: 0.3 },
  error: { pool: ["error-buzz", "lib/ui-error/error-01", "lib/ui-error/error-03", "lib/ui-error/glitch-01"], volume: 0.3 },
  data: { pool: ["blip-data", "lib/data/tone-01", "lib/data/high-up-01", "lib/data/pep-sound-01", "lib/data/pep-sound-02"], volume: 0.16 },
  type: { pool: ["click-soft", "lib/ui-click/switch-01", "lib/ui-click/switch-04", "lib/ui-click/click-01"], volume: 0.14 },
};

type Ctx = { on: boolean; volume: number; host: HTMLElement | null };
const FoleyContext = React.createContext<Ctx>({ on: false, volume: 1, host: null });
export const useFoley = () => React.useContext(FoleyContext);

/** Turns automatic foley on (or `off`) for everything inside. */
export const Foley: React.FC<{ children: React.ReactNode; volume?: number; off?: boolean }> = ({ children, volume = 1, off }) => {
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  return (
    <FoleyContext.Provider value={{ on: !off, volume, host }}>
      {children}
      <div ref={setHost} style={{ display: "none" }} />
    </FoleyContext.Provider>
  );
};

/**
 * Stable pick from a pool that never gives the same sound for neighbouring seeds: even seeds pick from the pool's
 * even positions, odd seeds from its odd positions (two disjoint halves), hashed within the half. For a run of cues,
 * pass consecutive seeds (their index), as LabelSet and Shots do.
 */
export const pickSound = (pool: readonly SoundName[], seed: number): SoundName => {
  if (pool.length < 2) return pool[0];
  const s = Math.round(seed);
  const half = pool.filter((_, i) => i % 2 === ((s % 2) + 2) % 2);
  const h = Math.floor(Math.abs(Math.sin(s * 12.9898 + 78.233) * 43758.5453));
  return half[h % half.length];
};

/**
 * One role-based sound at frame `at` of the current Sequence (when `f` is given, `at` is in the same frame space as
 * `f`, e.g. a scene frame passed down as a prop). Silent unless inside an enabled <Foley>.
 */
export const FoleySound: React.FC<{ role: FoleyRole; at: number; f?: number; seed?: number; volume?: number; name?: SoundName }> = ({
  role,
  at,
  f,
  seed,
  volume = 1,
  name,
}) => {
  const ctx = useFoley();
  const now = useCurrentFrame();
  if (!ctx.on || !ctx.host) return null;
  const r = FOLEY_ROLES[role];
  const off = f === undefined ? 0 : now - f;
  const s = name ?? pickSound(r.pool, seed ?? Math.round(at));
  return createPortal(
    <Sfx name={s} at={Math.max(0, at + off - (r.lead ?? 0))} volume={r.volume * volume * ctx.volume} rate={0.94 + ((Math.round(at) * 7) % 13) / 100} />,
    ctx.host,
  );
};
