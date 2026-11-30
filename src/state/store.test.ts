import { beforeEach, describe, expect, it } from 'vitest'
import { tableBox, toTable, type Point } from '../game/geometry.ts'
import { LEVELS, cutGrid } from '../game/levels.ts'
import type { Room } from '../game/room.ts'
import { round } from '../game/testing/shapes.ts'
import { useGame, type Fruit, type Group } from './store.ts'

const room: Room = { left: 20, top: 80, right: 1620, bottom: 980 }
const grid = cutGrid(LEVELS[0])
// A round fruit stands in for the picture: the rules never look at the picture itself.
const fruit = (): Fruit => ({ level: LEVELS[0], image: {} as HTMLImageElement, mask: round(grid.w, grid.h) })

const game = () => useGame.getState()
const groups = () => Object.values(game().groups)

/** Put groups where a test wants them, without going through a drag. */
function place(change: (g: Group) => Partial<Group>) {
  const next: Record<number, Group> = {}
  for (const g of groups()) next[g.id] = { ...g, ...change(g) }
  useGame.setState({ groups: next })
}

/** Let every group that is being drawn to another get there, as the table does when its animation ends. */
function arrive() {
  for (let guard = 0; guard < 200; guard++) {
    const mover = groups().find((g) => g.joining !== null)
    if (!mover) return
    game().join(mover.id)
  }
  throw new Error('groups never stopped joining')
}

/** A point of the table that a piece of the group covers. */
function pointOn(g: Group): Point {
  const { puzzle, layout } = game()
  const samples = puzzle!.pieces[g.pieces[0]].samples
  return toTable(g, layout!.scale, { x: samples[0], y: samples[1] })
}

beforeEach(() => {
  useGame.setState(useGame.getInitialState(), true)
  game().open(0)
  game().setRoom(room)
  game().begin(fruit())
})

describe('a new game', () => {
  it('starts with the fruit whole in the middle of the table, cut into the level’s pieces', () => {
    expect(game().phase).toBe('whole')
    expect(groups()).toHaveLength(LEVELS[0].pieces)
    const { layout } = game()
    const all = groups().map((g) => tableBox(g, layout!.scale, g.box))
    const x0 = Math.min(...all.map((b) => b.x0))
    const x1 = Math.max(...all.map((b) => b.x1))
    const y0 = Math.min(...all.map((b) => b.y0))
    const y1 = Math.max(...all.map((b) => b.y1))
    expect((x0 + x1) / 2).toBeCloseTo(820)
    expect((y0 + y1) / 2).toBeCloseTo(530)
    // Every piece in its place in the picture: the same pose for all.
    for (const g of groups()) expect({ x: g.x, y: g.y, rot: g.rot }).toEqual({ x: groups()[0].x, y: groups()[0].y, rot: 0 })
  })

  it('waits for both the picture and the room', () => {
    useGame.setState(useGame.getInitialState(), true)
    game().open(0)
    game().begin(fruit())
    expect(game().phase).toBe('loading')
    game().setRoom(room)
    expect(game().phase).toBe('whole')
  })

  it('takes no picture but the one for the level that is open', () => {
    game().open(1)
    game().begin(fruit())
    expect(game().phase).toBe('loading')
    expect(game().fruit).toBeNull()
  })

  it('throws the pieces out over the table, every one within the room', () => {
    game().deal()
    expect(game().phase).toBe('dealing')
    const { layout } = game()
    for (const g of groups()) {
      const box = tableBox(g, layout!.scale, g.box)
      expect(box.x0).toBeGreaterThanOrEqual(room.left - 1e-6)
      expect(box.y0).toBeGreaterThanOrEqual(room.top - 1e-6)
      expect(box.x1).toBeLessThanOrEqual(room.right + 1e-6)
      expect(box.y1).toBeLessThanOrEqual(room.bottom + 1e-6)
      expect(g.motion.kind).toBe('deal')
    }
    expect(new Set(groups().map((g) => `${Math.round(g.x)},${Math.round(g.y)}`)).size).toBe(LEVELS[0].pieces)
    game().dealt()
    expect(game().phase).toBe('playing')
  })

  it('turns each piece the short way round to how it is to lie: never more than half a turn', () => {
    const turns = new Set<number>()
    for (let again = 0; again < 20; again++) {
      game().open(0)
      game().begin(fruit())
      game().deal()
      for (const g of groups()) turns.add(g.rot)
    }
    // A hundred pieces in all, so every way of lying has come up: a quarter turn back is got to by turning back.
    expect([...turns].sort((a, b) => a - b)).toEqual([-1, 0, 1, 2])
  })

  it('is another cut and another scatter each time', () => {
    const first = game().puzzle!.seed
    game().open(0)
    game().setRoom(room)
    game().begin(fruit())
    expect(game().puzzle!.seed).not.toBe(first)
    expect(game().game).toBe(2)
  })
})

