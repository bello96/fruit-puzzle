import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { lookFor } from '../game/layout.ts'
import { boxOf, outlineOf } from '../game/puzzle.ts'
import { useGame } from '../state/store.ts'
import { LYING, LYING_AT, paintFace, paintShadow, paintWhole, type Placed } from './paint.ts'

const windowSize = () => ({ width: window.innerWidth, height: window.innerHeight })

/**
 * A look at the fruit whole, for whoever is putting it together: on a plate held over the table,
 * large, every piece in its place and this game's cuts showing between them, as it lay before the
 * pieces were thrown. Brought up from the row of levels; a click anywhere, or Escape, asks for it
 * to be put away (`onClose`), and whoever shows it then takes it off the page.
 * `dpr` is the screen's pixels to the CSS px.
 */
export function Look({ dpr, onClose }: { dpr: number; onClose: () => void }) {
  const fruit = useGame((s) => s.fruit)
  const puzzle = useGame((s) => s.puzzle)
  const dialog = useRef<HTMLDialogElement>(null)
  const face = useRef<HTMLCanvasElement>(null)
  const shadow = useRef<HTMLCanvasElement>(null)
  const [placed, setPlaced] = useState<{ face: Placed; shadow: Placed } | null>(null)

  const [win, setWin] = useState(windowSize)
  useEffect(() => {
    const resized = () => setWin(windowSize())
    window.addEventListener('resize', resized)
    return () => window.removeEventListener('resize', resized)
  }, [])

  // Over everything else on the page, which is out of reach for as long as this is up. Closing it
  // on the way out hands the keyboard back to whatever had it.
  useLayoutEffect(() => {
    const el = dialog.current
    if (!el) return
    el.showModal()
    return () => el.close()
  }, [])

  const box = useMemo(() => puzzle && boxOf(puzzle, puzzle.pieces.map((p) => p.id)), [puzzle])
  const look = box && lookFor(box.x1 - box.x0, box.y1 - box.y0, win, dpr)
  const scale = look?.scale

  useLayoutEffect(() => {
    if (!fruit || !puzzle || !box || !scale || !face.current || !shadow.current) return
    const pieces = puzzle.pieces.map((p) => ({ loops: outlineOf(puzzle, [p.id]), box: p.box }))
    const painted = paintWhole(face.current, fruit.image, pieces, box, scale * dpr, dpr)
    // Its shadow is that of the fruit in one piece: the cuts cast none.
    const whole = document.createElement('canvas')
    const shape = paintFace(whole, fruit.image, outlineOf(puzzle, puzzle.pieces.map((p) => p.id)), box, scale * dpr, dpr)
    setPlaced({ face: painted, shadow: paintShadow(shadow.current, whole, shape, dpr, LYING, 1) })
  }, [fruit, puzzle, box, scale, dpr])

  if (!fruit || !puzzle || !box || !look) return null
  // The canvases are placed from the corner of what shows of the picture: the plate is cut to that.
  const laid = (p: Placed | undefined, dx = 0, dy = 0) =>
    p ? { left: p.left - box.x0 * look.scale + dx, top: p.top - box.y0 * look.scale + dy, width: p.width, height: p.height } : { width: 0, height: 0 }
  return (
    <dialog
      ref={dialog}
      className="look"
      aria-label={`${fruit.level.name}拼好的样子`}
      onClick={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="look-plate" style={{ margin: look.margin, padding: look.border }}>
        <div className="look-fruit" role="img" aria-label={fruit.level.name} style={{ width: (box.x1 - box.x0) * look.scale, height: (box.y1 - box.y0) * look.scale }}>
          <canvas ref={shadow} style={laid(placed?.shadow, LYING_AT.x, LYING_AT.y)} />
          <canvas ref={face} style={laid(placed?.face)} />
        </div>
      </div>
    </dialog>
  )
}
