import { LEVELS } from '../game/levels.ts'
import { useGame } from '../state/store.ts'

/**
 * The fruit is whole again: say so under it, and offer the next one. After the last level the next
 * one is the first again.
 */
export function Finish() {
  const level = useGame((s) => s.level)
  const open = useGame((s) => s.open)
  const last = level === LEVELS.length - 1
  const next = last ? 0 : level + 1
  return (
    <>
      <div className="ripple" aria-hidden="true" />
      <div className="finish">
        <p className="finish-title">{LEVELS[level].name}拼好了</p>
        <button type="button" className="finish-next" onClick={() => open(next)}>
          {last ? `从${LEVELS[next].name}再来一遍` : `下一关：${LEVELS[next].name}`}
        </button>
      </div>
    </>
  )
}