describe('moving a group', () => {
  beforeEach(() => {
    game().deal()
    game().dealt()
  })

  it('brings the group in hand to the top of the pile', () => {
    const bottom = game().order[0]
    game().pickUp(bottom)
    expect(game().holding).toBe(bottom)
    expect(game().order.at(-1)).toBe(bottom)
    expect(game().order).toHaveLength(LEVELS[0].pieces)
  })

  it('lets it go where it is held, if that is in the room', () => {
    const id = game().order[0]
    game().pickUp(id)
    game().letGo(id, { x: 800, y: 500 })
    expect(game().holding).toBeNull()
    expect(game().groups[id]).toMatchObject({ x: 800, y: 500, motion: { kind: 'settle' } })
  })

  it('brings it back into the room when it is let go outside', () => {
    const id = game().order[0]
    game().pickUp(id)
    game().letGo(id, { x: -4000, y: 9000 })
    const g = game().groups[id]
    const box = tableBox(g, game().layout!.scale, g.box)
    expect(box.x0).toBeCloseTo(room.left)
    expect(box.y1).toBeCloseTo(room.bottom)
  })

  it('turns a quarter turn about the point clicked, which stays put', () => {
    const id = game().order[0]
    place((g) => (g.id === id ? { x: 800, y: 500, rot: 0 } : {}))
    const before = game().groups[id]
    const pivot = pointOn(before)
    game().turn(id, pivot)
    const after = game().groups[id]
    expect(after.rot).toBe(1)
    expect(after.motion).toEqual({ kind: 'turn', pivot })
    const there = pointOn(after)
    expect(there.x).toBeCloseTo(pivot.x)
    expect(there.y).toBeCloseTo(pivot.y)
    expect(game().order.at(-1)).toBe(id)
  })

  it('stays in the room when a turn would swing it out', () => {
    const id = game().order[0]
    place((g) => (g.id === id ? { rot: 0 } : {}))
    game().pickUp(id)
    game().letGo(id, { x: -4000, y: -4000 })
    game().turn(id, { x: room.left + 400, y: room.top + 400 })
    const g = game().groups[id]
    const box = tableBox(g, game().layout!.scale, g.box)
    expect(box.x0).toBeGreaterThanOrEqual(room.left - 1e-6)
    expect(box.y0).toBeGreaterThanOrEqual(room.top - 1e-6)
    expect(box.x1).toBeLessThanOrEqual(room.right + 1e-6)
  })
})

