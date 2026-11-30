import type { Mask } from '../game/cut.ts'
import { cutGrid, type Level } from '../game/levels.ts'
import type { Fruit } from '../state/store.ts'

/** Where a level's picture is served from. */
export const pictureOf = (level: Level): string => `${import.meta.env.BASE_URL}fruits/${level.file}`

/** The small picture of a level's fruit, for the row of levels: a file of its own, so that the row does not fetch every level's picture. */
export const thumbOf = (level: Level): string => `${import.meta.env.BASE_URL}fruits/${level.file.replace(/\.webp$/, '.thumb.webp')}`

/** A cell of the cutting grid counts as fruit from this much cover (of 255): low, so that a thin stalk is not lost. */
const SOLID = 40

const loaded = new Map<string, Promise<Fruit>>()

/** A level's picture, and the fruit's shape read off its transparency on the grid it will be cut on. Fetched once. */
export function loadFruit(level: Level): Promise<Fruit> {
  let fruit = loaded.get(level.id)
  if (!fruit) {
    fruit = fetchFruit(level)
    // A picture that failed to come may be asked for again.
    fruit.catch(() => loaded.delete(level.id))
    loaded.set(level.id, fruit)
  }
  return fruit
}

async function fetchFruit(level: Level): Promise<Fruit> {
  const image = new Image()
  image.decoding = 'async'
  image.src = pictureOf(level)
  await image.decode()
  return { level, image, mask: maskOf(image, level) }
}

function maskOf(image: HTMLImageElement, level: Level): Mask {
  const { w, h } = cutGrid(level)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  const inside = new Uint8Array(w * h)
  for (let i = 0; i < inside.length; i++) inside[i] = data[i * 4 + 3] >= SOLID ? 1 : 0
  return { w, h, inside }
}
