import type { Level } from './levels.ts'
import type { Room } from './room.ts'

/** At most this share of the room is fruit: the rest is what it takes to spread the pieces out. */
const FULLEST = 0.27

export interface Layout {
  /** Table px to the picture px. */
  scale: number
  /** Where pieces may lie. */
  room: Room
  /** How near its place a group has to be let go for it to join: table px. */
  reach: number
}

/**
 * How large a level's fruit is drawn when there is this much room for its pieces, and what follows
 * from that. `area` is how much of the picture is fruit, in picture px².
 */
export function layoutFor(level: Level, area: number, room: Room): Layout {
  const w = Math.max(1, room.right - room.left)
  const h = Math.max(1, room.bottom - room.top)
  const long = Math.max(level.width, level.height)
  const scale = Math.min((level.size * Math.min(w, h)) / long, Math.sqrt((FULLEST * w * h) / area))
  const pieceWidth = Math.sqrt(area / level.pieces) * scale
  return { scale, room, reach: Math.min(26, Math.max(10, 0.2 * pieceWidth)) }
}