describe('putting pieces together', () => {
  let a: Group
  let b: Group

  beforeEach(() => {
    game().deal()
    game().dealt()
    a = game().groups[0]
    b = game().groups[game().puzzle!.pieces[0].neighbours[0]]
    // Piece a upright in the middle, the rest out of the way in a corner and askew.
    place((g) => (g.id === a.id ? { x: 800, y: 500, rot: 0 } : { x: 300, y: 300, rot: 1 }))
  })

  it('draws a piece let go near its place beside a neighbour into that place, and makes them one', () => {
    place((g) => (g.id === b.id ? { rot: 4 } : {}))
    game().pickUp(b.id)
    game().letGo(b.id, { x: 806, y: 495 })
    expect(game().groups[b.id]).toMatchObject({ x: 800, y: 500, joining: a.id, motion: { kind: 'snap' } })
    game().join(b.id)
    expect(game().groups[b.id]).toBeUndefined()
    const one = game().groups[a.id]
    expect(one.pieces).toEqual([a.id, b.id])
    expect(one.joined).toBe(1)
    expect(game().owner[b.id]).toBe(a.id)
    expect(game().order).not.toContain(b.id)
    expect(game().order.at(-1)).toBe(a.id)
    const { puzzle } = game()
    expect(one.box.x1 - one.box.x0).toBeGreaterThanOrEqual(puzzle!.pieces[a.id].box.x1 - puzzle!.pieces[a.id].box.x0)
  })

  it('leaves it where it is let go when that is too far from its place', () => {
    place((g) => (g.id === b.id ? { rot: 0 } : {}))
    game().pickUp(b.id)
    game().letGo(b.id, { x: 800 + game().layout!.reach + 2, y: 500 })
    expect(game().groups[b.id].joining).toBeNull()
    expect(groups()).toHaveLength(LEVELS[0].pieces)
  })

  it('leaves it alone while it lies another way up, and joins it once a turn sets it right', () => {
    place((g) => (g.id === b.id ? { rot: 3 } : {}))
    game().pickUp(b.id)
    game().letGo(b.id, { x: 800, y: 500 })
    expect(game().groups[b.id].joining).toBeNull()
    // Turned about the picture's middle it stays in place; the table says when the turn is over.
    game().turn(b.id, { x: 800, y: 500 })
    expect(game().groups[b.id].joining).toBeNull()
    game().land(b.id)
    expect(game().groups[b.id].joining).toBe(a.id)
  })

  it('cannot be taken hold of while it is being drawn into place', () => {
    place((g) => (g.id === b.id ? { rot: 0 } : {}))
    game().pickUp(b.id)
    game().letGo(b.id, { x: 803, y: 500 })
    expect(game().groupAt(pointOn(game().groups[b.id]))).toBeNull()
    game().turn(a.id, { x: 800, y: 500 })
    expect(game().groups[a.id].rot).toBe(0)
    game().join(b.id)
    expect(game().groupAt(pointOn(game().groups[a.id]))).toBe(a.id)
  })

  it('moves and turns what has been put together as one', () => {
    place((g) => (g.id === b.id ? { rot: 0 } : {}))
    game().letGo(b.id, { x: 800, y: 500 })
    game().join(b.id)
    game().pickUp(a.id)
    game().letGo(a.id, { x: 1000, y: 600 })
    game().turn(a.id, { x: 1000, y: 600 })
    expect(game().groups[a.id]).toMatchObject({ x: 1000, y: 600, rot: 1, pieces: [a.id, b.id] })
  })

  it('finishes when the last piece is in: the fruit goes to the middle, upright', () => {
    // Everything in place round piece a, but lying the other way up, and the whole of it off to one side.
    place(() => ({ x: 500, y: 400, rot: 6 }))
    game().land(a.id)
    arrive()
    expect(game().phase).toBe('done')
    expect(groups()).toHaveLength(1)
    const [whole] = groups()
    expect(whole.pieces).toHaveLength(LEVELS[0].pieces)
    expect([4, 8]).toContain(whole.rot)
    expect(whole.motion).toEqual({ kind: 'home' })
    const box = tableBox(whole, game().layout!.scale, whole.box)
    expect((box.x0 + box.x1) / 2).toBeCloseTo(820)
    expect((box.y0 + box.y1) / 2).toBeCloseTo(530)
    expect(game().finished).toEqual([LEVELS[0].id])
    expect(game().holding).toBeNull()
  })
})

