import type { Box, Point } from './geometry.ts'

/** The part of the table pieces may lie on, in table px. */
export interface Room {
  left: number
  top: number
  right: number
  bottom: number
}

/**
 * How far a box has to be moved to lie in the room, and no further. A box wider (or taller) than
 * the room is put in the middle of it that way, sticking out the same on both sides.
 */
export function intoRoom(box: Box, room: Room): Point {
  const along = (lo: number, hi: number, from: number, to: number) => {
    if (hi - lo > to - from) return (from + to) / 2 - (lo + hi) / 2
    if (lo < from) return from - lo
    if (hi > to) return to - hi
    return 0
  }
  return { x: along(box.x0, box.x1, room.left, room.right), y: along(box.y0, box.y1, room.top, room.bottom) }
}

export const sameRoom = (a: Room, b: Room): boolean =>
  a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom
