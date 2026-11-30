import { mod, type Pose } from './geometry.ts'

/** A group of pieces lying on the table: pieces that have been put together move as one. */
export interface Lying extends Pose {
  id: number
  pieces: readonly number[]
}

/**
 * The groups a group would join if it were let go where it lies: those lying the same way up, in
 * the right place beside it to within `reach` table px, and cut from it, a piece of the one being a
 * neighbour of a piece of the other.
 *
 * Every piece keeps its place in the picture, and a group's pose says where the middle of the
 * picture would be. So two groups are in the right place beside each other exactly when their
 * poses agree.
 */
export function joins(
  moved: Lying,
  others: readonly Lying[],
  neighbours: (piece: number) => readonly number[],
  reach: number,
): Lying[] {
  const mine = new Set(moved.pieces)
  return others.filter((other) => {
    if (other.id === moved.id || mod(other.rot - moved.rot, 4) !== 0) return false
    if (Math.hypot(other.x - moved.x, other.y - moved.y) > reach) return false
    return other.pieces.some((piece) => neighbours(piece).some((n) => mine.has(n)))
  })
}

/** Of the groups to join, the one the rest are brought to: the largest, and of equals the nearest. */
export function anchorOf(moved: Lying, joined: readonly Lying[]): Lying {
  const far = (g: Lying) => Math.hypot(g.x - moved.x, g.y - moved.y)
  return joined.reduce((best, g) =>
    g.pieces.length > best.pieces.length || (g.pieces.length === best.pieces.length && far(g) < far(best)) ? g : best,
  )
}
