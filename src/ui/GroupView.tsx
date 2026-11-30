import { animate, m, useMotionValue, useReducedMotion, useTransform, type AnimationPlaybackControls, type ValueAnimationTransition } from 'motion/react'
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Point } from '../game/geometry.ts'
import { outlineOf, seamsOf, type Puzzle } from '../game/puzzle.ts'
import { useGame, type Fruit, type Group } from '../state/store.ts'
import { HELD, HELD_AT, LYING, LYING_AT, paintFace, paintShadow, type Placed } from './paint.ts'

const SETTLE: ValueAnimationTransition<number> = { type: 'spring', stiffness: 520, damping: 38 }
const SWING: ValueAnimationTransition<number> = { type: 'spring', stiffness: 360, damping: 27 }
const LIFT: ValueAnimationTransition<number> = { type: 'spring', stiffness: 460, damping: 30 }
/** A piece carried from the fruit to where it is to lie: it sets off gently, is all but there in a third of a second, and stops. */
const CARRY: ValueAnimationTransition<number> = { type: 'spring', stiffness: 150, damping: 21 }

/** How high a piece is carried: not quite as high as one in hand. */
const CARRIED = 1.7
/** How long a piece takes from leaving the fruit to lying on the tray, in ms: the carry comes to rest after some 750, and the piece is then set down. */
export const FLIGHT = 950

/** A piece in hand is shown this much larger. */
const NEARER = 0.035

/**
 * What the table does to a group directly while it is in hand, between one change in the store and
 * the next: a drag moves it every frame without anything being stored or drawn again.
 */
export interface Hand {
  lift(): void
  follow(x: number, y: number): void
  /** A little jump, for a group that has only been brought to the top of the pile. */
  hop(): void
}

export const hands = new Map<number, Hand>()

const rotated = (v: Point, rad: number): Point => ({
  x: v.x * Math.cos(rad) - v.y * Math.sin(rad),
  y: v.x * Math.sin(rad) + v.y * Math.cos(rad),
})

const boxStyle = (p: Placed | undefined): CSSProperties =>
  p
    ? { left: p.left, top: p.top, width: p.width, height: p.height, transformOrigin: `${-p.left}px ${-p.top}px` }
    : { left: 0, top: 0, width: 0, height: 0 }

/** A group of pieces on the table. `dpr` is the screen's pixels to the CSS px. */
export const GroupView = memo(function GroupView({ id, dpr }: { id: number; dpr: number }) {
  const group = useGame((s) => s.groups[id])
  const z = useGame((s) => s.order.indexOf(id))
  const fruit = useGame((s) => s.fruit)
  const puzzle = useGame((s) => s.puzzle)
  const scale = useGame((s) => s.layout?.scale)
  const flat = useGame((s) => s.phase === 'whole')
  if (!group || !fruit || !puzzle || !scale) return null
  return <Body group={group} z={z} fruit={fruit} puzzle={puzzle} scale={scale} flat={flat} dpr={dpr} />
})

interface BodyProps {
  group: Group
  z: number
  fruit: Fruit
  puzzle: Puzzle
  scale: number
  /** Lying flat in the whole fruit, before the pieces are thrown: no piece casts a shadow on the next. */
  flat: boolean
  dpr: number
}

