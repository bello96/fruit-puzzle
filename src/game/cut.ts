import { rngFrom, shuffle, type Rng } from './rng.ts'

/** The fruit's shape on a coarse grid: 1 where there is fruit. */
export interface Mask {
  w: number
  h: number
  inside: Uint8Array
}

export interface CutPiece {
  /**
   * The piece's outline as closed loops of the grid's corner points (indexes into Cut.px / Cut.py),
   * clockwise on screen; a hole in the piece runs the other way. Nearly always a single loop.
   */
  loops: Int32Array[]
  /** The box of the cells of the piece that show, in grid cells: x0, y0 inclusive, x1, y1 exclusive. */
  x0: number
  y0: number
  x1: number
  y1: number
  /** How many cells of fruit the piece has. */
  area: number
  /** The middle of those cells. */
  cx: number
  cy: number
  /** The pieces it is cut from: those it shares a stretch of cut line with. */
  neighbours: number[]
}

export interface Cut {
  /** The grid everything here is on: the mask with `pad` cells added all round. */
  gw: number
  gh: number
  pad: number
  /** Which piece each cell belongs to; −1 for none. Every cell of fruit has one, and so do the cells within `REACH` of the fruit. */
  label: Int16Array
  /** How far each cell is from the fruit, in cells: 0 on it, 255 beyond `REACH`. */
  depth: Uint8Array
  /** Where the grid's corner points lie once the cut lines are smoothed, in grid cells; (gw + 1) × (gh + 1) of them. */
  px: Float32Array
  py: Float32Array
  pieces: CutPiece[]
}

/** Cells added round the mask, so that nothing done here has to look out for the grid's edge. */
const PAD = 5
/** How far outside the fruit the outlines are drawn. The picture's own soft edge is what shows there, not the outline. */
export const REACH = 3
/** Rounds of moving each piece's seed to the middle of the piece. */
const ROUNDS = 14
/** No piece is to be smaller than this share of the average. */
const SMALLEST = 0.55
/** How much the cut lines wander: the cost of crossing a cell varies by this factor either way. */
const WANDER = 2.5
/** Smoothing passes over the cut lines, which start out as the staircase between grid cells. */
const SMOOTH = 5

const SQRT2 = Math.SQRT2

/**
 * Cut the fruit into `count` pieces of much the same size.
 *
 * Each piece grows outwards from a seed, through the fruit only, until it meets its neighbours: so a
 * piece is always in one part, and a stalk or a leaf goes with what it is joined to, not with whatever
 * is nearest across a gap. The seeds are first moved, round after round, to the middle of their
 * pieces, which evens out the sizes; then the pieces are grown once more over uneven ground, which is
 * what makes the cut lines wander instead of running straight.
 */
export function cut(mask: Mask, count: number, seed: number): Cut {
  const rng = rngFrom(seed)
  const gw = mask.w + 2 * PAD
  const gh = mask.h + 2 * PAD
  const inside = new Uint8Array(gw * gh)
  let area = 0
  for (let y = 0; y < mask.h; y++) {
    for (let x = 0; x < mask.w; x++) {
      if (mask.inside[y * mask.w + x]) {
        inside[(y + PAD) * gw + x + PAD] = 1
        area++
      }
    }
  }
  if (count < 1 || area < count * 4) throw new Error(`cannot cut ${area} cells into ${count} pieces`)

  const scratch = scratchFor(gw * gh, count)
  let seeds = sow(inside, gw, count, area, rng)
  const settle = (rounds: number) => {
    for (let round = 0; round < rounds; round++) seeds = middles(grow(inside, gw, seeds, null, scratch), gw, gh, seeds)
  }
  settle(ROUNDS)
  // A seed that has ended up on something thin (a stalk, a tendril) keeps only that for its piece:
  // far too small. Such a seed is taken up and put down again in the largest piece, to halve it.
  for (let again = 0; again < 6; again++) {
    const label = grow(inside, gw, seeds, null, scratch)
    const sizes = sizesOf(label, count)
    const small = [...sizes.keys()].filter((l) => sizes[l] < (SMALLEST * area) / count)
    if (small.length === 0) break
    for (const l of small) {
      const big = sizes.indexOf(Math.max(...sizes))
      seeds[l] = farthest(label, gw, big, seeds[big])
      sizes[big] /= 2
      sizes[l] = sizes[big]
    }
    settle(8)
  }
  // The uneven ground shifts the sizes about again. Of a few grounds, keep the one that leaves the
  // smallest piece largest; the first that leaves none too small will do.
  let label: Int16Array = new Int16Array(0)
  let fairest = -1
  for (let attempt = 0; attempt < 5; attempt++) {
    const grown = grow(inside, gw, seeds, ground(gw, gh, Math.sqrt(area / count), rng), scratch)
    tidy(grown, inside, gw, gh, count)
    const smallest = Math.min(...sizesOf(grown, count)) / (area / count)
    if (smallest > fairest) {
      fairest = smallest
      label = grown
    }
    if (smallest >= SMALLEST) break
  }
  const depth = spread(label, inside, gw, gh)
  const pieces = describe(label, inside, gw, gh, count)
  const { px, py } = outline(label, gw, gh, pieces)
  return { gw, gh, pad: PAD, label, depth, px, py, pieces }
}

