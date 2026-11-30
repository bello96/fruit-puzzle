import { describe, expect, it } from 'vitest'
import { boxesMeet, tableBox, toPicture, toTable, turn, turnAbout, turnBox, unionBox, type Pose } from './geometry.ts'

describe('turn', () => {
  it('goes clockwise as seen on screen: right, down, left, up', () => {
    expect(turn({ x: 1, y: 0 }, 1)).toEqual({ x: -0, y: 1 })
    expect(turn({ x: 1, y: 0 }, 2)).toEqual({ x: -1, y: -0 })
    expect(turn({ x: 1, y: 0 }, 3)).toEqual({ x: 0, y: -1 })
  })

  it('comes back after four, and counts backwards too', () => {
    expect(turn({ x: 3, y: -5 }, 4)).toEqual({ x: 3, y: -5 })
    expect(turn(turn({ x: 3, y: -5 }, 1), -1)).toEqual({ x: 3, y: -5 })
    expect(turn({ x: 3, y: -5 }, -3)).toEqual(turn({ x: 3, y: -5 }, 1))
  })
})

describe('boxes', () => {
  const box = { x0: 1, y0: 2, x1: 5, y1: 4 }

  it('turn with what is in them', () => {
    expect(turnBox(box, 1)).toEqual({ x0: -4, y0: 1, x1: -2, y1: 5 })
    expect(turnBox(box, 2)).toEqual({ x0: -5, y0: -4, x1: -1, y1: -2 })
    expect(turnBox(turnBox(box, 3), 1)).toEqual(box)
  })

  it('join into the box round them all', () => {
    expect(unionBox([box, { x0: -2, y0: 3, x1: 0, y1: 9 }])).toEqual({ x0: -2, y0: 2, x1: 5, y1: 9 })
  })

  it('meet only if they overlap', () => {
    expect(boxesMeet(box, { x0: 4, y0: 3, x1: 9, y1: 9 })).toBe(true)
    expect(boxesMeet(box, { x0: 5, y0: 3, x1: 9, y1: 9 })).toBe(false)
  })
})

describe('a pose', () => {
  const pose: Pose = { x: 200, y: 100, rot: 1 }

  it('puts a point of the picture on the table, and finds it again', () => {
    expect(toTable(pose, 0.5, { x: 40, y: 0 })).toEqual({ x: 200, y: 120 })
    const back = toPicture(pose, 0.5, toTable(pose, 0.5, { x: 40, y: -12 }))
    expect(back.x).toBeCloseTo(40)
    expect(back.y).toBeCloseTo(-12)
  })

  it('puts a box of the picture on the table', () => {
    expect(tableBox(pose, 0.5, { x0: 0, y0: 0, x1: 40, y1: 20 })).toEqual({ x0: 190, y0: 100, x1: 200, y1: 120 })
  })

  it('turns about a point of the table, which stays where it was', () => {
    const pivot = { x: 230, y: 90 }
    const before = toPicture(pose, 0.5, pivot)
    const turned = turnAbout(pose, pivot)
    expect(turned.rot).toBe(2)
    const after = toTable(turned, 0.5, before)
    expect(after.x).toBeCloseTo(pivot.x)
    expect(after.y).toBeCloseTo(pivot.y)
  })

  it('is back where it was after four turns about the same point', () => {
    let p = pose
    for (let i = 0; i < 4; i++) p = turnAbout(p, { x: 17, y: 300 })
    expect(p.x).toBeCloseTo(pose.x)
    expect(p.y).toBeCloseTo(pose.y)
    expect(p.rot).toBe(pose.rot + 4)
  })
})
