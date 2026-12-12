// Fog Lighthouse Maze — seeded random numbers (mulberry32).
// One job: every "random" choice in the game comes from here, so a fixed seed
// always builds the same maze and the same screenshot scenes.

/** Make a small deterministic generator from a 32-bit integer seed. */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an integer in [min, max] from the generator. */
export function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Shuffle a copy of an array in place order, using the generator. */
export function shuffle(rng, list) {
  for (let index = list.length - 1; index > 0; index -= 1) {
    const other = Math.floor(rng() * (index + 1));
    const held = list[index];
    list[index] = list[other];
    list[other] = held;
  }
  return list;
}