/** Seeds spread over the fruit: picked at random, but none too close to another. */
function sow(inside: Uint8Array, gw: number, count: number, area: number, rng: Rng): Int32Array {
  const cells: number[] = []
  for (let i = 0; i < inside.length; i++) if (inside[i]) cells.push(i)
  shuffle(cells, rng)
  const seeds: number[] = []
  let apart = 0.85 * Math.sqrt(area / count)
  while (seeds.length < count) {
    for (const i of cells) {
      if (seeds.length === count) break
      const x = i % gw
      const y = (i / gw) | 0
      let free = true
      for (const s of seeds) {
        const dx = (s % gw) - x
        const dy = ((s / gw) | 0) - y
        if (dx * dx + dy * dy < apart * apart) {
          free = false
          break
        }
      }
      if (free) seeds.push(i)
    }
    apart *= 0.85
  }
  return Int32Array.from(seeds)
}

/**
 * Grow a piece from each seed through the fruit, all at the same speed: each cell goes to the seed
 * that reaches it first. `cost` slows the growth down or speeds it up from cell to cell.
 */
function grow(inside: Uint8Array, gw: number, seeds: Int32Array, cost: Float32Array | null, scratch: Scratch): Int16Array {
  const { dist, heapD, heapI } = scratch
  dist.fill(Infinity)
  const label = new Int16Array(dist.length).fill(-1)
  let size = 0
  const push = (d: number, i: number) => {
    let k = size++
    while (k > 0) {
      const p = (k - 1) >> 1
      if (heapD[p] <= d) break
      heapD[k] = heapD[p]
      heapI[k] = heapI[p]
      k = p
    }
    heapD[k] = d
    heapI[k] = i
  }
  const pop = () => {
    const d = heapD[--size]
    const i = heapI[size]
    let k = 0
    for (;;) {
      let c = 2 * k + 1
      if (c >= size) break
      if (c + 1 < size && heapD[c + 1] < heapD[c]) c++
      if (heapD[c] >= d) break
      heapD[k] = heapD[c]
      heapI[k] = heapI[c]
      k = c
    }
    heapD[k] = d
    heapI[k] = i
  }
  seeds.forEach((s, k) => {
    dist[s] = 0
    label[s] = k
    push(0, s)
  })
  // The fruit keeps clear of the grid's edge (PAD), so a cell of fruit always has all eight neighbours.
  const steps = [-gw - 1, -gw, -gw + 1, -1, 1, gw - 1, gw, gw + 1]
  const lengths = [SQRT2, 1, SQRT2, 1, 1, SQRT2, 1, SQRT2]
  while (size > 0) {
    const d = heapD[0]
    const i = heapI[0]
    pop()
    if (d > dist[i]) continue
    for (let k = 0; k < 8; k++) {
      const j = i + steps[k]
      if (!inside[j]) continue
      const nd = d + lengths[k] * (cost ? 0.5 * (cost[i] + cost[j]) : 1)
      if (nd < dist[j]) {
        dist[j] = nd
        label[j] = label[i]
        push(nd, j)
      }
    }
  }
  return label
}

/** Working space for `grow`, which is run a few dozen times in a cut: allocated once. */
interface Scratch {
  dist: Float32Array
  /** A binary heap of (distance, cell); a cell may be in it more than once, and only its best entry counts. */
  heapD: Float32Array
  heapI: Int32Array
}

