import { turnBox, type Pose } from './geometry.ts'
import type { Box } from './geometry.ts'
import type { Rng } from './rng.ts'
import type { Room } from './room.ts'

/** Places tried for each piece: the one with the most room round it is taken. */
const TRIES = 28
/** What two pieces keep between them where the room allows it, in table px. */
const APART = 10
/** Rounds of nudging overlapping pieces apart. */
const NUDGES = 120

/** A piece as it will lie: the middle of its box on the table, and half its width and height. */
interface Lie {
  x: number
  y: number
  hw: number
  hh: number
}

/** How far apart two boxes are: the gap between them, or, if they overlap, minus the least it takes to part them. */
function gap(a: Lie, b: Lie): number {
  return Math.max(Math.abs(a.x - b.x) - a.hw - b.hw, Math.abs(a.y - b.y) - a.hh - b.hh)
}

/**
 * Where each piece lies at the start of a game: scattered over all the room there is, each turned
 * some number of quarter turns, and no two on top of each other as long as there is room for that.
 *
 * Each piece in turn is tried in a number of places picked at random, and put where it is furthest
 * from those already down: that spreads the pieces evenly without lining them up. Any that still
 * overlap are then nudged apart. `boxes` are the pieces' boxes in picture px from the picture's middle.
 */
export function scatter(boxes: readonly Box[], scale: number, room: Room, rng: Rng): Pose[] {
  const turned = boxes.map((box) => {
    const rot = Math.floor(rng() * 4)
    return { rot, box: turnBox(box, rot) }
  })
  const lies: Lie[] = turned.map(({ box }) => ({ x: 0, y: 0, hw: ((box.x1 - box.x0) * scale) / 2, hh: ((box.y1 - box.y0) * scale) / 2 }))
  /** Keep a piece's box in the room; one too large for it goes in the middle. */
  const keep = (lie: Lie) => {
    const along = (at: number, half: number, from: number, to: number) => (2 * half > to - from ? (from + to) / 2 : Math.min(to - half, Math.max(from + half, at)))
    lie.x = along(lie.x, lie.hw, room.left, room.right)
    lie.y = along(lie.y, lie.hh, room.top, room.bottom)
  }

  // The largest first: they are the hardest to find room for.
  const order = lies.map((_, i) => i).sort((a, b) => lies[b].hw * lies[b].hh - lies[a].hw * lies[a].hh)
  const down: Lie[] = []
  for (const i of order) {
    const lie = lies[i]
    let best = { x: 0, y: 0 }
    let bestRoom = -Infinity
    for (let k = 0; k < TRIES; k++) {
      lie.x = room.left + rng() * (room.right - room.left)
      lie.y = room.top + rng() * (room.bottom - room.top)
      keep(lie)
      let around = Infinity
      for (const other of down) around = Math.min(around, gap(lie, other))
      if (around > bestRoom) {
        bestRoom = around
        best = { x: lie.x, y: lie.y }
      }
    }
    lie.x = best.x
    lie.y = best.y
    down.push(lie)
  }

  for (let round = 0; round < NUDGES; round++) {
    let moved = false
    for (let a = 0; a < lies.length; a++) {
      for (let b = a + 1; b < lies.length; b++) {
        const p = lies[a]
        const q = lies[b]
        const short = APART - gap(p, q)
        if (short <= 0) continue
        // Part them the way that takes least: sideways, or up and down.
        const overX = p.hw + q.hw + APART - Math.abs(p.x - q.x)
        const overY = p.hh + q.hh + APART - Math.abs(p.y - q.y)
        if (overX < overY) {
          const push = ((p.x < q.x || (p.x === q.x && a < b) ? -1 : 1) * overX) / 2
          p.x += push
          q.x -= push
        } else {
          const push = ((p.y < q.y || (p.y === q.y && a < b) ? -1 : 1) * overY) / 2
          p.y += push
          q.y -= push
        }
        keep(p)
        keep(q)
        moved = true
      }
    }
    if (!moved) break
  }

  return lies.map((lie, i) => {
    const { rot, box } = turned[i]
    return { x: lie.x - ((box.x0 + box.x1) / 2) * scale, y: lie.y - ((box.y0 + box.y1) / 2) * scale, rot }
  })
}