describe('the pile', () => {
  beforeEach(() => {
    game().deal()
    game().dealt()
  })

  it('finds the group under the pointer, and the topmost where two overlap', () => {
    const [low, high] = [game().order[0], game().order.at(-1)!]
    place((g) => (g.id === low || g.id === high ? { x: 800, y: 500, rot: 0 } : { x: 300, y: 300 }))
    // Piece `high` moved so that it lies right on piece `low`.
    const onLow = pointOn(game().groups[low])
    const from = pointOn(game().groups[high])
    place((g) => (g.id === high ? { x: g.x + onLow.x - from.x, y: g.y + onLow.y - from.y } : {}))
    expect(game().groupAt(onLow)).toBe(high)
    expect(game().covered(low)).toBe(true)
    expect(game().covered(high)).toBe(false)
    game().raise(low)
    expect(game().groupAt(onLow)).toBe(low)
    expect(game().covered(low)).toBe(false)
  })

  it('finds nothing on the bare table', () => {
    place(() => ({ x: 300, y: 300 }))
    expect(game().groupAt({ x: 1500, y: 900 })).toBeNull()
  })
})

describe('a table of another size', () => {
  it('draws the fruit to fit and keeps every group in the room', () => {
    game().deal()
    game().dealt()
    const before = game().layout!.scale
    const small: Room = { left: 20, top: 80, right: 620, bottom: 480 }
    game().setRoom(small)
    expect(game().layout!.scale).toBeLessThan(before)
    for (const g of groups()) {
      const box = tableBox(g, game().layout!.scale, g.box)
      expect(box.x0).toBeGreaterThanOrEqual(small.left - 1e-6)
      expect(box.y0).toBeGreaterThanOrEqual(small.top - 1e-6)
      expect(box.x1).toBeLessThanOrEqual(small.right + 1e-6)
      expect(box.y1).toBeLessThanOrEqual(small.bottom + 1e-6)
      expect(g.motion).toEqual({ kind: 'jump' })
    }
  })

  it('puts everything back where it was when the table is made small and then large again', () => {
    game().deal()
    game().dealt()
    const before = groups().map((g) => ({ id: g.id, x: g.x, y: g.y, rot: g.rot }))
    game().setRoom({ left: 20, top: 80, right: 320, bottom: 300 })
    game().setRoom({ left: 20, top: 80, right: 900, bottom: 300 })
    game().setRoom(room)
    for (const was of before) {
      const g = game().groups[was.id]
      expect(g.x).toBeCloseTo(was.x)
      expect(g.y).toBeCloseTo(was.y)
      expect(g.rot).toBe(was.rot)
    }
  })

  it('keeps a group that was moved where it was put, in proportion', () => {
    game().deal()
    game().dealt()
    const id = game().order[0]
    game().pickUp(id)
    game().letGo(id, { x: 820, y: 530 })
    const g = game().groups[id]
    const was = tableBox(g, game().layout!.scale, g.box)
    const half: Room = { left: 20, top: 80, right: 820, bottom: 530 }
    game().setRoom(half)
    const now = game().groups[id]
    const box = tableBox(now, game().layout!.scale, now.box)
    expect(((box.x0 + box.x1) / 2 - half.left) / 800).toBeCloseTo(((was.x0 + was.x1) / 2 - room.left) / 1600)
    expect(((box.y0 + box.y1) / 2 - half.top) / 450).toBeCloseTo(((was.y0 + was.y1) / 2 - room.top) / 900)
  })

  it('takes no note of a room too small to lay anything out in', () => {
    game().deal()
    game().dealt()
    const layout = game().layout
    const before = groups().map((g) => `${g.x},${g.y}`)
    game().setRoom({ left: 22, top: 85, right: 60, bottom: 90 })
    expect(game().layout).toBe(layout)
    expect(groups().map((g) => `${g.x},${g.y}`)).toEqual(before)
  })

  it('keeps the whole fruit whole and in the middle before the pieces are thrown', () => {
    game().setRoom({ left: 0, top: 0, right: 800, bottom: 600 })
    const first = groups()[0]
    for (const g of groups()) expect({ x: g.x, y: g.y }).toEqual({ x: first.x, y: first.y })
    const all = groups().map((g) => tableBox(g, game().layout!.scale, g.box))
    expect((Math.min(...all.map((b) => b.x0)) + Math.max(...all.map((b) => b.x1))) / 2).toBeCloseTo(400)
  })
})
