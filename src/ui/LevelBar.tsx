import type { Ref } from 'react'
import { LEVELS } from '../game/levels.ts'
import { useGame } from '../state/store.ts'
import { thumbOf } from './fruit.ts'

/** The longer side of a fruit in the row, in px, for one that fills the table's shorter side: the row is the game in miniature. */
const FULL = 54
/** But none smaller than this, or the smallest fruits could not be made out. */
const LEAST = 24

/**
 * The levels in a row along the top of the tray, each with its fruit, drawn as large against the
 * others as it is in the game: small to large, few pieces to many. The one being played is marked
 * and says how many pieces it has; any of the others can be gone to.
 */
export function LevelBar({ ref }: { ref?: Ref<HTMLElement> }) {
  const level = useGame((s) => s.level)
  const finished = useGame((s) => s.finished)
  const open = useGame((s) => s.open)
  return (
    <nav ref={ref} className="levels" aria-label="关卡">
      <ol>
        {LEVELS.map((l, i) => {
          const tall = Math.max(LEAST, FULL * l.size) * Math.min(1, l.height / l.width)
          return (
            <li key={l.id}>
              <button
                type="button"
                className="level"
                aria-current={i === level ? 'step' : undefined}
                title={`${l.name}　${l.pieces} 块`}
                onClick={() => {
                  if (i !== level) open(i)
                }}
              >
                <span className="level-fruit">
                  <img src={thumbOf(l)} alt="" draggable={false} style={{ height: tall }} />
                </span>
                <span className="level-words">
                  <span className="level-name">{l.name}</span>
                  {i === level && <span className="level-count">{l.pieces} 块</span>}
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
          )
        })}
      </ol>
    </nav>
  )
}
