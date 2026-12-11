// Property tests without a dependency: a seeded generator and forAll. Each property runs on N random cases from a
// fixed seed (the same cases every run, so a failure reproduces); PROP_SEED=<n> tries other cases, PROP_RUNS=<n> more.
// A failure names the seed and the case number. Bounded domains are checked exhaustively instead (see exhaust).

/** mulberry32: small, fast, good enough for test inputs (not for anything secret). */
export const rng = (seed) => {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const g = {
    next,
    /** integer in [lo, hi] */
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    /** float in [lo, hi) */
    float: (lo, hi) => lo + next() * (hi - lo),
    bool: (p = 0.5) => next() < p,
    pick: (xs) => xs[Math.floor(next() * xs.length)],
    /** array of n items made by fn(g, i) */
    array: (n, fn) => Array.from({ length: n }, (_, i) => fn(g, i)),
    /** a short word from letters, digits and the punctuation norm() strips */
    word: (n = g.int(1, 8)) => g.array(n, () => g.pick("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?'\"’“”;: -")).join(""),
  };
  return g;
};

const SEED = Number(process.env.PROP_SEED ?? 20261204);
const RUNS = Number(process.env.PROP_RUNS ?? 200);

/** Runs check(case) on `runs` cases made by gen(g). Throws with the seed and case on the first failure. */
export const forAll = (gen, check, { runs = RUNS, seed = SEED } = {}) => {
  const g = rng(seed);
  for (let i = 0; i < runs; i++) {
    const c = gen(g, i);
    try {
      check(c);
    } catch (e) {
      e.message = `property failed on case ${i} (PROP_SEED=${seed}): ${JSON.stringify(c)?.slice(0, 400)}\n${e.message}`;
      throw e;
    }
  }
};

/** Every combination of the given ranges ([lo, hi] integer pairs): an exhaustive check of a bounded domain. */
export function* exhaust(...ranges) {
  const idx = ranges.map(([lo]) => lo);
  for (;;) {
    yield [...idx];
    let k = ranges.length - 1;
    while (k >= 0 && idx[k] === ranges[k][1]) idx[k--] = ranges[k + 1][0];
    if (k < 0) return;
    idx[k]++;
  }
}
