/** A repeatable random source: the same seed always gives the same sequence of numbers in [0, 1). */
export type RandomSource = () => number;

export function seedHash(seed: string): number {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index += 1) state = Math.imul(state ^ seed.charCodeAt(index), 16777619);
  return state >>> 0;
}

export function createSeededRandom(seed: string): RandomSource {
  return randomFromState(seedHash(seed));
}

export function randomFromState(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
