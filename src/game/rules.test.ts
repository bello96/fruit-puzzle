import { describe, expect, it } from 'vitest'
import { boxesMeet, tableBox, type Box } from './geometry.ts'
import { layoutFor, lookFor } from './layout.ts'
import { LEVELS, cutGrid, drawnArea } from './levels.ts'
import { anchorOf, joins, type Lying } from './merge.ts'
import { rngFrom } from './rng.ts'
import { intoRoom, type Room } from './room.ts'
import { scatter } from './scatter.ts'

describe('intoRoom', () => {
  const room: Room = { left: 10, top: 10, right: 110, bottom: 60 }

  it('leaves a box that is in the room where it is', () => {
    expect(intoRoom({ x0: 20, y0: 20, x1: 50, y1: 40 }, room)).toEqual({ x: 0, y: 0 })
  })

  it('brings a box back by just as much as it sticks out', () => {
    expect(intoRoom({ x0: 4, y0: 20, x1: 34, y1: 40 }, room)).toEqual({ x: 6, y: 0 })
    expect(intoRoom({ x0: 100, y0: 50, x1: 130, y1: 75 }, room)).toEqual({ x: -20, y: -15 })
  })

  it('puts a box too large for the room in the middle of it', () => {
    expect(intoRoom({ x0: 0, y0: 20, x1: 200, y1: 40 }, room)).toEqual({ x: -40, y: 0 })
  })
})

describe('joins', () => {
  // Three pieces in a row, 0 – 1 – 2, cut from each other in that order.
  const cutFrom = [[1], [0, 2], [1]]
  const neighbours = (piece: number) => cutFrom[piece]
  const lying = (id: number, pieces: number[], x: number, y: number, rot = 0): Lying => ({ id, pieces, x, y, rot })

  it('finds a group lying in the right place beside the one let go', () => {
    const moved = lying(1, [1], 104, 97)
    const others = [lying(0, [0], 100, 100), lying(2, [2], 300, 300)]
    expect(joins(moved, others, neighbours, 10).map((g) => g.id)).toEqual([0])
  })

  it('finds none too far from its place', () => {
    expect(joins(lying(1, [1], 111, 100), [lying(0, [0], 100, 100)], neighbours, 10)).toEqual([])
  })

  it('finds none lying another way up, but does not mind whole turns', () => {
    expect(joins(lying(1, [1], 100, 100, 1), [lying(0, [0], 100, 100, 0)], neighbours, 10)).toEqual([])
    expect(joins(lying(1, [1], 100, 100, 5), [lying(0, [0], 100, 100, 1)], neighbours, 10)).toHaveLength(1)
  })

  it('finds none that it is not cut from, however well it is placed', () => {
    expect(joins(lying(2, [2], 100, 100), [lying(0, [0], 100, 100)], neighbours, 10)).toEqual([])
  })

  it('finds both, for a piece let go between two', () => {
    const others = [lying(0, [0], 100, 100), lying(2, [2], 103, 101)]
    expect(joins(lying(1, [1], 101, 100), others, neighbours, 10).map((g) => g.id)).toEqual([0, 2])
  })

  it('brings the rest to the largest group, and of equals to the nearest', () => {
    const moved = lying(1, [1], 101, 100)
    const small = lying(0, [0], 100, 100)
    const large = lying(2, [2, 3], 108, 100)
    expect(anchorOf(moved, [small, large])).toBe(large)
    expect(anchorOf(moved, [small, lying(2, [2], 108, 100)])).toBe(small)
  })
})

