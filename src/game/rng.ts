/** A source of numbers in [0, 1), like Math.random, but the same run every time for the same seed. */
export type Rng = () => number

/** mulberry32: small, fast, and even enough for scattering pieces and wobbling cut lines. */
export function rngFrom(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A seed for a new game: a different cut and a different scatter each time. */
export const randomSeed = (): number => (Math.random() * 4294967296) >>> 0

/** Shuffle in place. */
export function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}
