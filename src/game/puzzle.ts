import { cut, stringLoops, type Cut, type Mask } from './cut.ts'
import { unionBox, type Box, type Point } from './geometry.ts'
import type { Level } from './levels.ts'

export interface PieceShape {
  id: number
  /** The outline: closed loops of the cut's corner points (indexes into Puzzle.px / Puzzle.py). */
  loops: Int32Array[]
  /** What shows of the piece, in picture px from the picture's middle, with a little to spare for the soft edge. */
  box: Box
  /** How much of it shows, in picture px². */
  area: number
  /** The middle of what shows, in picture px from the picture's middle. */
  centre: Point
  /** The pieces it is cut from. */
  neighbours: number[]
  /** Points scattered over the piece, x, y, x, y…: for telling whether something lies on top of it. */
  samples: Float32Array
}

/** A fruit cut into pieces. Everything is in picture px measured from the middle of the picture. */
export interface Puzzle {
  level: Level
  seed: number
  cut: Cut
  /** Picture px to one cell of the cut's grid, each way. */
  cellX: number
  cellY: number
  /** The cut's corner points. */
  px: Float32Array
  py: Float32Array
  pieces: PieceShape[]
  /** All of the fruit that shows, in picture px². */
  area: number
}

/** A press this far outside a piece (in grid cells) still takes hold of it: a stalk is thin. */
const HOLD = 2

export function makePuzzle(level: Level, mask: Mask, seed: number): Puzzle {
  const c = cut(mask, level.pieces, seed)
  const cellX = level.width / mask.w
  const cellY = level.height / mask.h
  const halfW = level.width / 2
  const halfH = level.height / 2
  const px = new Float32Array(c.px.length)
  const py = new Float32Array(c.py.length)
  for (let i = 0; i < px.length; i++) {
    px[i] = (c.px[i] - c.pad) * cellX - halfW
    py[i] = (c.py[i] - c.pad) * cellY - halfH
  }
  const picture = (gx: number, gy: number): Point => ({ x: (gx - c.pad) * cellX - halfW, y: (gy - c.pad) * cellY - halfH })

  // Sample points: every third cell of fruit each way, and the cell at the middle of the piece.
  const samples: number[][] = c.pieces.map(() => [])
  for (let y = 0; y < c.gh; y++) {
    for (let x = 0; x < c.gw; x++) {
      const i = y * c.gw + x
      if (c.depth[i] !== 0 || x % 3 !== 1 || y % 3 !== 1) continue
      const p = picture(x + 0.5, y + 0.5)
      samples[c.label[i]].push(p.x, p.y)
    }
  }

  let area = 0
  const pieces = c.pieces.map((p, id): PieceShape => {
    const a = picture(p.x0 - 1, p.y0 - 1)
    const b = picture(p.x1 + 1, p.y1 + 1)
    const centre = picture(p.cx, p.cy)
    area += p.area * cellX * cellY
    return {
      id,
      loops: p.loops,
      box: { x0: Math.max(-halfW, a.x), y0: Math.max(-halfH, a.y), x1: Math.min(halfW, b.x), y1: Math.min(halfH, b.y) },
      area: p.area * cellX * cellY,
      centre,
      neighbours: p.neighbours,
      samples: Float32Array.from(samples[id].length ? samples[id] : [centre.x, centre.y]),
    }
  })
  return { level, seed, cut: c, cellX, cellY, px, py, pieces, area }
}

/** The piece at a point of the picture, or −1: the piece there, or the one within a little of there. */
export function pieceAt(puzzle: Puzzle, q: Point, hold = HOLD): number {
  const { cut: c, level } = puzzle
  const gx = Math.floor((q.x + level.width / 2) / puzzle.cellX) + c.pad
  const gy = Math.floor((q.y + level.height / 2) / puzzle.cellY) + c.pad
  if (gx < 0 || gy < 0 || gx >= c.gw || gy >= c.gh) return -1
  const i = gy * c.gw + gx
  return c.depth[i] <= hold ? c.label[i] : -1
}

/**
 * Every stretch of the outlines of some pieces, from one corner point of the cut to the next, as
 * the number of the pair: start × the number of points + end. A stretch that two of the pieces
 * share is there both ways round, once for each of them.
 */
function stretchesOf(puzzle: Puzzle, ids: readonly number[]): Set<number> {
  const points = puzzle.px.length
  const edges = new Set<number>()
  for (const id of ids) {
    for (const loop of puzzle.pieces[id].loops) {
      for (let k = 0; k < loop.length; k++) edges.add(loop[k] * points + loop[(k + 1) % loop.length])
    }
  }
  return edges
}

/**
 * The outline of some pieces taken together: the cut lines between two of them are left out, so
 * what is left runs round the whole group. Closed loops of x, y, x, y… in picture px.
 */
export function outlineOf(puzzle: Puzzle, ids: readonly number[]): Float32Array[] {
  const points = puzzle.px.length
  const edges = stretchesOf(puzzle, ids)
  const starts: number[] = []
  const ends: number[] = []
  for (const key of edges) {
    const a = Math.floor(key / points)
    const b = key % points
    // The same stretch the other way round belongs to the piece next door: an inner cut line.
    if (edges.has(b * points + a)) continue
    starts.push(a)
    ends.push(b)
  }
  return stringLoops(starts, ends).map((loop) => {
    const xy = new Float32Array(loop.length * 2)
    loop.forEach((p, k) => {
      xy[k * 2] = puzzle.px[p]
      xy[k * 2 + 1] = puzzle.py[p]
    })
    return xy
  })
}

/**
 * The seams of some pieces taken together: the cut lines between two of them, which `outlineOf`
 * leaves out. Every stretch once, as the x, y, x, y of its two ends, in picture px.
 */
export function seamsOf(puzzle: Puzzle, ids: readonly number[]): Float32Array {
  const points = puzzle.px.length
  const edges = stretchesOf(puzzle, ids)
  const ends: number[] = []
  for (const key of edges) {
    const a = Math.floor(key / points)
    const b = key % points
    // There both ways round, once for the piece on either side: taken the one time it runs upwards in number.
    if (a < b && edges.has(b * points + a)) ends.push(puzzle.px[a], puzzle.py[a], puzzle.px[b], puzzle.py[b])
  }
  return Float32Array.from(ends)
}

/** The box round what shows of some pieces taken together. */
export const boxOf = (puzzle: Puzzle, ids: readonly number[]): Box => unionBox(ids.map((id) => puzzle.pieces[id].box))
