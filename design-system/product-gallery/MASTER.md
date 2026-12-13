# Product Gallery 界面规范

页面以 UI/UX Pro Max 的简洁网格组织信息。商品展厅、访客登录、个人资料和私网商品咨询采用深蓝科技风，以青色标出关键操作。运营工作台沿用浅色主题、紧凑表格、窄导航和清晰的表单分组。

| 用途 | 展厅和访客界面 | 运营工作台 |
| --- | --- | --- |
| 页面背景 | `#0b1220` | `#f5f3ee` |
| 内容表面 | `#101b2d` | `#fffdf8` |
| 主文字 | `#edf6ff` | `#231f1b` |
| 次文字 | `#a2b3c9` | `#665c50` |
| 分隔线 | `#273954` | `#ddd6ca` |
| 控件边线 | `#6081a1` | `#ddd6ca` |
| 主要操作 | `#63dcff` | `#a33d20` |
| 操作悬停与焦点 | `#a8efff` | `#852e16` |
| 主按钮文字 | `#071321` | `#ffffff` |

- 中文使用系统无衬线字体。标题与正文靠字号和字重区分，金额和商品编号使用等宽字体。
- 展厅首屏以工业产品摄影体现主题，目录使用实际商品封面。目录封面和详情主图各自保留固定画幅。缺失图片、价格和商品时呈现对应状态。详情直接提供商品信息，在支持咨询的入口展示可用操作。
- 后台保留独立的可访问导航，主要信息以表格或单列表达。移动端聊天使用会话列表和当前会话之间的明确切换。
- 表单保留可见标签、明确错误和进度。键盘操作具备可见焦点。减少动态效果设置下取消装饰动画。

## 展厅首屏素材

首屏图由内置 ImageGen 生成，使用深蓝色调的精密工业产品摄影。画面主体为低反光平台上的双层拉丝钛金属与深色玻璃圆环，轮廓使用青蓝边缘光，图中留白用于排布页面文案。源图无文字、标志和水印，部署图为 1650 × 825 的 WebP。[gallery-technology.webp](../../web/public/gallery-technology.webp)

<details>
<summary>原始生成提示词</summary>

> Use case: ads-marketing. Generate one sophisticated hero photograph for an original digital product catalog website in a dark, precision-engineering visual language. Landscape composition about 2:1, designed to fill a broad website panel. Along the right side, a single abstract collectible industrial design sculpture: a large hollow titanium torus composed of two slightly offset concentric machined rings with polished bevels and dark glass segments, standing diagonally on a low charcoal platform. The empty left half is very dark midnight navy and smoothly blends into the near-black surroundings, with subtle fine floor grid lines below. Place the assembly center around x=72%, leave breathing room around its edges, keep some of it clearly visible if the image is cropped to a wide central-right rectangle on mobile. Distinct restrained electric cyan edge lights and reflected ice-blue accents, realistic cinematic studio lighting, precise high-end product photography, crisp metal, slight fine grain, cool near-black and steel palette. Avoid magenta, crowds of objects, messy cabling, outer space, screens, text, labels, numerals, typography, logos, watermarks or UI elements. No overlaid interface, no graphic frames. This is an abstract visual motif, not a real product offered for sale.

</details>
