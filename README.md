# 水果拼图

把一张真实的水果照片切成碎片，撒在一只白搪瓷果盘里，再一块块拼回去。
十四关，水果一关比一关大，碎片一关比一关多：
桑葚 → 车厘子 → 荔枝 → 草莓 → 牛油果 → 苹果 → 梨子 → 火龙果 → 菠萝 → 香蕉 → 柚子 → 榴莲 → 哈密瓜 → 西瓜。

纯前端，没有任何网络请求，也不存进度：刷新页面就是从第一关重新开始。没有声音。

线上地址：<https://fruit-puzzle.dengjiabei.cn/>

## 运行

```bash
npm install
npm run dev      # 开发，默认 http://localhost:5173
npm run build    # 打包到 dist/，静态文件可直接部署
npm test         # 规则测试
npm run fruits   # 把 art/ 里抠好的原图重新导出成游戏用的 WebP（见「换图」）
npm run deploy   # 打包并发布到 Cloudflare（见「部署」）
```

## 怎么玩

| 操作 | 鼠标 | 触屏 |
| --- | --- | --- |
| 移动 | 按住左键拖动 | 拖动 |
| 旋转 90° | 左键单击（绕点到的那一点转） | 轻点 |

- 整只果盘都是桌面，没有单独的「拼块区」：碎片撒在哪儿，就在哪儿拼。
- 每开一局，水果先完整地在盘子中间躺一下，然后碎片一块接一块被拿起、送到盘子各处、放下：位置、朝向（转了几个 90°）每次都不一样，
  互不压着，也不会排成行。送过去的动作和 `calendar-puzzle` 的「全部打乱」是同一套：起步轻、三分之一秒到位就停，不在半空里滑行；
  要转的朝向走近路，最多转半圈。**切法也每局不同**——同一个水果每次切出来的碎片形状都不一样。
- 两块本来挨着的碎片，朝向相同、位置对上了（差一点没关系，松手时会被轻轻吸过去），就拼成一个整体：
  中间的切缝不再是切口，但也不是无缝——留下一道很淡的细痕，看得出是拼起来的；之后一起移动、一起旋转。旋转之后正好对上也会吸合。
  整只水果拼好之后，这些细痕也都还在。
- 碎片有上下层：最后碰过的在最上面。几块叠在一起时，点被压在下面的那块，第一下只把它拿到最上面，再点一下才旋转。
- 碎片出不了盘子：拖到盘沿就停住；贴着盘沿旋转会转出去的，会被推回来；窗口缩小时所有碎片跟着缩放、挪回盘内，
  窗口恢复后回到原位。
- 全部拼成一个整体就过关：水果回到盘子中间、摆正，下面出现「下一关」。最后一关之后是「从桑葚再来一遍」。
- 顶上一排是十四关，从小到大，只排一行、不换行。每关是一张水果小图加名字：小图一样高，底边和字脚落在同一条线上；
  正在玩的那关带下划线，名字右上角有一个小角标写着块数：只是数字、不带单位，挂在角上不占位置，换关时这一排不会跟着变宽变窄。
  点别的关可以直接跳过去（当前这一局不保留）。拼好的关后面有个红色的勾，刷新后清零。
- 盘子不够宽、一行放不下时，这一排的两头各出现一个箭头：点一下往后或往前翻一页，翻到头的那个箭头变淡。
  翻页按整关对齐，不会跳过哪一关，也不会把哪一关切成两半留在两页上。也可以像平常的横向列表那样用手指或触控板左右划。
  换到别的关时，那一关会自己滑进看得见的地方。两头被切掉一半的那一关不是一刀切断，而是在最后十几个像素里淡出；滚到头的那一头不淡。
- 想看拼好是什么样：点正在玩的那一关的水果小图（鼠标移上去是放大镜），弹出一只小搪瓷盘，上面是这只水果的完整大图，
  带着**这一局**的切缝，和开局时躺在盘子中间的样子一样。点任意地方或按 Esc 收起。弹着的时候底下的碎片点不到、拖不动。
  （点别的关的小图仍然是跳到那一关；键盘上焦点在当前关时按回车也能弹出。）
