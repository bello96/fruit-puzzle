import { create } from 'zustand'
import type { Mask } from '../game/cut.ts'
import { boxesMeet, mod, tableBox, toPicture, toTable, turnAbout, turnBox, unionBox, type Box, type Point, type Pose } from '../game/geometry.ts'
import { layoutFor, type Layout } from '../game/layout.ts'
import { LEVELS, type Level } from '../game/levels.ts'
import { anchorOf, joins } from '../game/merge.ts'
import { makePuzzle, pieceAt, type Puzzle } from '../game/puzzle.ts'
import { randomSeed, rngFrom, shuffle } from '../game/rng.ts'
import { intoRoom, sameRoom, type Room } from '../game/room.ts'
import { scatter } from '../game/scatter.ts'

/** A level's picture, loaded, with the fruit's shape read off it on the grid it is cut on. */
export interface Fruit {
  level: Level
  image: HTMLImageElement
  mask: Mask
}

/** How a group gets to where the store has just put it. */
export type Motion =
  | { kind: 'jump' }
  /** Thrown out from the whole fruit at the start of a game. */
  | { kind: 'deal'; delay: number }
  | { kind: 'settle' }
  /** A quarter turn, swung about the point that was clicked. */
  | { kind: 'turn'; pivot: Point }
  /** Drawn the last little way into place beside the group it joins. */
  | { kind: 'snap' }
  /** The finished fruit, carried to the middle and set upright. */
  | { kind: 'home' }

/** Pieces that have been put together, moving and turning as one; at first every piece is a group of its own. */
export interface Group extends Pose {
  id: number
  pieces: number[]
  /** What shows of it, in picture px from the picture's middle. */
  box: Box
  /**
   * Where the middle of what shows of it lies, as shares of the room's width and height. This is what
   * a group keeps when the table changes size: it is set when the group is put somewhere, and never
   * by the table's resizing, so a window made small and large again leaves everything where it was.
   */
  place: Point
  motion: Motion
  /** The group it is being drawn to: it joins it on getting there. */
  joining: number | null
  /** How many times pieces have joined it. */
  joined: number
}

/**
 * loading: the picture is on its way. whole: the fruit lies in the middle, cut but not yet apart.
 * dealing: the pieces are flying out. playing. done: put together again.
 */
export type Phase = 'loading' | 'whole' | 'dealing' | 'playing' | 'done'

export interface GameState {
  level: number
  phase: Phase
  fruit: Fruit | null
  puzzle: Puzzle | null
  /** Where pieces may lie, as the table last measured it. */
  room: Room | null
  layout: Layout | null
  groups: Record<number, Group>
  /** The groups from the bottom of the pile to the top: the last one touched is on top. */
  order: number[]
  /** Which group each piece is in. */
  owner: number[]
  /** The group in hand. */
  holding: number | null
  /** Levels finished since the page was opened. */
  finished: readonly string[]
  /** Counts games: every new game is a new set of groups. */
  game: number
  /** Counts the times a level has been opened, the same one again included: each time its picture is asked for. */
  opened: number
}

export interface GameActions {
  /** The table says how much room there is. */
  setRoom(room: Room): void
  /** Go to a level: its picture is fetched by whoever shows the table, and handed to `begin`. */
  open(level: number): void
  begin(fruit: Fruit): void
  /** Throw the pieces out over the table. */
  deal(): void
  /** They have landed. */
  dealt(): void
  pickUp(id: number): void
  /** Let go of the group in hand with the picture's middle at this point of the table. */
  letGo(id: number, at: Point): void
  /** A quarter turn about a point of the table. */
  turn(id: number, pivot: Point): void
  /** A group has come to rest where it was put: see whether it joins anything there. */
  land(id: number): void
  /** A group has been drawn into place: make it one with the group it was drawn to. */
  join(id: number): void
  /** To the top of the pile. */
  raise(id: number): void
  /** The topmost group at a point of the table that can be taken hold of, if any. */
  groupAt(p: Point): number | null
  /** Is anything lying on this group? */
  covered(id: number): boolean
}

export type Store = GameState & GameActions

/** The place for a group so that the middle of what shows of it is at `at`, turned `rot` quarter turns. */
function centredAt(box: Box, scale: number, at: Point, rot: number): Pose {
  const t = turnBox(box, rot)
  return { x: at.x - ((t.x0 + t.x1) / 2) * scale, y: at.y - ((t.y0 + t.y1) / 2) * scale, rot }
}

const middleOf = (room: Room): Point => ({ x: (room.left + room.right) / 2, y: (room.top + room.bottom) / 2 })

/** Where the fruit lies whole at the start of a game: in the middle of the room, upright. */
export function wholePose(puzzle: Puzzle, layout: Layout): Pose {
  return centredAt(unionBox(puzzle.pieces.map((p) => p.box)), layout.scale, middleOf(layout.room), 0)
}

/** A pose moved, if need be, so that the group lies in the room. */
function kept(pose: Pose, box: Box, layout: Layout): Pose {
  const by = intoRoom(tableBox(pose, layout.scale, box), layout.room)
  return by.x === 0 && by.y === 0 ? pose : { ...pose, x: pose.x + by.x, y: pose.y + by.y }
}