describe('scatter', () => {
  const room: Room = { left: 12, top: 12, right: 1588, bottom: 888 }
  // Twenty pieces, some wide and some tall, a hundred or so px each way.
  const boxes: Box[] = Array.from({ length: 20 }, (_, i) => ({
    x0: -300 + i * 20,
    y0: -200 + i * 10,
    x1: -300 + i * 20 + 180 + (i % 3) * 40,
    y1: -200 + i * 10 + 200 - (i % 4) * 30,
  }))

  it('lays every piece in the room, each some quarter turns round', () => {
    const poses = scatter(boxes, 0.5, room, rngFrom(3))
    expect(poses).toHaveLength(20)
    poses.forEach((pose, i) => {
      expect([0, 1, 2, 3]).toContain(pose.rot)
      const box = tableBox(pose, 0.5, boxes[i])
      expect(box.x0).toBeGreaterThanOrEqual(room.left - 1e-6)
      expect(box.y0).toBeGreaterThanOrEqual(room.top - 1e-6)
      expect(box.x1).toBeLessThanOrEqual(room.right + 1e-6)
      expect(box.y1).toBeLessThanOrEqual(room.bottom + 1e-6)
    })
  })

  it('puts no two on top of each other where there is room', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const poses = scatter(boxes, 0.5, room, rngFrom(seed))
      const lying = poses.map((pose, i) => tableBox(pose, 0.5, boxes[i]))
      for (let a = 0; a < lying.length; a++) for (let b = a + 1; b < lying.length; b++) expect(boxesMeet(lying[a], lying[b])).toBe(false)
    }
  })

  it('spreads them over the whole room', () => {
    const poses = scatter(boxes, 0.5, room, rngFrom(9))
    const lying = poses.map((pose, i) => tableBox(pose, 0.5, boxes[i]))
    expect(Math.min(...lying.map((b) => b.x0))).toBeLessThan(400)
    expect(Math.max(...lying.map((b) => b.x1))).toBeGreaterThan(1200)
    expect(Math.min(...lying.map((b) => b.y0))).toBeLessThan(300)
    expect(Math.max(...lying.map((b) => b.y1))).toBeGreaterThan(600)
  })

  it('differs from one game to the next, and is the same again for the same seed', () => {
    expect(scatter(boxes, 0.5, room, rngFrom(3))).toEqual(scatter(boxes, 0.5, room, rngFrom(3)))
    expect(scatter(boxes, 0.5, room, rngFrom(4))).not.toEqual(scatter(boxes, 0.5, room, rngFrom(3)))
  })

  it('still lays them all in a room too small to keep them apart', () => {
    const tight: Room = { left: 12, top: 12, right: 300, bottom: 260 }
    for (const [i, pose] of scatter(boxes, 0.5, tight, rngFrom(1)).entries()) {
      const box = tableBox(pose, 0.5, boxes[i])
      expect(box.x0).toBeGreaterThanOrEqual(tight.left - 1e-6)
      expect(box.y1).toBeLessThanOrEqual(tight.bottom + 1e-6)
    }
  })
})

describe('levels', () => {
  it('go from few pieces to many, and from a small fruit to a large one', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i].pieces).toBeGreaterThan(LEVELS[i - 1].pieces)
      expect(drawnArea(LEVELS[i])).toBeGreaterThan(drawnArea(LEVELS[i - 1]))
    }
  })

  it('cut every fruit into pieces of much the same size on screen', () => {
    const each = LEVELS.map((level) => drawnArea(level) / level.pieces)
    // As a share of the table's shorter side, a piece is about a tenth across: a little more in the first levels.
    for (const area of each) {
      expect(Math.sqrt(area)).toBeGreaterThan(0.095)
      expect(Math.sqrt(area)).toBeLessThan(0.115)
    }
  })

  it('never draw a fruit too long for the table, whichever way up it is put together', () => {
    for (const level of LEVELS) expect(level.size).toBeLessThanOrEqual(0.86)
  })

  it('are all different fruits', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length)
    expect(new Set(LEVELS.map((l) => l.file)).size).toBe(LEVELS.length)
  })

  it('are cut on a grid of the picture’s shape, finer for more pieces', () => {
    for (const level of LEVELS) {
      const grid = cutGrid(level)
      expect(grid.w / grid.h).toBeCloseTo(level.width / level.height, 1)
      expect(Math.max(grid.w, grid.h)).toBeGreaterThanOrEqual(30 * Math.sqrt(level.pieces))
    }
  })
})

