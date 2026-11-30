import { describe, expect, it } from 'vitest'
import { cut, REACH, type Cut, type Mask } from './cut.ts'
import { round, stalked } from './testing/shapes.ts'

/** The mask's cells as they sit on the cut's grid. */
function fruitCells(mask: Mask, c: Cut): number[] {
  const cells: number[] = []
  for (let y = 0; y < mask.h; y++) {
    for (let x = 0; x < mask.w; x++) if (mask.inside[y * mask.w + x]) cells.push((y + c.pad) * c.gw + x + c.pad)
  }
  return cells
}

/** How many parts, joined edge to edge, the fruit cells of one piece fall into. */
function partsOf(c: Cut, cells: number[], piece: number): number {
  const mine = new Set(cells.filter((i) => c.label[i] === piece))
  let parts = 0
  while (mine.size) {
    parts++
    const stack = [mine.values().next().value as number]
    mine.delete(stack[0])
    while (stack.length) {
      const i = stack.pop()!
      for (const j of [i - 1, i + 1, i - c.gw, i + c.gw]) if (mine.delete(j)) stack.push(j)
    }
  }
  return parts
}

/** The area inside a loop of corner points, positive when it runs clockwise on screen. */
function loopArea(c: Cut, loop: Int32Array): number {
  let sum = 0
  for (let k = 0; k < loop.length; k++) {
    const a = loop[k]
    const b = loop[(k + 1) % loop.length]
    sum += c.px[a] * c.py[b] - c.px[b] * c.py[a]
  }
  return sum / 2
}

describe('cut', () => {
  const mask = round()
  const c = cut(mask, 12, 7)
  const cells = fruitCells(mask, c)

  it('gives every cell of fruit to a piece, and every piece some fruit', () => {
    expect(cells.every((i) => c.label[i] >= 0 && c.label[i] < 12)).toBe(true)
    expect(c.pieces).toHaveLength(12)
    expect(c.pieces.every((p) => p.area > 0)).toBe(true)
    expect(c.pieces.reduce((sum, p) => sum + p.area, 0)).toBe(cells.length)
  })

  it('keeps each piece in one part', () => {
    for (let piece = 0; piece < 12; piece++) expect(partsOf(c, cells, piece)).toBe(1)
  })

  it('cuts pieces of much the same size', () => {
    const average = cells.length / 12
    for (const p of c.pieces) {
      expect(p.area).toBeGreaterThan(0.5 * average)
      expect(p.area).toBeLessThan(1.9 * average)
    }
  })

  it('does so whatever the seed', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const again = cut(mask, 12, seed)
      const smallest = Math.min(...again.pieces.map((p) => p.area))
      expect(smallest).toBeGreaterThan((0.45 * cells.length) / 12)
    }
  })

  it('knows which pieces are cut from which, both ways round, and the fruit hangs together', () => {
    c.pieces.forEach((p, id) => {
      expect(p.neighbours.length).toBeGreaterThan(0)
      for (const n of p.neighbours) expect(c.pieces[n].neighbours).toContain(id)
    })
    const seen = new Set([0])
    const queue = [0]
    while (queue.length) for (const n of c.pieces[queue.pop()!].neighbours) if (!seen.has(n)) queue.push((seen.add(n), n))
    expect(seen.size).toBe(12)
  })

  it('draws each piece a closed outline round its cells, a little way out past the fruit', () => {
    c.pieces.forEach((p, id) => {
      expect(p.loops).toHaveLength(1)
      let labelled = 0
      for (let i = 0; i < c.label.length; i++) if (c.label[i] === id) labelled++
      // Smoothing rounds the corners off, so the outline holds a little less than the cells did.
      const area = loopArea(c, p.loops[0])
      expect(area).toBeGreaterThan(0.86 * labelled)
      expect(area).toBeLessThan(1.02 * labelled)
    })
  })

  it('has neighbours share the cut line between them point for point', () => {
    c.pieces.forEach((p) => {
      const mine = new Set(p.loops[0])
      for (const n of p.neighbours) {
        const shared = [...c.pieces[n].loops[0]].filter((point) => mine.has(point))
        expect(shared.length).toBeGreaterThanOrEqual(3)
      }
    })
  })

  it('stops the outlines a few cells outside the fruit', () => {
    const fruit = new Set(cells)
    for (let i = 0; i < c.label.length; i++) {
      if (fruit.has(i)) expect(c.depth[i]).toBe(0)
      else expect(c.label[i] >= 0).toBe(c.depth[i] <= REACH)
    }
  })

  it('is the same cut for the same seed, and another for another', () => {
    expect(cut(mask, 12, 7).label).toEqual(c.label)
    expect(cut(mask, 12, 8).label).not.toEqual(c.label)
  })

  it('refuses to cut more pieces than there is fruit for', () => {
    expect(() => cut(round(8, 8), 40, 1)).toThrow()
  })
})

describe('cut, of a fruit with a stalk and a leaf', () => {
  const mask = stalked()
  const at = (c: Cut, x: number, y: number) => c.label[(y + c.pad) * c.gw + x + c.pad]

  it('keeps every piece in one part, and none of them a sliver', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const c = cut(mask, 9, seed)
      const cells = fruitCells(mask, c)
      for (let piece = 0; piece < 9; piece++) expect(partsOf(c, cells, piece)).toBe(1)
      expect(Math.min(...c.pieces.map((p) => p.area))).toBeGreaterThan((0.4 * cells.length) / 9)
    }
  })

  it('gives the top of the stalk to what the stalk grows from, not to what lies nearest across the gap', () => {
    const c = cut(mask, 3, 3)
    // With so few pieces, the stalk and the leaf it carries are all one piece's.
    expect(at(c, 55, 10)).toBe(at(c, 55, 40))
    expect(at(c, 18, 26)).toBe(at(c, 55, 10))
  })
})
