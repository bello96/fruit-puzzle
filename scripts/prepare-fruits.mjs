// 把 art/ 里抠好的透明 PNG 导出成游戏用的 WebP：裁掉四周空白、缩到合适的边长、留一圈透明边；
// 另外给每张图出一个顶栏用的小图（xxx.thumb.webp）。
// 用法：npm run fruits            （全部）
//      npm run fruits -- pear     （只导出某一个）
// 换图：把同名的透明 PNG 放进 art/，再跑一遍；图的长宽变了要同步改 src/game/levels.ts 里的 width / height。
import sharp from 'sharp'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(root, 'art')
const OUT = join(root, 'public', 'fruits')

/** 每种水果导出后的长边（像素）：屏幕上越大的水果给得越多，够 4K 屏按两倍像素显示。 */
const FRUITS = {
  mulberry: { long: 900 },
  cherry: { long: 1000 },
  lychee: { long: 1000 },
  strawberry: { long: 1000 },
  avocado: { long: 1100 },
  apple: { long: 1200 },
  pear: { long: 1400 },
  banana: { long: 1300 },
  pitaya: { long: 1300 },
  pomelo: { long: 1500 },
  pineapple: { long: 1500 },
  hamimelon: { long: 1500 },
  durian: { long: 1600 },
  // 原图带一根很长的瓜藤：细细一条，切成碎片不好拿，也让瓜在画面里显得小。在这条线段处剪断，只留一小截瓜蒂。
  watermelon: { long: 1600, sharpen: 0.7, snip: [[847, 154], [873, 36]] },
}
/** 四周留的透明边：碎片的切线要画到果子外面去。 */
const MARGIN = 10
/** 顶栏那排小图的长边：按两倍像素比留够。 */
const THUMB = 112

/** 沿线段（原图像素）剪一刀，再只留下最大的那一块：剪下来的部分变透明。 */
function snip(data, w, h, [[ax, ay], [bx, by]]) {
  const HALF = 4
  const len2 = (bx - ax) ** 2 + (by - ay) ** 2
  for (let y = Math.floor(Math.min(ay, by) - HALF); y <= Math.ceil(Math.max(ay, by) + HALF); y++) {
    for (let x = Math.floor(Math.min(ax, bx) - HALF); x <= Math.ceil(Math.max(ax, bx) + HALF); x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len2))
      if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= HALF) data[(y * w + x) * 4 + 3] = 0
    }
  }
  const part = new Int32Array(w * h)
  const stack = new Int32Array(w * h)
  let best = 0, bestSize = 0, parts = 0
  for (let s = 0; s < w * h; s++) {
    if (part[s] || data[s * 4 + 3] <= 8) continue
    parts++
    let top = 0, size = 0
    stack[top++] = s
    part[s] = parts
    while (top) {
      const i = stack[--top]
      size++
      const x = i % w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < w * h && !part[j] && data[j * 4 + 3] > 8) {
          part[j] = parts
          stack[top++] = j
        }
      }
    }
    if (size > bestSize) {
      bestSize = size
      best = parts
    }
  }
  for (let i = 0; i < w * h; i++) if (part[i] !== best) data[i * 4 + 3] = 0
}

const only = process.argv.slice(2)
mkdirSync(OUT, { recursive: true })

for (const [name, opt] of Object.entries(FRUITS)) {
  if (only.length && !only.includes(name)) continue
  const file = join(SRC, `${name}.png`)
  if (!existsSync(file)) {
    console.log(`跳过 ${name}：没有 ${file}`)
    continue
  }
  // 按透明度找到果子的外框
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  if (opt.snip) snip(data, w, h, opt.snip)
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1
  const k = (opt.long - 2 * MARGIN) / Math.max(bw, bh)
  const tw = Math.round(bw * k), th = Math.round(bh * k)
  let img = sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: x0, top: y0, width: bw, height: bh })
    .resize(tw, th, { kernel: 'lanczos3' })
  if (opt.sharpen) img = img.sharpen({ sigma: opt.sharpen })
  const out = join(OUT, `${name}.webp`)
  const done = await img
    .extend({ top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 92, alphaQuality: 100, smartSubsample: true, effort: 6 })
    .toFile(out)
  // 顶栏用的小图：单独一个文件，开页面时不必把十几张大图都取下来
  await sharp(out).resize(THUMB, THUMB, { fit: 'inside' }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(join(OUT, `${name}.thumb.webp`))
  // 果子占外框多大一块：定每关碎片数时用得上
  const small = await sharp(out).ensureAlpha().extractChannel(3).raw().toBuffer()
  let solid = 0
  for (let i = 0; i < small.length; i++) if (small[i] > 127) solid++
  const fill = solid / (done.width * done.height)
  console.log(
    `${name.padEnd(11)} ${String(done.width).padStart(4)} x ${String(done.height).padEnd(4)}  ${(statSync(out).size / 1024).toFixed(0).padStart(4)} KB  果子占 ${(fill * 100).toFixed(1)}%`,
  )
}
