# Product Gallery 界面规范

以 UI/UX Pro Max 的 Minimalism & Swiss Style 为基础。商品展厅借鉴编辑式网格的图片比重和留白。后台采用紧凑表格、窄导航和清晰的表单分组。两端共享同一色板和行为反馈。

| 用途 | 色值 |
| --- | --- |
| 页面背景 | `#f5f3ee` |
| 内容表面 | `#fffdf8` |
| 主文字 | `#231f1b` |
| 次文字 | `#665c50` |
| 分隔线 | `#ddd6ca` |
| 主要操作 | `#a33d20` |
| 悬停与焦点 | `#852e16` |

- 中文使用设备可读的系统字体。标题、正文和价格靠字号、字重及字距建立层级。
- 展厅页眉限于公开页面。目录突出首屏摄影和实际商品封面。缺失图片、价格和商品时呈现对应状态。详情直接提供商品信息和可用的咨询入口。
- 后台保留独立的可访问导航，主要信息以表格或单列表达。移动端聊天使用会话列表和当前会话之间的明确切换。
- 表单保留可见标签、明确错误和进度。按钮和链接具备焦点反馈。减少动态效果设置下取消装饰动画。
- 展厅静物由内置 ImageGen 生成，部署文件为 [gallery-still-life.webp](../../web/public/gallery-still-life.webp)。

## 展厅静物生成提示

> Photorealistic editorial still-life photograph for a contemporary Chinese product gallery website, 4:3 landscape crop. Three sculptural everyday design objects grouped on a warm cream plaster plinth: a low smoked-amber glass vessel, a matte ivory conical ceramic form, and a bent dark walnut object. A small reflected terracotta accent. Warm sand-colored studio interior, strong but soft daylight from the upper left, defined beautiful shadows, museum exhibition catalogue composition, subtle analog film grain, tactile materials, luxurious restraint, objects occupy the middle right of frame with breathing room. Full bleed, expertly art directed. No people, text, letters, labels, brand marks, watermarks, graphic overlays, or UI. This is atmospheric photography, not an advertisement for a named product.