/** A cell goes into the heap each time something reaches it sooner than before: at most once from each of its eight neighbours. */
function scratchFor(cells: number, seeds: number): Scratch {
  const cap = 8 * cells + seeds + 8
  return { dist: new Float32Array(cells), heapD: new Float32Array(cap), heapI: new Int32Array(cap) }
}

/** How many cells each piece has. */
function sizesOf(label: Int16Array, count: number): Float64Array {
  const sizes = new Float64Array(count)
  for (let i = 0; i < label.length; i++) if (label[i] >= 0) sizes[label[i]]++
  return sizes
}

/** The cell of a piece furthest from a given cell. */
function farthest(label: Int16Array, gw: number, piece: number, from: number): number {
  const fx = from % gw
  const fy = (from / gw) | 0
  let best = from
  let bestD = -1
  for (let i = 0; i < label.length; i++) {
    if (label[i] !== piece) continue
    const dx = (i % gw) - fx
    const dy = ((i / gw) | 0) - fy
    const d = dx * dx + dy * dy
    if (d > bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

/** For each piece, the cell of it nearest the middle of all its cells: where its seed goes next. */
function middles(label: Int16Array, gw: number, gh: number, seeds: Int32Array): Int32Array {
  const n = seeds.length
  const sx = new Float64Array(n)
  const sy = new Float64Array(n)
  const cells = new Int32Array(n)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const l = label[y * gw + x]
      if (l < 0) continue
      sx[l] += x
      sy[l] += y
      cells[l]++
    }
  }
  const best = new Float64Array(n).fill(Infinity)
  const next = Int32Array.from(seeds)
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const l = label[y * gw + x]
      if (l < 0) continue
      const dx = x - sx[l] / cells[l]
      const dy = y - sy[l] / cells[l]
      const d = dx * dx + dy * dy
      if (d < best[l]) {
        best[l] = d
        next[l] = y * gw + x
      }
    }
  }
  return next
}

/**
 * Uneven ground for the pieces to grow over: a smooth random field, with bumps about a third of a
 * piece across. Where it is high a piece grows slowly, so its neighbour gets further into it.
 */
function ground(gw: number, gh: number, pieceWidth: number, rng: Rng): Float32Array {
  const cost = new Float32Array(gw * gh)
  const layers = [
    { step: Math.max(3, pieceWidth * 0.36), weight: 0.72 },
    { step: Math.max(2, pieceWidth * 0.15), weight: 0.28 },
  ]
  const field = new Float32Array(gw * gh)
  for (const { step, weight } of layers) {
    const cols = Math.ceil(gw / step) + 2
    const rows = Math.ceil(gh / step) + 2
    const knots = new Float32Array(cols * rows)
    for (let i = 0; i < knots.length; i++) knots[i] = rng() * 2 - 1
    const ease = (t: number) => t * t * (3 - 2 * t)
    for (let y = 0; y < gh; y++) {
      const fy = y / step
      const iy = Math.floor(fy)
      const v = ease(fy - iy)
      for (let x = 0; x < gw; x++) {
        const fx = x / step
        const ix = Math.floor(fx)
        const u = ease(fx - ix)
        const k = iy * cols + ix
        const top = knots[k] * (1 - u) + knots[k + 1] * u
        const bottom = knots[k + cols] * (1 - u) + knots[k + cols + 1] * u
        field[y * gw + x] += weight * (top * (1 - v) + bottom * v)
      }
    }
  }
  const range = Math.log(WANDER)
  for (let i = 0; i < cost.length; i++) cost[i] = Math.exp(range * field[i])
  return cost
}

/**
 * Make each piece one part, joined edge to edge: growth also goes corner to corner, which can leave
 * a few cells of a piece hanging on by a corner. Those are taken off it here (and given to a
 * neighbour by `spread`).
 */