- 系统开了「减少动态效果」时，开局的撒落、旋转、吸合、关卡栏的翻页都直接到位，不做动画。

## 关卡

| 关 | 水果 | 碎片 | 长边占盘子短边 |
| --- | --- | --- | --- |
| 1 | 桑葚 | 5 | 34% |
| 2 | 车厘子（三颗连柄） | 6 | 45% |
| 3 | 荔枝（三颗） | 8 | 43% |
| 4 | 草莓 | 10 | 46% |
| 5 | 牛油果 | 12 | 49% |
| 6 | 苹果 | 14 | 52% |
| 7 | 梨子 | 15 | 67% |
| 8 | 火龙果 | 16 | 69% |
| 9 | 菠萝 | 18 | 86% |
| 10 | 香蕉（一把三根） | 23 | 62% |
| 11 | 柚子 | 27 | 64% |
| 12 | 榴莲 | 31 | 85% |
| 13 | 哈密瓜 | 36 | 81% |
| 14 | 西瓜 | 44 | 78% |

都在 `src/game/levels.ts` 里。一关比一关大，比的是**画出来的果肉面积**，不是长边：梨、火龙果、菠萝这类瘦长的水果要画得很高才有分量，
所以表里的长边不是一路递增的。碎片数跟着面积走，每块碎片在屏幕上差不多一样大（前几关略大一点）。这两条规矩有测试看着。
最长的也不超过盘子短边的 86%：拼的时候整只水果怎么转都放得下。盘子不够宽（接近正方形的窗口）时水果会画小一些，保证碎片铺得开。

## 碎片是怎么切的

每局现切（`src/game/cut.ts`），在一张粗网格上做，一百毫秒左右：

1. 按图片的透明度读出水果的形状。
2. 在果肉上撒下和碎片数一样多的「种子」，每颗种子**沿着果肉**往外长，先到先得，直到和邻居碰上。
   沿着果肉长而不是量直线距离，所以每块碎片一定是完整的一片：果柄、叶子跟着它实际连着的那块走，
   不会被「隔空最近」的另一块抢走。
3. 把种子挪到各自碎片的中心再长一遍，反复十几轮，碎片大小就匀了。落在细果柄上、只长出一小条的种子会被拿起来，
   重新放进最大的那块里。
4. 最后在一片「高低不平」的地面上再长一遍——有的地方长得快、有的地方慢，切线就不再是直线，而是弯弯曲曲的。
5. 切线从网格的锯齿边磨成光滑的曲线。相邻两块共用同一条线上的同一批点，所以拼回去严丝合缝；
   拼成一组后，只有这一组的外轮廓画成切口；组里面的切缝改画成一道很淡的细线：中间一丝暗、两边一点点亮，
   浅色的果子上看到的是暗线，很暗的果子（桑葚、榴莲的暗部）上看到的是亮线。浓淡在 `src/ui/paint.ts` 的 `SEAM` 里调。

水果自己的外轮廓不靠切线，用的是照片本身的透明边缘，所以边缘和原图一样细腻。

## 画面

- 盘子是白搪瓷盘、钴蓝盘沿，放在胡桃木桌面上；字是楷体，像画在搪瓷上的蓝字。白底对所有颜色的水果都衬得出来。
- 每组碎片是三层画布：果面、贴着盘子的影子、拿起来时的影子。影子是把果面的形状模糊后画出来的，
  朝右下方投；拿在手里时碎片略微放大、影子变远变虚，放下时落回去。碎片的切口内侧略深一点，像切开的卡纸边。
- 拖动、旋转只改 transform，不重画，所以几十块碎片也跟手。画布按屏幕像素比来画并对齐到整像素，高分屏上是清晰的。

## 图片来源与授权

