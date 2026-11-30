export interface Point {
  x: number
  y: number
}

/** A box with its edges: x0 ≤ x1, y0 ≤ y1. */
export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/**
 * Where a group of pieces lies on the table. Every piece keeps its place in the fruit's picture, so a
 * group is placed by saying where the middle of the whole picture would be (x, y, in table px) and
 * how many quarter turns it has been given, clockwise as seen on screen. A turn by the player always
 * adds to `rot`, so that it is always animated the same way round; only the throw at the start of a
 * game may turn a piece back, a quarter turn below nought. What matters to the rules is rot mod 4.
 */
export interface Pose {
  x: number
  y: number
  rot: number
}

export const mod = (n: number, m: number): number => ((n % m) + m) % m

/** A vector turned by quarter turns, clockwise as seen on screen (y grows downwards). */
export function turn(p: Point, quarters: number): Point {
  switch (mod(quarters, 4)) {
    case 1:
      return { x: -p.y, y: p.x }
    case 2:
      return { x: -p.x, y: -p.y }
    case 3:
      return { x: p.y, y: -p.x }
    default:
      return { x: p.x, y: p.y }
  }
}

/** The box round a box that has been turned by quarter turns about the origin. */
export function turnBox(b: Box, quarters: number): Box {
  const p = turn({ x: b.x0, y: b.y0 }, quarters)
  const q = turn({ x: b.x1, y: b.y1 }, quarters)
  return { x0: Math.min(p.x, q.x), y0: Math.min(p.y, q.y), x1: Math.max(p.x, q.x), y1: Math.max(p.y, q.y) }
}

export function unionBox(boxes: readonly Box[]): Box {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const b of boxes) {
    if (b.x0 < x0) x0 = b.x0
    if (b.y0 < y0) y0 = b.y0
    if (b.x1 > x1) x1 = b.x1
    if (b.y1 > y1) y1 = b.y1
  }
  return { x0, y0, x1, y1 }
}

export const boxesMeet = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** A point of the picture (px from its middle) as it lies on the table, drawn `scale` table px to the picture px. */
export function toTable(pose: Pose, scale: number, q: Point): Point {
  const t = turn(q, pose.rot)
  return { x: pose.x + t.x * scale, y: pose.y + t.y * scale }
}

/** The other way: the point of the picture that lies at a point of the table. */
export function toPicture(pose: Pose, scale: number, p: Point): Point {
  return turn({ x: (p.x - pose.x) / scale, y: (p.y - pose.y) / scale }, -pose.rot)
}

/** The box on the table of a box of the picture. */
export function tableBox(pose: Pose, scale: number, box: Box): Box {
  const t = turnBox(box, pose.rot)
  return { x0: pose.x + t.x0 * scale, y0: pose.y + t.y0 * scale, x1: pose.x + t.x1 * scale, y1: pose.y + t.y1 * scale }
}

/** The pose after quarter turns about a point of the table: that point of the group stays where it is. */
export function turnAbout(pose: Pose, pivot: Point, quarters = 1): Pose {
  const t = turn({ x: pose.x - pivot.x, y: pose.y - pivot.y }, quarters)
  return { x: pivot.x + t.x, y: pivot.y + t.y, rot: pose.rot + quarters }
}
