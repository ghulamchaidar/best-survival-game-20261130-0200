// Cinder Atoll — a small seeded random number generator. One job: give the
// world generator and the screenshot staging the same roll every time a
// seed is given, so a staged scene is a real game state, not a pose.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random source bound to one seed, with the helpers the world needs. */
export function createRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    /** A float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** An integer in [min, max]. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** One element of a non-empty array. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    /** A random angle in radians. */
    angle() {
      return next() * Math.PI * 2;
    },
  };
}