水果图都是实拍照片，抠成透明底后导出为 WebP（`public/fruits/`）。**仅供个人、非商业使用**，公开发布前请再核对一遍各自的许可：

| 水果 | 来源 | 许可 | 改动 |
| --- | --- | --- | --- |
| 桑葚 | [Mûre noire (Morus nigra).jpg](https://commons.wikimedia.org/wiki/File:M%C3%BBre_noire_(Morus_nigra).jpg)，Gzen92 摄，维基共享资源 | CC BY-SA 4.0 | 从绿叶背景里抠出，去掉边缘的绿色溢色 |
| 车厘子 | [pngimg.com/image/3091](https://pngimg.com/image/3091) | 该站标注 CC BY-NC 4.0 | 裁边、缩放 |
| 荔枝 | [Litchi chinensis on white background.jpg](https://commons.wikimedia.org/wiki/File:Litchi_chinensis_on_white_background.jpg)，Filo gèn' 摄，维基共享资源 | CC BY-SA 4.0 | 去掉白底 |
| 草莓 | [pngimg.com/image/2637](https://pngimg.com/image/2637) | 该站标注 CC BY-NC 4.0 | 裁边、缩放 |
| 牛油果 | [pngimg.com/image/15497](https://pngimg.com/image/15497) | 同上 | 裁边、缩放 |
| 苹果 | [pngimg.com/image/12405](https://pngimg.com/image/12405) | 同上 | 裁边、缩放 |
| 梨子 | [pngimg.com/image/3437](https://pngimg.com/image/3437) | 同上 | 裁边、缩放 |
| 火龙果 | [pngimg.com/image/111793](https://pngimg.com/image/111793) | 同上 | 裁边、缩放 |
| 菠萝 | [pngimg.com/image/2756](https://pngimg.com/image/2756) | 同上 | 裁边、缩放 |
| 香蕉 | [pngimg.com/image/814](https://pngimg.com/image/814) | 同上 | 裁边、缩放 |
| 柚子 | [Pomelo fruit.jpg](https://commons.wikimedia.org/wiki/File:Pomelo_fruit.jpg)，Ivar Leidus 摄，维基共享资源 | CC BY-SA 4.0 | 从原照片里抠出整只柚子；右下角被剥开的果肉挡住的一小段轮廓和果皮是按两侧补出来的 |
| 榴莲 | [Fresh prickly durian on red background](https://www.pexels.com/photo/fresh-prickly-durian-on-red-background-4487989/)，Pexels | [Pexels License](https://www.pexels.com/license/) | 从红布背景里抠出，去掉刺尖上的红色溢色 |
| 哈密瓜 | [pngimg.com/image/14384](https://pngimg.com/image/14384) | 该站标注 CC BY-NC 4.0 | 裁边、缩放 |
| 西瓜 | [pngimg.com/image/2639](https://pngimg.com/image/2639) | 同上 | 剪掉长瓜藤只留瓜蒂、裁边、缩放、轻微锐化 |

桑葚和榴莲的背景和果子颜色太接近（桑葚的果粒反光映着绿叶，榴莲底下的刺在暗影里），按颜色抠不干净，
是先用抠图模型（`@imgly/background-removal-node`）抠出轮廓，再收边、去溢色的；这一步的脚本没有放进仓库，`art/` 里存的是抠好的结果。

### 换图

1. 把抠好的透明底 PNG 放进 `art/`，文件名用那一关的 id（`strawberry.png`、`durian.png`……见 `src/game/levels.ts`）。
   `art/` 不进 git，原图加起来七十多 MB。图越大越好，水果本身最好有 1500px 以上。
2. `npm run fruits`（或 `npm run fruits -- pear` 只导出一个）。它会裁掉四周空白、缩到合适的边长、留一圈透明边，顺带导出顶栏用的小图，
   并打印导出后的宽高和「果子占」多少。
3. 把打印出来的宽高和占比填进 `src/game/levels.ts` 对应那一关的 `width` / `height` / `solid`。

要加一关：在 `scripts/prepare-fruits.mjs` 的 `FRUITS` 和 `src/game/levels.ts` 的 `LEVELS` 里各加一项，按画出来的面积插到合适的位置，
`pieces`、`size` 按上面的表类推——排错了位置或者碎片大小差太多，`npm test` 会指出来。

## 部署

托管在 Cloudflare，按 Workers 静态资源的方式发布：没有 Worker 代码，只是把 `dist/` 里的文件原样发出去。配置在 `wrangler.jsonc`。

```bash
npx wrangler login   # 只在这台机器第一次用时需要
npm run deploy       # 先 build，再 wrangler deploy
```

- 自定义域名 `fruit-puzzle.dengjiabei.cn` 写在 `wrangler.jsonc` 的 `routes` 里（`custom_domain: true`）。`dengjiabei.cn` 就在同一个 Cloudflare 账号下，
  DNS 记录和证书在第一次发布时由 Cloudflare 自动建好，不用去控制台点。
- 在控制台的 Workers & Pages 里它是一个叫 `fruit-puzzle` 的 Worker，不是 Pages 项目：现在的 wrangler 新建 Pages 项目时会转到这条路上
  （`wrangler pages project create` 提示旧版 Pages 需要加 `--force`），而且这样自定义域名可以一并配好。
- `public/_headers` 让打包出来的 JS / CSS（文件名带内容哈希）长期缓存；水果图和首页每次都向服务器确认有没有更新。
- 刚建好域名的头半小时，个别网络的 DNS 可能还记着「这个域名不存在」，过一会儿就好。

## 技术选型

和 `calendar-puzzle` 一套：

- **React 19 + Vite + Tailwind CSS 4 + TypeScript**
- **motion**：只用它的弹簧动画和 motion value。每组碎片的位置、角度、高度都是 motion value，拖动时直接改值、不触发 React 重渲染。
  只加载最小的 `domMin` 特性包。
- **拖拽用原生 Pointer Events + pointer capture**，事件统一在果盘上接：点到的是哪一组，按碎片的真实形状自己算，
  不靠浏览器（画布在浏览器眼里是个矩形，透明的地方也会挡住下面的碎片）。鼠标、触屏是同一套代码。
- **zustand** 管理棋局状态；规则部分（切片、拼合、边界、撒落、布局）都是纯函数，单独测试。
- **sharp**（仅开发依赖）：`npm run fruits` 导出图片时用。
- **wrangler**（仅开发依赖）：`npm run deploy` 发布到 Cloudflare 时用。

## 目录

```
art/               抠好的原图（透明 PNG，不进 git）
public/fruits/     游戏用的水果图（WebP），和顶栏那排小图（*.thumb.webp）
scripts/
  prepare-fruits.mjs   art/ → public/fruits/
wrangler.jsonc     Cloudflare 的发布配置
src/
  game/            规则与数据（纯 TypeScript，有测试）
    levels.ts        十四关：图片、碎片数、大小
    cut.ts           把水果切成碎片
    puzzle.ts        一局的碎片：轮廓、外框、邻居；点到的是哪块
    geometry.ts      旋转、坐标变换
    merge.ts         哪些组该拼到一起
    room.ts          碎片能待的范围，出界了最近该挪到哪
    scatter.ts       开局把碎片撒开
    layout.ts        水果画多大、吸合距离；看完整大图时画多大
  state/store.ts   zustand store（只在内存里，不存档）
  ui/              果盘、碎片（画布与动画）、关卡栏、看完整大图的弹框、过关
```

## 依赖源

开发时 npm 官方源和 npmmirror 都连不上，依赖是这样装的（`registry.yarnpkg.com` 是官方源的别名）：

```bash
npm install --registry=https://registry.yarnpkg.com
```

`package-lock.json` 里记录的仍是官方源的地址，官方源连得上时直接 `npm install` 即可。
