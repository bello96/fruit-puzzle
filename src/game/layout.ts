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

/** The fruit looked at whole is never drawn longer than this, in px: a picture to look at, not to fill a large screen with. */
const LONGEST = 720
/** Nor is its picture blown up beyond this many times the pixels it has: past that it goes soft. */
const SHARPEST = 1.25

/** How the fruit is shown when it is looked at whole, on a plate held over the table. */
export interface LookSize {
  /** Window px to the picture px. */
  scale: number
  /** How much of the plate shows round the fruit, in px. */
  border: number
  /** What the plate keeps clear of the window's edges, in px. */
  margin: number
}

/**
 * How large the fruit is drawn to be looked at whole: as large as the window (`within`, in px) lets
 * it be, with the plate showing round it and a margin round the plate. `width` and `height` are
 * what shows of the picture, in picture px; `dpr` is the screen's pixels to the px.
 */
export function lookFor(width: number, height: number, within: { width: number; height: number }, dpr: number): LookSize {
  const short = Math.min(within.width, within.height)
  const margin = Math.min(40, Math.max(12, 0.04 * short))
  const border = Math.min(56, Math.max(22, 0.06 * short))
  const across = Math.max(1, within.width - 2 * (margin + border))
  const down = Math.max(1, within.height - 2 * (margin + border))
  const scale = Math.min(across / width, down / height, LONGEST / Math.max(width, height), SHARPEST / dpr)
  return { scale, border, margin }
}