/** Where the middle of what shows of a group lies in the room, as shares of its width and height. */
function placeOf(pose: Pose, box: Box, layout: Layout): Point {
  const b = tableBox(pose, layout.scale, box)
  const { room } = layout
  return {
    x: ((b.x0 + b.x1) / 2 - room.left) / (room.right - room.left),
    y: ((b.y0 + b.y1) / 2 - room.top) / (room.bottom - room.top),
  }
}

/** A group put down at a pose: moved into the room if it sticks out, and its place noted. */
function put(pose: Pose, box: Box, layout: Layout): Pose & { place: Point } {
  const lying = kept({ x: pose.x, y: pose.y, rot: pose.rot }, box, layout)
  return { ...lying, place: placeOf(lying, box, layout) }
}

/** A room too small to lay anything out in (a window being minimised, say) is not taken note of. */
const TOO_SMALL = 120

/** The nearest way of lying upright: the whole number of full turns closest to where it is. */
const upright = (rot: number): number => Math.round(rot / 4) * 4

/** The quarter turns that lay a group as `to` would, got to from `from` the short way round: a quarter turn back, not three on. */
function shortWay(from: number, to: number): number {
  const on = mod(to - from, 4)
  return from + (on > 2 ? on - 4 : on)
}

export const useGame = create<Store>()((set, get) => {
  /** Cut the fruit and lay it, whole, in the middle of the table. Needs both the picture and the room. */
  const start = () => {
    const { fruit, room } = get()
    if (!fruit || !room) return
    const puzzle = makePuzzle(fruit.level, fruit.mask, randomSeed())
    const layout = layoutFor(fruit.level, puzzle.area, room)
    const pose = wholePose(puzzle, layout)
    const groups: Record<number, Group> = {}
    for (const p of puzzle.pieces) {
      groups[p.id] = { id: p.id, pieces: [p.id], box: p.box, ...pose, place: placeOf(pose, p.box, layout), motion: { kind: 'jump' }, joining: null, joined: 0 }
    }
    set({
      puzzle,
      layout,
      groups,
      order: puzzle.pieces.map((p) => p.id),
      owner: puzzle.pieces.map((p) => p.id),
      holding: null,
      phase: 'whole',
      game: get().game + 1,
    })
  }

  /** A group is busy while it is being drawn to another, or another to it: it cannot be taken hold of. */
  const busy = (id: number): boolean => {
    const { groups } = get()
    if (groups[id].joining !== null) return true
    for (const other of Object.values(groups)) if (other.joining === id) return true
    return false
  }

  const patch = (id: number, change: Partial<Group>) => {
    const { groups } = get()
    set({ groups: { ...groups, [id]: { ...groups[id], ...change } } })
  }

  /** The whole fruit, put together: to the middle of the table, upright. */
  const finish = (id: number) => {
    const { groups, layout, fruit, finished } = get()
    const g = groups[id]
    if (!layout || !fruit) return
    const rot = upright(g.rot)
    set({
      phase: 'done',
      holding: null,
      finished: finished.includes(fruit.level.id) ? finished : [...finished, fruit.level.id],
      groups: { [id]: { ...g, ...put(centredAt(g.box, layout.scale, middleOf(layout.room), rot), g.box, layout), motion: { kind: 'home' } } },
    })
  }

  return {
    level: 0,
    phase: 'loading',
    fruit: null,
    puzzle: null,
    room: null,
    layout: null,
    groups: {},
    order: [],
    owner: [],
    holding: null,
    finished: [],
    game: 0,
    opened: 0,

    setRoom(room) {
      const was = get()
      if (room.right - room.left < TOO_SMALL || room.bottom - room.top < TOO_SMALL) return
      if (was.room && sameRoom(was.room, room)) return
      set({ room })
      if (!was.puzzle || !was.layout || !was.fruit) {
        if (was.fruit) start()
        return
      }
      // The same game on a table of another size: the fruit is drawn to fit it, and every group goes
      // to its place in the new room, pushed back in from the edge where it would stick out.
      const layout = layoutFor(was.fruit.level, was.puzzle.area, room)
      const whole = was.phase === 'whole' ? wholePose(was.puzzle, layout) : null
      const groups: Record<number, Group> = {}
      for (const g of Object.values(was.groups)) {
        const at = { x: room.left + g.place.x * (room.right - room.left), y: room.top + g.place.y * (room.bottom - room.top) }
        const pose = whole ?? kept(centredAt(g.box, layout.scale, at, g.rot), g.box, layout)
        groups[g.id] = { ...g, ...pose, motion: { kind: 'jump' } }
      }
      set({ layout, groups })
      // A group that was being drawn to another has arrived: nothing is left on its way.
      for (const g of Object.values(groups)) if (g.joining !== null) get().join(g.id)
    },

    open(level) {
      set({ level, phase: 'loading', fruit: null, puzzle: null, layout: null, groups: {}, order: [], owner: [], holding: null, opened: get().opened + 1 })
    },

    begin(fruit) {
      if (fruit.level.id !== LEVELS[get().level].id || get().phase !== 'loading') return
      set({ fruit })
      start()
    },

    deal() {
      const { puzzle, layout, groups, phase } = get()
      if (phase !== 'whole' || !puzzle || !layout) return
      const rng = rngFrom(puzzle.seed ^ 0x9e3779b9)
      const spots = scatter(
        puzzle.pieces.map((p) => p.box),
        layout.scale,
        layout.room,
        rng,
      )
      // They leave in no particular order, and pile up in no particular order where they overlap.
      const turnOf = shuffle(
        puzzle.pieces.map((p) => p.id),
        rng,
      )
      const next: Record<number, Group> = {}
      turnOf.forEach((id, k) => {
        const g = groups[id]
        const lie = { ...spots[id], rot: shortWay(g.rot, spots[id].rot) }
        next[id] = { ...g, ...put(lie, g.box, layout), motion: { kind: 'deal', delay: k * Math.min(0.03, 0.6 / turnOf.length) } }
      })
      set({ groups: next, order: turnOf, phase: 'dealing' })
    },

    dealt() {
      if (get().phase === 'dealing') set({ phase: 'playing' })
    },

    pickUp(id) {
      if (!get().groups[id]) return
      set({ holding: id })
      get().raise(id)
    },

    letGo(id, at) {
      const { groups, layout } = get()
      const g = groups[id]
      if (!g || !layout) return
      patch(id, { ...put({ x: at.x, y: at.y, rot: g.rot }, g.box, layout), motion: { kind: 'settle' } })
      set({ holding: null })
      get().land(id)
    },

    turn(id, pivot) {
      const { groups, layout } = get()
      const g = groups[id]
      if (!g || !layout || busy(id)) return
      patch(id, { ...put(turnAbout(g, pivot), g.box, layout), motion: { kind: 'turn', pivot } })
      get().raise(id)
    },

    land(id) {
      const { groups, puzzle, layout, phase } = get()
      const g = groups[id]
      if (!g || !puzzle || !layout || phase !== 'playing' || g.joining !== null) return
      const others = Object.values(groups).filter((o) => o.id !== id && o.joining === null)
      const found = joins(g, others, (piece) => puzzle.pieces[piece].neighbours, layout.reach)
      if (found.length === 0) return
      // The one that was moved goes to the others, and so do any more it was let go between.
      const anchor = anchorOf(g, found)
      const next = { ...groups }
      for (const mover of [g, ...found]) {
        if (mover.id === anchor.id) continue
        const there = { x: anchor.x, y: anchor.y, rot: mover.rot }
        next[mover.id] = { ...groups[mover.id], ...there, place: placeOf(there, groups[mover.id].box, layout), motion: { kind: 'snap' }, joining: anchor.id }
      }
      set({ groups: next })
    },

    join(id) {
      const { groups, order, owner, layout } = get()
      const g = groups[id]
      if (!g || g.joining === null || !layout) return
      const anchor = groups[g.joining]
      if (!anchor) {
        patch(id, { joining: null })
        return
      }
      const next = { ...groups }
      delete next[id]
      const box = unionBox([anchor.box, g.box])
      next[anchor.id] = { ...anchor, pieces: [...anchor.pieces, ...g.pieces], box, place: placeOf(anchor, box, layout), joined: anchor.joined + 1 }
      const nextOwner = owner.slice()
      for (const piece of g.pieces) nextOwner[piece] = anchor.id
      set({ groups: next, owner: nextOwner, order: [...order.filter((o) => o !== id && o !== anchor.id), anchor.id] })
      if (Object.keys(next).length === 1) finish(anchor.id)
      // Once the last of those on their way to it is in, what has been put together may itself be in place beside others.
      else if (!busy(anchor.id)) get().land(anchor.id)
    },

    raise(id) {
      const { order } = get()
      if (order[order.length - 1] !== id) set({ order: [...order.filter((o) => o !== id), id] })
    },

    groupAt(p) {
      const { groups, order, owner, puzzle, layout } = get()
      if (!puzzle || !layout) return null
      for (let k = order.length - 1; k >= 0; k--) {
        const g = groups[order[k]]
        const piece = pieceAt(puzzle, toPicture(g, layout.scale, p))
        if (piece >= 0 && owner[piece] === g.id) return busy(g.id) ? null : g.id
      }
      return null
    },

    covered(id) {
      const { groups, order, owner, puzzle, layout } = get()
      const g = groups[id]
      if (!g || !puzzle || !layout) return false
      const mine = tableBox(g, layout.scale, g.box)
      for (let k = order.length - 1; order[k] !== id && k >= 0; k--) {
        const above = groups[order[k]]
        if (!boxesMeet(mine, tableBox(above, layout.scale, above.box))) continue
        for (const piece of g.pieces) {
          const samples = puzzle.pieces[piece].samples
          for (let s = 0; s < samples.length; s += 2) {
            const on = pieceAt(puzzle, toPicture(above, layout.scale, toTable(g, layout.scale, { x: samples[s], y: samples[s + 1] })), 0)
            if (on >= 0 && owner[on] === above.id) return true
          }
        }
      }
      return false
    },
  }
})