function tidy(label: Int16Array, inside: Uint8Array, gw: number, gh: number, count: number): void {
  const n = gw * gh
  const part = new Int32Array(n).fill(-1)
  const partSize: number[] = []
  const partLabel: number[] = []
  const stack = new Int32Array(n)
  for (let s = 0; s < n; s++) {
    if (!inside[s] || part[s] >= 0 || label[s] < 0) continue
    const id = partSize.length
    const l = label[s]
    let top = 0
    let cells = 0
    stack[top++] = s
    part[s] = id
    while (top > 0) {
      const i = stack[--top]
      cells++
      for (const j of [i - 1, i + 1, i - gw, i + gw]) {
        if (inside[j] && part[j] < 0 && label[j] === l) {
          part[j] = id
          stack[top++] = j
        }
      }
    }
    partSize.push(cells)
    partLabel.push(l)
  }
  const main = new Int32Array(count).fill(-1)
  partSize.forEach((cells, id) => {
    const l = partLabel[id]
    if (main[l] < 0 || cells > partSize[main[l]]) main[l] = id
  })
  for (let i = 0; i < n; i++) if (part[i] >= 0 && main[label[i]] !== part[i]) label[i] = -1
}

/**
 * Carry the pieces outwards, edge to edge, from the cells that have one: onto any cell of fruit left
 * without (what `tidy` took off, or a speck of fruit apart from the rest), and `REACH` cells out past
 * the fruit all round. Returns how far each cell is from the fruit.
 */
function spread(label: Int16Array, inside: Uint8Array, gw: number, gh: number): Uint8Array {
  const n = gw * gh
  const steps = new Int32Array(n).fill(-1)
  const queue = new Int32Array(n)
  let head = 0
  let tail = 0
  for (let i = 0; i < n; i++) {
    if (label[i] >= 0) {
      steps[i] = 0
      queue[tail++] = i
    }
  }
  while (head < tail) {
    const i = queue[head++]
    const x = i % gw
    const y = (i / gw) | 0
    const visit = (j: number) => {
      if (steps[j] >= 0) return
      steps[j] = steps[i] + 1
      label[j] = label[i]
      queue[tail++] = j
    }
    if (x > 0) visit(i - 1)
    if (x < gw - 1) visit(i + 1)
    if (y > 0) visit(i - gw)
    if (y < gh - 1) visit(i + gw)
  }
  // Distance from the fruit proper, which is not quite the same thing as the steps taken above.
  const depth = new Uint8Array(n).fill(255)
  head = 0
  tail = 0
  for (let i = 0; i < n; i++) {
    if (inside[i]) {
      depth[i] = 0
      queue[tail++] = i
    }
  }
  while (head < tail) {
    const i = queue[head++]
    if (depth[i] >= REACH) continue
    const x = i % gw
    const y = (i / gw) | 0
    const visit = (j: number) => {
      if (depth[j] !== 255) return
      depth[j] = depth[i] + 1
      queue[tail++] = j
    }
    if (x > 0) visit(i - 1)
    if (x < gw - 1) visit(i + 1)
    if (y > 0) visit(i - gw)
    if (y < gh - 1) visit(i + gw)
  }
  for (let i = 0; i < n; i++) if (depth[i] === 255) label[i] = -1
  return depth
}

/** Size, place and neighbours of each piece. */
function describe(label: Int16Array, inside: Uint8Array, gw: number, gh: number, count: number): CutPiece[] {
  const pieces: CutPiece[] = Array.from({ length: count }, () => ({
    loops: [],
    x0: Infinity,
    y0: Infinity,
    x1: -Infinity,
    y1: -Infinity,
    area: 0,
    cx: 0,
    cy: 0,
    neighbours: [],
  }))
  const touch = new Map<number, number>()
  const met = (a: number, b: number) => {
    const key = a < b ? a * count + b : b * count + a
    touch.set(key, (touch.get(key) ?? 0) + 1)
  }
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x
      if (!inside[i]) continue
      const l = label[i]
      const p = pieces[l]
      p.area++
      p.cx += x + 0.5
      p.cy += y + 0.5
      if (x < p.x0) p.x0 = x
      if (y < p.y0) p.y0 = y
      if (x + 1 > p.x1) p.x1 = x + 1
      if (y + 1 > p.y1) p.y1 = y + 1
      if (inside[i + 1] && label[i + 1] !== l) met(l, label[i + 1])
      if (inside[i + gw] && label[i + gw] !== l) met(l, label[i + gw])
    }
  }
  for (const p of pieces) {
    p.cx /= p.area
    p.cy /= p.area
  }
  // Two cells' worth of cut line at least: meeting at a single corner is not being cut from each other.
  for (const [key, cells] of touch) {
    if (cells < 2) continue
    const a = Math.floor(key / count)
    const b = key % count
    pieces[a].neighbours.push(b)
    pieces[b].neighbours.push(a)
  }
  for (const p of pieces) p.neighbours.sort((a, b) => a - b)
  return pieces
}

