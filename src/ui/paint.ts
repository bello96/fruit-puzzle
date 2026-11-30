import type { Box } from '../game/geometry.ts'

/** Where a canvas goes, in CSS px from the middle of the fruit's picture (before the group is moved or turned). */
export interface Placed {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Draw a group of pieces: the picture, cut along the group's outline.
 *
 * `loops` and `box` are in picture px from the picture's middle; `k` is canvas px to the picture px
 * (the scale it is shown at times the screen's pixel ratio). The canvas is sized to whole screen
 * pixels round what shows, so that it is put on screen without being resampled.
 */
export function paintFace(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  loops: readonly Float32Array[],
  box: Box,
  k: number,
  dpr: number,
): Placed {
  const left = Math.floor(box.x0 * k) - 1
  const top = Math.floor(box.y0 * k) - 1
  const right = Math.ceil(box.x1 * k) + 1
  const bottom = Math.ceil(box.y1 * k) + 1
  canvas.width = right - left
  canvas.height = bottom - top
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(k, 0, 0, k, -left, -top)

  const path = new Path2D()
  for (const loop of loops) {
    path.moveTo(loop[0], loop[1])
    for (let i = 2; i < loop.length; i += 2) path.lineTo(loop[i], loop[i + 1])
    path.closePath()
  }

  ctx.save()
  ctx.clip(path)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)
  ctx.restore()

  // The cut edge: a touch darker just inside it, as the edge of a cut card is. Only where there is
  // fruit (source-atop): the fruit's own outline is left as the photograph has it. A line drawn
  // along the outline shows only its inner half, the outer half falling where nothing is drawn.
  ctx.globalCompositeOperation = 'source-atop'
  ctx.lineJoin = 'round'
  const px = dpr / k
  ctx.strokeStyle = 'rgb(46 30 20 / 0.16)'
  ctx.lineWidth = 2 * 2.4 * px
  ctx.stroke(path)
  ctx.strokeStyle = 'rgb(38 24 16 / 0.34)'
  ctx.lineWidth = 2 * 0.75 * px
  ctx.stroke(path)
  ctx.globalCompositeOperation = 'source-over'

  return { left: left / dpr, top: top / dpr, width: canvas.width / dpr, height: canvas.height / dpr }
}

/** The shadow of a piece lying on the tray: close and dark right at its edge, with a little haze round that. */
export const LYING: readonly ShadowLayer[] = [
  { blur: 1.8, alpha: 0.46 },
  { blur: 8, alpha: 0.24 },
]
/** The shadow of a piece held above the tray: wide and soft. */
export const HELD: readonly ShadowLayer[] = [{ blur: 28, alpha: 0.36 }]
/** Where the light throws them, in px: down and a little to the right. */
export const LYING_AT = { x: 1.2, y: 2.6 }
export const HELD_AT = { x: 10, y: 24 }

export interface ShadowLayer {
  /** How far the shadow spreads, in CSS px (as for a CSS shadow's blur). */
  blur: number
  /** How dark it is. */
  alpha: number
}

/**
 * Draw the shadow a painted group casts: its shape, blurred, in one or more layers. `detail` is how
 * finely it is drawn against the face (a soft shadow needs far fewer pixels). The shadow is drawn
 * straight under the face; whoever places it moves it to where the light throws it.
 */
export function paintShadow(
  canvas: HTMLCanvasElement,
  face: HTMLCanvasElement,
  placed: Placed,
  dpr: number,
  layers: readonly ShadowLayer[],
  detail: number,
): Placed {
  const w = Math.max(1, Math.ceil(face.width * detail))
  const h = Math.max(1, Math.ceil(face.height * detail))
  const pad = Math.ceil(Math.max(...layers.map((l) => l.blur)) * 1.6 * dpr * detail) + 2
  canvas.width = w + 2 * pad
  canvas.height = h + 2 * pad
  const ctx = canvas.getContext('2d')!
  // A canvas shadow is the blurred shape of whatever is drawn. The face itself is drawn far off the
  // canvas, and its shadow thrown back onto it: so only the shadow lands.
  const away = canvas.width + w + 64
  ctx.shadowOffsetX = away
  ctx.shadowOffsetY = 0
  for (const layer of layers) {
    ctx.shadowColor = `rgb(22 30 52 / ${layer.alpha})`
    ctx.shadowBlur = layer.blur * dpr * detail
    ctx.drawImage(face, pad - away, pad, w, h)
  }
  const px = 1 / (dpr * detail)
  return { left: placed.left - pad * px, top: placed.top - pad * px, width: canvas.width * px, height: canvas.height * px }
}