function Body({ group: g, z, fruit, puzzle, scale, flat, dpr }: BodyProps) {
  const reduced = useReducedMotion() ?? false
  const latest = useRef(g)
  useLayoutEffect(() => {
    latest.current = g
  })

  // The pieces are drawn again for a new size only once the window has stopped changing; until
  // then what was drawn is stretched to fit.
  const [drawnAt, setDrawnAt] = useState(scale)
  useEffect(() => {
    if (drawnAt === scale) return
    const timer = setTimeout(() => setDrawnAt(scale), 140)
    return () => clearTimeout(timer)
  }, [scale, drawnAt])

  const x = useMotionValue(g.x)
  const y = useMotionValue(g.y)
  const angle = useMotionValue(g.rot * 90)
  /** How high it is: 0 flat in the whole fruit, 1 lying on the tray, 2 in hand. */
  const height = useMotionValue(flat ? 0 : 1)
  /** A pulse when pieces join it. */
  const pulse = useMotionValue(1)
  /** What it takes to show at the present size what was drawn at another. */
  const stretch = useMotionValue(scale / drawnAt)
  /** The middle of what shows, in px from the picture's middle as drawn: growing and the pulse are about it. */
  const midX = useMotionValue(((g.box.x0 + g.box.x1) / 2) * drawnAt)
  const midY = useMotionValue(((g.box.y0 + g.box.y1) / 2) * drawnAt)
  const ratio = useMotionValue(dpr)
  useLayoutEffect(() => {
    stretch.set(scale / drawnAt)
    midX.set(((g.box.x0 + g.box.x1) / 2) * drawnAt)
    midY.set(((g.box.y0 + g.box.y1) / 2) * drawnAt)
    ratio.set(dpr)
  }, [scale, drawnAt, g.box, dpr, stretch, midX, midY, ratio])

  // At rest a canvas sits on whole screen pixels, so that what was drawn is shown as drawn.
  const placedAt = (dx: number, dy: number) => {
    const r = ratio.get()
    const grow = pulse.get() * (1 + NEARER * Math.max(0, height.get() - 1))
    const px = Math.round((x.get() + dx) * r) / r
    const py = Math.round((y.get() + dy) * r) / r
    return `translate3d(${px}px, ${py}px, 0) rotate(${angle.get()}deg) scale(${stretch.get()}) translate(${midX.get()}px, ${midY.get()}px) scale(${grow}) translate(${-midX.get()}px, ${-midY.get()}px)`
  }
  const faceAt = useTransform(() => placedAt(0, 0))
  const lyingAt = useTransform(() => placedAt(LYING_AT.x, LYING_AT.y))
  const heldAt = useTransform(() => {
    const up = Math.max(0, height.get() - 1)
    return placedAt(LYING_AT.x + HELD_AT.x * up, LYING_AT.y + HELD_AT.y * up)
  })
  const lyingShows = useTransform(() => {
    const h = height.get()
    return Math.min(1, Math.max(0, h)) * (1 - 0.65 * Math.min(1, Math.max(0, h - 1)))
  })
  const heldShows = useTransform(() => Math.min(1, Math.max(0, height.get() - 1)))

  // Draw the pieces and their shadows: when pieces join, and for a new size.
  const face = useRef<HTMLCanvasElement>(null)
  const lying = useRef<HTMLCanvasElement>(null)
  const held = useRef<HTMLCanvasElement>(null)
  const [placed, setPlaced] = useState<{ face: Placed; lying: Placed; held: Placed } | null>(null)
  useLayoutEffect(() => {
    const at = paintFace(face.current!, fruit.image, outlineOf(puzzle, g.pieces), g.box, drawnAt * dpr, dpr, seamsOf(puzzle, g.pieces))
    setPlaced({
      face: at,
      lying: paintShadow(lying.current!, face.current!, at, dpr, LYING, 1),
      held: paintShadow(held.current!, face.current!, at, dpr, HELD, 0.4),
    })
  }, [g.pieces, g.box, drawnAt, dpr, fruit, puzzle])

  const runs = useRef<{ stop(): void }[]>([])
  const rising = useRef<AnimationPlaybackControls | null>(null)
  const stop = () => {
    runs.current.forEach((run) => run.stop())
    runs.current = []
  }
  const raise = (to: number | number[], how: ValueAnimationTransition<number>) => {
    rising.current?.stop()
    rising.current = null
    if (reduced) height.set(typeof to === 'number' ? to : to[to.length - 1])
    else rising.current = animate(height, to, how)
  }

  // Go to wherever the store has put the group, in the manner the change asks for.
  useLayoutEffect(() => {
    const motion = g.motion
    const goal = { x: g.x, y: g.y, angle: g.rot * 90 }
    const game = useGame.getState()
    stop()
    if (motion.kind === 'jump' || reduced) {
      x.set(goal.x)
      y.set(goal.y)
      angle.set(goal.angle)
      rising.current?.stop()
      height.set(flat ? 0 : 1)
      // The store waits to hear that a turn is over, or that a group has been drawn into place.
      if (motion.kind === 'turn') queueMicrotask(() => game.land(g.id))
      if (motion.kind === 'snap') queueMicrotask(() => game.join(g.id))
      return
    }
    const from = { x: x.get(), y: y.get(), angle: angle.get() }
    const along = (k: number) => {
      x.set(from.x + (goal.x - from.x) * k)
      y.set(from.y + (goal.y - from.y) * k)
      angle.set(from.angle + (goal.angle - from.angle) * k)
    }
    switch (motion.kind) {
      case 'deal': {
        // Picked up out of the fruit, carried over to its place, and set down there.
        let stopped = false
        const carry = animate(0, 1, { ...CARRY, delay: motion.delay, onUpdate: along })
        runs.current.push({
          stop: () => {
            stopped = true
            carry.stop()
          },
        })
        raise(CARRIED, { ...LIFT, delay: motion.delay })
        carry.then(() => {
          if (!stopped) raise(1, SETTLE)
        })
        break
      }
      case 'settle':
        runs.current.push(animate(x, goal.x, SETTLE), animate(y, goal.y, SETTLE), animate(angle, goal.angle, SETTLE))
        raise(1, SETTLE)
        break
      case 'turn': {
        // Swing round the point that was clicked: the middle travels on an arc, not a chord. If the
        // store then had to push the group back into the tray, that comes in along the way.
        const { pivot } = motion
        const arm = { x: from.x - pivot.x, y: from.y - pivot.y }
        const sweep = ((goal.angle - from.angle) * Math.PI) / 180
        const end = rotated(arm, sweep)
        const push = { x: goal.x - pivot.x - end.x, y: goal.y - pivot.y - end.y }
        runs.current.push(
          animate(0, 1, {
            ...SWING,
            onUpdate: (k) => {
              const at = rotated(arm, sweep * k)
              x.set(pivot.x + at.x + push.x * k)
              y.set(pivot.y + at.y + push.y * k)
              angle.set(from.angle + (goal.angle - from.angle) * k)
            },
            onComplete: () => useGame.getState().land(g.id),
          }),
        )
        raise(1, SETTLE)
        break
      }
      case 'snap':
        runs.current.push(
          animate(0, 1, { duration: 0.12, ease: 'easeOut', onUpdate: along, onComplete: () => useGame.getState().join(g.id) }),
        )
        raise(1, SETTLE)
        break
      case 'home':
        runs.current.push(animate(0, 1, { duration: 0.9, ease: [0.3, 0.1, 0.2, 1], onUpdate: along }))
        raise([height.get(), 2, 2, 1], { duration: 1.05, times: [0, 0.25, 0.7, 1], ease: 'easeInOut' })
        break
    }
    // Runs once for each new place of the group; everything else it reads is a ref or a motion value.
  }, [g.x, g.y, g.rot, g.motion])

  // A pulse each time pieces join.
  useEffect(() => {
    if (g.joined === 0 || reduced) return
    const run = animate(pulse, [1, 1.04, 1], { duration: 0.32, ease: 'easeOut' })
    return () => run.stop()
  }, [g.joined])

  useEffect(() => {
    hands.set(g.id, {
      lift() {
        stop()
        // Whatever turn it was in the middle of is finished in the hand.
        if (reduced) angle.set(latest.current.rot * 90)
        else runs.current.push(animate(angle, latest.current.rot * 90, LIFT))
        raise(2, LIFT)
      },
      follow(nx, ny) {
        x.set(nx)
        y.set(ny)
      },
      hop() {
        raise([height.get(), 1.7, 1], { duration: 0.3, ease: 'easeOut' })
      },
    })
    return () => {
      hands.delete(g.id)
    }
  })

  useEffect(
    () => () => {
      stop()
      rising.current?.stop()
    },
    [],
  )

  return (
    <div className={`group${flat ? ' group-whole' : ''}`} style={{ zIndex: z + 1 }}>
      <m.canvas ref={held} className="group-layer" style={{ ...boxStyle(placed?.held), transform: heldAt, opacity: heldShows }} />
      <m.canvas ref={lying} className="group-layer" style={{ ...boxStyle(placed?.lying), transform: lyingAt, opacity: lyingShows }} />
      <m.canvas ref={face} className="group-layer" style={{ ...boxStyle(placed?.face), transform: faceAt }} />
    </div>
  )
}
