/** One fruit to put together. The levels go from small to large: a larger fruit is cut into more pieces. */
export interface Level {
  id: string
  name: string
  /** The picture, in public/fruits: the fruit on a transparent ground. */
  file: string
  /** The picture's size in px. Must match the file (scripts/prepare-fruits.mjs prints it). */
  width: number
  height: number
  /** How much of the picture is fruit, 0 to 1 (the script prints that too). Only used to keep the levels in order of size. */
  solid: number
  /** How many pieces the fruit is cut into. */
  pieces: number
  /** How large the fruit is drawn: its longer side as a share of the table's shorter side. */
  size: number
}

/**
 * From the smallest fruit to the largest. What grows from level to level is how much fruit there is
 * on the table (see `drawnArea`), not its longer side: a pear or a pineapple is slim, and has to be
 * drawn tall to amount to much. The piece counts follow that, so that a piece comes out much the
 * same size on screen in every level, a little larger in the first ones.
 */
export const LEVELS: readonly Level[] = [
  { id: 'mulberry', name: '桑葚', file: 'mulberry.webp', width: 701, height: 900, solid: 0.675, pieces: 5, size: 0.34 },
  { id: 'cherry', name: '车厘子', file: 'cherry.webp', width: 1000, height: 888, solid: 0.396, pieces: 6, size: 0.45 },
  { id: 'lychee', name: '荔枝', file: 'lychee.webp', width: 1000, height: 696, solid: 0.701, pieces: 8, size: 0.43 },
  { id: 'strawberry', name: '草莓', file: 'strawberry.webp', width: 878, height: 1000, solid: 0.608, pieces: 10, size: 0.46 },
  { id: 'avocado', name: '牛油果', file: 'avocado.webp', width: 1100, height: 884, solid: 0.706, pieces: 12, size: 0.49 },
  { id: 'apple', name: '苹果', file: 'apple.webp', width: 1046, height: 1200, solid: 0.662, pieces: 14, size: 0.52 },
  { id: 'pear', name: '梨子', file: 'pear.webp', width: 999, height: 1400, solid: 0.528, pieces: 15, size: 0.67 },
  { id: 'pitaya', name: '火龙果', file: 'pitaya.webp', width: 781, height: 1300, solid: 0.629, pieces: 16, size: 0.69 },
  { id: 'pineapple', name: '菠萝', file: 'pineapple.webp', width: 702, height: 1500, solid: 0.559, pieces: 18, size: 0.86 },
  { id: 'banana', name: '香蕉', file: 'banana.webp', width: 1300, height: 1158, solid: 0.692, pieces: 23, size: 0.62 },
  { id: 'pomelo', name: '柚子', file: 'pomelo.webp', width: 1393, height: 1500, solid: 0.752, pieces: 27, size: 0.64 },
  { id: 'durian', name: '榴莲', file: 'durian.webp', width: 1600, height: 1102, solid: 0.649, pieces: 31, size: 0.85 },
  { id: 'hamimelon', name: '哈密瓜', file: 'hamimelon.webp', width: 1500, height: 1130, solid: 0.761, pieces: 36, size: 0.81 },
  { id: 'watermelon', name: '西瓜', file: 'watermelon.webp', width: 1569, height: 1600, solid: 0.729, pieces: 44, size: 0.78 },
]

/**
 * How much fruit a level puts on the table: the area it is drawn over, taking the table's shorter
 * side as 1. This is what makes one fruit look larger than another.
 */
export function drawnArea(level: Level): number {
  const long = Math.max(level.width, level.height)
  return level.solid * level.width * level.height * (level.size / long) ** 2
}

/**
 * The grid a fruit is cut on: coarse, so that cutting is quick, but fine enough that a piece is
 * some thirty cells across and its outline comes out smooth. Returns the grid's size in cells.
 */
export function cutGrid(level: Level): { w: number; h: number } {
  const long = Math.round(Math.min(260, Math.max(120, 34 * Math.sqrt(level.pieces))))
  const k = long / Math.max(level.width, level.height)
  return { w: Math.max(1, Math.round(level.width * k)), h: Math.max(1, Math.round(level.height * k)) }
}
