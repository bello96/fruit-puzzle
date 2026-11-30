import { animate, useReducedMotion, type AnimationPlaybackControls } from 'motion/react'
import { useCallback, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { LEVELS } from '../game/levels.ts'
import { useGame } from '../state/store.ts'
import { thumbOf } from './fruit.ts'

/** Which ways the row can still be turned, when there are more levels than fit across the tray. */
interface Turns {
  back: boolean
  on: boolean
}

/** A stretch of the row, in px along it: the part in view, or the place of one level. */
interface Span {
  left: number
  right: number
}

/** How long the row takes to slide to another stretch of the levels, in s. */
const SLIDE = 0.3

/**
 * The levels in one row along the top of the tray, each with its fruit: small to large, few pieces
 * to many. The one being played is marked and says how many pieces it has; any of the others can be
 * gone to.
 *
 * The row never wraps. Where the tray is too narrow for all of it, an arrow at either end turns it
 * to the levels before and after, a trayful at a time; it can also be scrolled as any row can, by a
 * finger or a trackpad. The level being played is brought into view whenever it changes.
 *
 * A click on the fruit of the level being played asks for a look at it whole (`onLook`).
 */
export function LevelBar({ onLook, ref }: { onLook: () => void; ref?: Ref<HTMLElement> }) {
  const level = useGame((s) => s.level)
  const finished = useGame((s) => s.finished)
  const open = useGame((s) => s.open)
  const reduced = useReducedMotion() ?? false

  const view = useRef<HTMLDivElement>(null)
  /** The row on its way to where an arrow, or a change of level, has sent it. */
  const slide = useRef<{ to: number; run: AnimationPlaybackControls } | null>(null)
  /** Null while all the levels fit and there is nothing to turn. */
  const [turns, setTurns] = useState<Turns | null>(null)
  /** The room there is for the row, in px: when it changes, the level being played may have gone out of view. */
  const [room, setRoom] = useState(0)

  /** Where the row is, or is on its way to. */
  const at = (el: HTMLElement) => slide.current?.to ?? el.scrollLeft

  const measure = useCallback(() => {
    const el = view.current
    if (!el) return
    const bar = el.parentElement!
    const style = getComputedStyle(bar)
    const across = bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const fits = el.firstElementChild!.getBoundingClientRect().width <= across + 0.5
    const end = el.scrollWidth - el.clientWidth
    const next = fits ? null : { back: at(el) > 0.5, on: at(el) < end - 0.5 }
    setTurns((was) => ((was === null) === (next === null) && was?.back === next?.back && was?.on === next?.on ? was : next))
    setRoom(Math.round(across))
    // How far there is still to scroll each way, as the row is now: what is cut off at an end fades out by that (see .levels-view).
    el.style.setProperty('--back', `${Math.max(0, el.scrollLeft)}px`)
    el.style.setProperty('--on', `${Math.max(0, end - el.scrollLeft)}px`)
  }, [])

  useLayoutEffect(() => {
    const el = view.current!
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el.parentElement!)
    observer.observe(el)
    observer.observe(el.firstElementChild!)
    return () => {
      observer.disconnect()
      slide.current?.run.stop()
    }
  }, [measure])

  /** What is in view of the row once it is where it is going, and where each level is, all in px along the row. */
  const lie = (el: HTMLElement): { inset: number; seen: Span; places: Span[] } => {
    const style = getComputedStyle(el)
    const inset = parseFloat(style.paddingLeft)
    // The end of the row fades over this much of a level standing at it: the space inside the level's edge, with nothing in it.
    const faded = Math.max(0, parseFloat(style.getPropertyValue('--fade')) - inset)
    const box = el.getBoundingClientRect()
    const places = Array.from(el.querySelectorAll('.level'), (tab) => {
      const r = tab.getBoundingClientRect()
      // The figure by the name of the level being played hangs out past the level's own edge: it is to stand clear of the fade too.
      const figure = tab.querySelector('.level-count')?.getBoundingClientRect()
      const right = figure ? Math.max(r.right, figure.right + faded) : r.right
      return { left: r.left - box.left + el.scrollLeft, right: right - box.left + el.scrollLeft }
    })
    return { inset, seen: { left: at(el) + inset, right: at(el) + el.clientWidth - inset }, places }
  }

  const halt = () => {
    slide.current?.run.stop()
    slide.current = null
  }

  const go = (to: number, sliding: boolean) => {
    const el = view.current!
    halt()
    const goal = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, to))
    if (!sliding || reduced || Math.abs(goal - el.scrollLeft) < 1) el.scrollLeft = goal
    else {
      const run = animate(el.scrollLeft, goal, {
        duration: SLIDE,
        ease: [0.25, 0.1, 0.25, 1],
        onUpdate: (v) => {
          el.scrollLeft = v
        },
        onComplete: () => {
          slide.current = null
          measure()
        },
      })
      slide.current = { to: goal, run }
    }
    measure()
  }

  /**
   * Turn the row a trayful on or back: the first level cut off at that end, or out of view beyond
   * it, comes to stand whole at the other end, so that none is ever skipped or left cut in two.
   */
  const turn = (by: 1 | -1) => {
    const el = view.current!
    const { inset, seen, places } = lie(el)
    if (by > 0) {
      const cut = places.find((p) => p.right > seen.right + 0.5)
      if (cut) go(cut.left - inset, true)
    } else {
      const cut = places.reverse().find((p) => p.left < seen.left - 0.5)
      if (cut) go(cut.right + inset - el.clientWidth, true)
    }
  }

  // The level being played is kept in view: the row slides to it when another level is gone to, and
  // is put there at once when the tray changes size.
  const shown = useRef(level)
  const scrolls = turns !== null
  useLayoutEffect(() => {
    const changed = shown.current !== level
    shown.current = level
    const el = view.current!
    if (!scrolls) return
    const { inset, seen, places } = lie(el)
    const now = places[level]
    if (now.left < seen.left - 0.5) go(now.left - inset, changed)
    else if (now.right > seen.right + 0.5) go(now.right + inset - el.clientWidth, changed)
    // Runs for a new level and a new size of the row; `go` and `lie` read only refs and the page.
  }, [level, scrolls, room])

  const arrow = (by: 1 | -1) => (
    <button
      type="button"
      className="levels-turn"
      tabIndex={-1}
      aria-label={by < 0 ? '前面的关卡' : '后面的关卡'}
      disabled={by < 0 ? !turns?.back : !turns?.on}
      onClick={() => turn(by)}
    >
      <svg viewBox="0 0 9 16" aria-hidden="true">
        <path d={by < 0 ? 'M7.5 1.5 1.5 8l6 6.5' : 'M1.5 1.5 7.5 8l-6 6.5'} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )

  return (
    <nav ref={ref} className="levels" aria-label="关卡" data-turns={scrolls ? '' : undefined}>
      {scrolls && arrow(-1)}
      {/* A finger or a wheel takes the row over from wherever an arrow was sending it. */}
      <div ref={view} className="levels-view" onScroll={measure} onPointerDown={halt} onWheel={halt}>
        <ol>
          {LEVELS.map((l, i) => (
            <li key={l.id}>
              <button
                type="button"
                className="level"
                aria-current={i === level ? 'step' : undefined}
                aria-haspopup={i === level ? 'dialog' : undefined}
                title={`${l.name}　${l.pieces} 块`}
                onClick={(e) => {
                  if (i !== level) open(i)
                  // The level being played: a click on its fruit, or choosing it from the keyboard, shows the fruit whole.
                  else if (e.detail === 0 || (e.target as Element).closest('.level-fruit')) onLook()
                }}
              >
                {/* The picture's shape is said beforehand, so that the row is as long before the pictures come as after. */}
                <img className="level-fruit" src={thumbOf(l)} width={l.width} height={l.height} alt="" draggable={false} />
                <span className="level-words">
                  <span className="level-name">
                    {l.name}
                    {/* How many pieces: a small figure at the top right corner of the name, taking no room in the row. */}
                    {i === level && <sup className="level-count">{l.pieces}</sup>}
                  </span>
                  {finished.includes(l.id) && (
                    <span className="level-done" role="img" aria-label="已拼好">
                      <svg viewBox="0 0 12 12" aria-hidden="true">
                        <path d="M2.2 6.4 5 9l4.8-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {scrolls && arrow(1)}
    </nav>
  )
}
