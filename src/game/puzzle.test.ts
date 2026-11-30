import { describe, expect, it } from 'vitest'
import type { Level } from './levels.ts'
import { boxOf, makePuzzle, outlineOf, pieceAt, seamsOf } from './puzzle.ts'
import { round } from './testing/shapes.ts'

const level: Level = { id: 'test', name: '测试', file: 'test.webp', width: 600, height: 500, solid: 0.78, pieces: 10, size: 0.5 }
const puzzle = makePuzzle(level, round(120, 100), 5)

/** The area inside a loop of x, y, x, y…, positive when it runs clockwise on screen. */
function areaOf(loop: Float32Array): number {
  let sum = 0
  for (let k = 0; k < loop.length; k += 2) {
    const n = (k + 2) % loop.length
    sum += loop[k] * loop[n + 1] - loop[n] * loop[k + 1]
  }
  return sum / 2
}

describe('a puzzle', () => {
  it('measures its pieces in picture px from the middle of the picture', () => {
    const all = boxOf(
      puzzle,
      puzzle.pieces.map((p) => p.id),
    )
    expect(all.x0).toBeGreaterThanOrEqual(-300)
    expect(all.x1).toBeLessThanOrEqual(300)
    expect(all.x1 - all.x0).toBeGreaterThan(560)
    expect(all.y1 - all.y0).toBeGreaterThan(460)
    // The fruit is an ellipse nearly filling the picture.
    expect(puzzle.area).toBeGreaterThan(0.95 * Math.PI * 295 * 245)
    expect(puzzle.area).toBeLessThan(Math.PI * 300 * 250)
  })

  it('finds the piece at a point: each piece at every one of its sample points', () => {
    for (const p of puzzle.pieces) {
      expect(p.samples.length).toBeGreaterThan(0)
      for (let k = 0; k < p.samples.length; k += 2) expect(pieceAt(puzzle, { x: p.samples[k], y: p.samples[k + 1] })).toBe(p.id)
    }
  })

  it('finds no piece well away from the fruit, but still the nearest one just off its edge', () => {
    expect(pieceAt(puzzle, { x: -290, y: -240 })).toBe(-1)
    expect(pieceAt(puzzle, { x: 900, y: 0 })).toBe(-1)
    expect(pieceAt(puzzle, { x: 303, y: 0 })).toBe(pieceAt(puzzle, { x: 290, y: 0 }))
    expect(pieceAt(puzzle, { x: 303, y: 0 }, 0)).toBe(-1)
  })

  it('outlines a piece with one loop round it', () => {
    for (const p of puzzle.pieces) {
      const loops = outlineOf(puzzle, [p.id])
      expect(loops).toHaveLength(1)
      // The outline runs a little way out past the fruit, so it holds rather more than shows.
      expect(areaOf(loops[0])).toBeGreaterThan(0.9 * p.area)
    }
  })

  it('outlines pieces together without the cut lines between them', () => {
    const a = puzzle.pieces[0]
    const b = puzzle.pieces[a.neighbours[0]]
    const [one] = outlineOf(puzzle, [a.id])
    const [other] = outlineOf(puzzle, [b.id])
    const together = outlineOf(puzzle, [a.id, b.id])
    expect(together).toHaveLength(1)
    expect(together[0].length).toBeLessThan(one.length + other.length)
    expect(areaOf(together[0])).toBeCloseTo(areaOf(one) + areaOf(other), 0)
  })

  it('outlines the whole fruit with a single loop', () => {
    const whole = outlineOf(
      puzzle,
      puzzle.pieces.map((p) => p.id),
    )
    expect(whole).toHaveLength(1)
    expect(areaOf(whole[0])).toBeGreaterThan(puzzle.area)
  })
})

describe('the seams of pieces put together', () => {
  /** How many stretches there are in some outlines: as many as points, every loop being closed. */
  const stretches = (loops: Float32Array[]) => loops.reduce((sum, loop) => sum + loop.length / 2, 0)
  /** The points of some outlines, as text, to look a point up in. */
  const pointsOf = (loops: Float32Array[]) => {
    const points = new Set<string>()
    for (const loop of loops) for (let k = 0; k < loop.length; k += 2) points.add(`${loop[k]},${loop[k + 1]}`)
    return points
  }
  const a = puzzle.pieces[0]
  const b = puzzle.pieces[a.neighbours[0]]

  it('are none for a piece on its own', () => {
    for (const p of puzzle.pieces) expect(seamsOf(puzzle, [p.id])).toHaveLength(0)
  })

  it('are the cut line between two neighbours: every stretch the outline of the two together leaves out, once', () => {
    const seam = seamsOf(puzzle, [a.id, b.id])
    // Each of the two has the cut line in its own outline; the outline of both has it in neither.
    const left = stretches(outlineOf(puzzle, [a.id])) + stretches(outlineOf(puzzle, [b.id])) - stretches(outlineOf(puzzle, [a.id, b.id]))
    expect(left).toBeGreaterThan(0)
    expect(seam.length / 4).toBe(left / 2)
  })

  it('run along points that both pieces have in their outlines', () => {
    const seam = seamsOf(puzzle, [a.id, b.id])
    const one = pointsOf(outlineOf(puzzle, [a.id]))
    const other = pointsOf(outlineOf(puzzle, [b.id]))
    let long = 0
    for (let k = 0; k < seam.length; k += 4) {
      for (const end of [`${seam[k]},${seam[k + 1]}`, `${seam[k + 2]},${seam[k + 3]}`]) {
        expect(one.has(end)).toBe(true)
        expect(other.has(end)).toBe(true)
      }
      long += Math.hypot(seam[k + 2] - seam[k], seam[k + 3] - seam[k + 1])
    }
    // A cut between two of ten pieces of a fruit 600 px across is a good many px long.
    expect(long).toBeGreaterThan(40)
  })

  it('are none between two pieces that are not neighbours', () => {
    const far = puzzle.pieces.find((p) => p.id !== a.id && !a.neighbours.includes(p.id))!
    expect(seamsOf(puzzle, [a.id, far.id])).toHaveLength(0)
  })

  it('are every cut in the fruit, once each, when all the pieces are together', () => {
    const all = puzzle.pieces.map((p) => p.id)
    const apart = puzzle.pieces.reduce((sum, p) => sum + stretches(outlineOf(puzzle, [p.id])), 0)
    expect(seamsOf(puzzle, all).length / 4).toBe((apart - stretches(outlineOf(puzzle, all))) / 2)
  })
})
