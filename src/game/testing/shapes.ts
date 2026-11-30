import type { Mask } from '../cut.ts'

/** A mask drawn from a rule: 1 wherever `filled` says so. */
export function maskOf(w: number, h: number, filled: (x: number, y: number) => boolean): Mask {
  const inside = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) inside[y * w + x] = filled(x + 0.5, y + 0.5) ? 1 : 0
  return { w, h, inside }
}

/** A round fruit filling its mask. */
export const round = (w = 120, h = 100): Mask =>
  maskOf(w, h, (x, y) => ((x - w / 2) / (w / 2 - 1)) ** 2 + ((y - h / 2) / (h / 2 - 1)) ** 2 <= 1)

/**
 * A fruit with a thin stalk on top, and a leaf joined to the stalk by a thread: the leaf is closer
 * to the fruit across the gap than along the stalk.
 */
export const stalked = (): Mask =>
  maskOf(110, 130, (x, y) => {
    const body = ((x - 55) / 50) ** 2 + ((y - 85) / 42) ** 2 <= 1
    const stalk = Math.abs(x - 55) <= 1.5 && y >= 8 && y <= 46
    const thread = Math.abs(y - 12) <= 1 && x >= 20 && x <= 55
    const leaf = ((x - 18) / 14) ** 2 + ((y - 26) / 16) ** 2 <= 1
    return body || stalk || thread || leaf
  })
