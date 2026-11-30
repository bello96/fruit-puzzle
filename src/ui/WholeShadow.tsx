import { useLayoutEffect, useRef, useState } from 'react'
import { boxOf, outlineOf } from '../game/puzzle.ts'
import { useGame, wholePose } from '../state/store.ts'
import { LYING, LYING_AT, paintFace, paintShadow, type Placed } from './paint.ts'

/**
 * The shadow of the whole fruit, while it lies there before its pieces are thrown. The pieces cast
 * none of their own then (each would fall on the piece next to it), so without this the fruit would
 * seem to float. It fades as they leave.
 */
export function WholeShadow({ dpr }: { dpr: number }) {
  const fruit = useGame((s) => s.fruit)
  const puzzle = useGame((s) => s.puzzle)
  const layout = useGame((s) => s.layout)
  const lying = useGame((s) => s.phase === 'whole')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [placed, setPlaced] = useState<Placed | null>(null)
  const scale = layout?.scale

  useLayoutEffect(() => {
    if (!fruit || !puzzle || !scale || !canvas.current) return
    const all = puzzle.pieces.map((p) => p.id)
    const face = document.createElement('canvas')
    const at = paintFace(face, fruit.image, outlineOf(puzzle, all), boxOf(puzzle, all), scale * dpr, dpr)
    setPlaced(paintShadow(canvas.current, face, at, dpr, LYING, 1))
  }, [fruit, puzzle, scale, dpr])

  if (!puzzle || !layout) return null
  const pose = wholePose(puzzle, layout)
  return (
    <canvas
      ref={canvas}
      className={lying ? 'whole-shadow' : 'whole-shadow whole-shadow-leaving'}
      style={
        placed
          ? { left: pose.x + placed.left + LYING_AT.x, top: pose.y + placed.top + LYING_AT.y, width: placed.width, height: placed.height }
          : { width: 0, height: 0 }
      }
    />
  )
}
