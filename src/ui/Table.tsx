import { useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/shallow'
import { tableBox, type Point } from '../game/geometry.ts'
import { LEVELS } from '../game/levels.ts'
import { intoRoom } from '../game/room.ts'
import { useGame } from '../state/store.ts'
import { Finish } from './Finish.tsx'
import { loadFruit } from './fruit.ts'
import { FLIGHT, GroupView, hands } from './GroupView.tsx'
import { LevelBar } from './LevelBar.tsx'
import { Look } from './Look.tsx'
import { WholeShadow } from './WholeShadow.tsx'

/** The tray's wall: pieces keep this far in from its rim, in px. */
const WALL = 22
/** How long the whole fruit lies there before its pieces are thrown, in ms. */
const LOOK = 650

/** A press on a group, from pointer down to pointer up: a click if it never moved, a drag if it did. */
interface Session {
  id: number
  pointerId: number
  mouse: boolean
  /** Where the press started, in screen px. */
  startX: number
  startY: number
  /** From the pointer to the group's place, in table px. */
  grab: Point
  /** Where the group is now held. */
  at: Point
  dragging: boolean
}

/** The screen's pixels to the CSS px, kept up to date as the window moves between screens or is zoomed. */
function usePixelRatio(): number {
  const [ratio, setRatio] = useState(() => window.devicePixelRatio || 1)
  useEffect(() => {
    const query = window.matchMedia(`(resolution: ${ratio}dppx)`)
    const changed = () => setRatio(window.devicePixelRatio || 1)
    query.addEventListener('change', changed)
    return () => query.removeEventListener('change', changed)
  }, [ratio])
  return ratio
}

/**
 * The tray the pieces lie in: it fills the window. Everything the mouse does to the pieces is taken
 * here: which group is under the pointer is worked out from their shapes, not left to the browser,
 * whose idea of a canvas is its whole rectangle.
 */
export function Table() {
  const tray = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLElement>(null)
  /** Where the tray is on screen; measured when it resizes and at the start of each press. */
  const frame = useRef<DOMRect | null>(null)
  const session = useRef<Session | null>(null)
  const dpr = usePixelRatio()
  const reduced = useReducedMotion() ?? false

  const level = useGame((s) => s.level)
  const opened = useGame((s) => s.opened)
  const phase = useGame((s) => s.phase)
  const game = useGame((s) => s.game)
  const ready = useGame((s) => s.puzzle !== null)
  // In a fixed order: the pile is stacked by z-index, so bringing a group to the top moves nothing in the page.
  const ids = useGame(useShallow((s) => Object.keys(s.groups).map(Number)))
  const [failed, setFailed] = useState(false)
  /** Is the fruit being looked at whole, over the table? */
  const [looking, setLooking] = useState(false)

  // The room for pieces: the tray inside its wall, below the row of levels.
  useLayoutEffect(() => {
    const el = tray.current!
    const measure = () => {
      frame.current = el.getBoundingClientRect()
      useGame.getState().setRoom({
        left: WALL,
        top: Math.max(WALL, bar.current?.offsetHeight ?? 0),
        right: el.clientWidth - WALL,
        bottom: el.clientHeight - WALL,
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    if (bar.current) observer.observe(bar.current)
    return () => observer.disconnect()
  }, [])

  // Fetch the level's picture each time a level is opened.
  useEffect(() => {
    let wanted = true
    setFailed(false)
    setLooking(false)
    loadFruit(LEVELS[level]).then(
      (fruit) => wanted && useGame.getState().begin(fruit),
      () => wanted && setFailed(true),
    )
    return () => {
      wanted = false
    }
  }, [level, opened])

  // A new game: the fruit lies whole for a moment, then its pieces are thrown out over the tray.
  useEffect(() => {
    if (phase === 'whole') {
      const timer = setTimeout(() => useGame.getState().deal(), reduced ? 0 : LOOK)
      return () => clearTimeout(timer)
    }
    if (phase === 'dealing') {
      // They leave one after another: play begins when the last to leave has been set down.
      const leaving = Object.values(useGame.getState().groups).map((g) => (g.motion.kind === 'deal' ? g.motion.delay : 0))
      const timer = setTimeout(() => useGame.getState().dealt(), reduced ? 0 : Math.max(0, ...leaving) * 1000 + FLIGHT)
      return () => clearTimeout(timer)
    }
  }, [phase, game, reduced])

  // Handles for automated browser checks; stripped from production builds.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __game: useGame })
  }, [])

  const toTable = (e: { clientX: number; clientY: number }): Point => {
    const r = frame.current ?? tray.current!.getBoundingClientRect()
    return { x: e.clientX - r.left - tray.current!.clientLeft, y: e.clientY - r.top - tray.current!.clientTop }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    frame.current = e.currentTarget.getBoundingClientRect()
    const state = useGame.getState()
    if (e.button !== 0 || session.current || state.phase !== 'playing') return
    const p = toTable(e)
    const id = state.groupAt(p)
    if (id === null) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const g = state.groups[id]
    session.current = {
      id,
      pointerId: e.pointerId,
      mouse: e.pointerType === 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      grab: { x: g.x - p.x, y: g.y - p.y },
      at: { x: g.x, y: g.y },
      dragging: false,
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = session.current
    const state = useGame.getState()
    if (!s) {
      // Show that a piece can be taken hold of.
      if (e.pointerType === 'mouse') {
        const over = state.phase === 'playing' && state.groupAt(toTable(e)) !== null
        e.currentTarget.style.cursor = over ? 'grab' : ''
      }
      return
    }
    if (s.pointerId !== e.pointerId) return
    const g = state.groups[s.id]
    if (!g || !state.layout) return
    if (!s.dragging) {
      if (Math.hypot(e.clientX - s.startX, e.clientY - s.startY) < (s.mouse ? 4 : 8)) return
      s.dragging = true
      state.pickUp(s.id)
      hands.get(s.id)?.lift()
      e.currentTarget.style.cursor = 'grabbing'
    }
    // The group follows the pointer, held by the point that was pressed, but stops at the tray's wall.
    const p = toTable(e)
    const pose = { x: p.x + s.grab.x, y: p.y + s.grab.y, rot: g.rot }
    const back = intoRoom(tableBox(pose, state.layout.scale, g.box), state.layout.room)
    s.at = { x: pose.x + back.x, y: pose.y + back.y }
    hands.get(s.id)?.follow(s.at.x, s.at.y)
  }

  const end = (e: React.PointerEvent<HTMLDivElement>, click: boolean) => {
    const s = session.current
    if (!s || s.pointerId !== e.pointerId) return
    session.current = null
    const state = useGame.getState()
    if (!state.groups[s.id]) return
    if (s.dragging) {
      e.currentTarget.style.cursor = s.mouse ? 'grab' : ''
      state.letGo(s.id, s.at)
    } else if (click && state.phase === 'playing') {
      // A click turns the piece. One lying under others first comes up on top of them, with a
      // little hop, and turns on the next click.
      if (state.covered(s.id)) {
        state.raise(s.id)
        hands.get(s.id)?.hop()
      } else state.turn(s.id, toTable(e))
    }
  }

  return (
    <div className="board">
      <div
        ref={tray}
        className="tray"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => end(e, true)}
        onPointerCancel={(e) => end(e, false)}
        onLostPointerCapture={(e) => end(e, false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* There is nothing to look at until the fruit has come and been cut. */}
        <LevelBar ref={bar} onLook={() => setLooking(useGame.getState().puzzle !== null)} />
        {(phase === 'whole' || phase === 'dealing') && <WholeShadow key={game} dpr={dpr} />}
        {ready && ids.map((id) => <GroupView key={`${game}:${id}`} id={id} dpr={dpr} />)}
        {phase === 'done' && <Finish key={game} />}
        {failed && (
          <p className="notice" role="alert">
            水果图片没有加载出来，刷新页面再试一次。
          </p>
        )}
      </div>
      {/* Outside the tray: what is done to it is not for the pieces lying under it. */}
      {looking && ready && <Look dpr={dpr} onClose={() => setLooking(false)} />}
    </div>
  )
}