describe('layoutFor', () => {
  const level = LEVELS[LEVELS.length - 1]
  // Say three quarters of the picture is fruit.
  const area = 0.75 * level.width * level.height

  const roomOf = (width: number, height: number): Room => ({ left: 20, top: 80, right: 20 + width, bottom: 80 + height })

  it('draws the fruit as large as the level says where the room is wide', () => {
    const { scale, room } = layoutFor(level, area, roomOf(1900, 1000))
    expect(room).toEqual(roomOf(1900, 1000))
    expect(scale * Math.max(level.width, level.height)).toBeCloseTo(level.size * 1000)
  })

  it('draws it smaller where there is not the room to spread its pieces out', () => {
    const wide = layoutFor(level, area, roomOf(1900, 1000))
    const square = layoutFor(level, area, roomOf(1000, 1000))
    expect(square.scale).toBeLessThan(wide.scale)
    expect(area * square.scale ** 2).toBeLessThanOrEqual(0.2701 * 1000 * 1000)
  })

  it('asks for a group to be let go within a fifth of a piece of its place, give or take', () => {
    const { reach } = layoutFor(level, area, roomOf(1900, 1000))
    expect(reach).toBeGreaterThanOrEqual(10)
    expect(reach).toBeLessThanOrEqual(26)
    expect(layoutFor(level, area, roomOf(300, 420)).reach).toBe(10)
  })
})

describe('lookFor', () => {
  it('keeps a plate round the fruit and a margin round the plate, both wider in a larger window', () => {
    expect(lookFor(680, 1480, { width: 390, height: 844 }, 2)).toMatchObject({ margin: expect.closeTo(15.6), border: expect.closeTo(23.4) })
    expect(lookFor(680, 1480, { width: 1366, height: 768 }, 1)).toMatchObject({ margin: expect.closeTo(30.72), border: expect.closeTo(46.08) })
    expect(lookFor(680, 1480, { width: 2560, height: 1440 }, 1)).toMatchObject({ margin: 40, border: 56 })
    expect(lookFor(680, 1480, { width: 200, height: 200 }, 1)).toMatchObject({ margin: 12, border: 22 })
  })

  it('draws a tall fruit in a narrow window as wide as the window lets it be', () => {
    // 390 across, less 15.6 + 23.4 on either side, leaves 312 for a picture 680 across.
    const { scale } = lookFor(680, 1480, { width: 390, height: 844 }, 2)
    expect(scale).toBeCloseTo(312 / 680)
    expect(scale * 1480 + 2 * (15.6 + 23.4)).toBeLessThan(844)
  })

  it('draws a fruit in a wide window as tall as the window lets it be', () => {
    // 768 down, less 30.72 + 46.08 above and below, leaves 614.4 for a picture 1600 down.
    expect(lookFor(1569, 1600, { width: 1366, height: 768 }, 1).scale).toBeCloseTo(614.4 / 1600)
  })

  it('never draws it more than 720 px long, however large the window', () => {
    const { scale } = lookFor(1569, 1600, { width: 2560, height: 1440 }, 1)
    expect(scale * 1600).toBeCloseTo(720)
  })

  it('does not blow a small picture up past a quarter over the pixels it has', () => {
    // On a screen of two pixels to the px, 900 picture px are sharp up to 450 px, and pass up to 562.5.
    const { scale } = lookFor(700, 900, { width: 1920, height: 1080 }, 2)
    expect(scale * 900).toBeCloseTo(562.5)
  })

  it('still draws something in a window with no room for it', () => {
    expect(lookFor(700, 900, { width: 60, height: 60 }, 1).scale).toBeGreaterThan(0)
  })
})