/**
 * The cut lines, smoothed, and each piece's outline along them.
 *
 * The lines start as the edges between grid cells of different pieces. Every corner point on them is
 * moved towards its neighbours along the lines, a few times over. A point is moved the same whichever
 * piece's outline it is on, so two pieces cut from each other still fit exactly.
 */
function outline(label: Int16Array, gw: number, gh: number, pieces: CutPiece[]): { px: Float32Array; py: Float32Array } {
  const cols = gw + 1
  const points = cols * (gh + 1)
  let px = new Float32Array(points)
  let py = new Float32Array(points)
  for (let y = 0; y <= gh; y++) {
    for (let x = 0; x <= gw; x++) {
      px[y * cols + x] = x
      py[y * cols + x] = y
    }
  }
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= gw || y >= gh ? -1 : label[y * gw + x])

  // Which corner points the cut lines join: up to four lines meet at one.
  const linked = new Int32Array(points * 4).fill(-1)
  const degree = new Uint8Array(points)
  const link = (a: number, b: number) => {
    linked[a * 4 + degree[a]++] = b
    linked[b * 4 + degree[b]++] = a
  }
  for (let y = 0; y <= gh; y++) {
    for (let x = 0; x <= gw; x++) {
      const p = y * cols + x
      if (x < gw && at(x, y - 1) !== at(x, y)) link(p, p + 1)
      if (y < gh && at(x - 1, y) !== at(x, y)) link(p, p + cols)
    }
  }
  for (let pass = 0; pass < SMOOTH; pass++) {
    const nx = new Float32Array(px)
    const ny = new Float32Array(py)
    for (let p = 0; p < points; p++) {
      const d = degree[p]
      if (d === 0) continue
      let sx = 0
      let sy = 0
      for (let k = 0; k < d; k++) {
        sx += px[linked[p * 4 + k]]
        sy += py[linked[p * 4 + k]]
      }
      nx[p] = 0.5 * px[p] + (0.5 * sx) / d
      ny[p] = 0.5 * py[p] + (0.5 * sy) / d
    }
    px = nx
    py = ny
  }

  // Each piece's outline: the edges of its cells that face another piece (or none), each taken
  // clockwise round its cell, then strung together end to start.
  const starts: number[][] = pieces.map(() => [])
  const ends: number[][] = pieces.map(() => [])
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const l = label[y * gw + x]
      if (l < 0) continue
      const p = y * cols + x
      const edge = (a: number, b: number) => {
        starts[l].push(a)
        ends[l].push(b)
      }
      if (at(x, y - 1) !== l) edge(p, p + 1)
      if (at(x + 1, y) !== l) edge(p + 1, p + 1 + cols)
      if (at(x, y + 1) !== l) edge(p + 1 + cols, p + cols)
      if (at(x - 1, y) !== l) edge(p + cols, p)
    }
  }
  pieces.forEach((piece, l) => {
    piece.loops = stringLoops(starts[l], ends[l])
  })
  return { px, py }
}

/** Closed loops from directed edges, each given by its start and end point. Used edges are not used again. */
export function stringLoops(starts: readonly number[], ends: readonly number[]): Int32Array[] {
  const from = new Map<number, number[]>()
  starts.forEach((s, e) => {
    const list = from.get(s)
    if (list) list.push(e)
    else from.set(s, [e])
  })
  const used = new Uint8Array(starts.length)
  const loops: Int32Array[] = []
  for (let first = 0; first < starts.length; first++) {
    if (used[first]) continue
    const loop: number[] = []
    let e = first
    for (;;) {
      used[e] = 1
      loop.push(starts[e])
      const at = ends[e]
      if (at === starts[first]) break
      const next = from.get(at)?.find((k) => !used[k])
      if (next === undefined) break
      e = next
    }
    loops.push(Int32Array.from(loop))
  }
  // Longest first: the outside of the piece before any hole in it.
  return loops.sort((a, b) => b.length - a.length)
}
