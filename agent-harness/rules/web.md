# Web 规则

先读 [Web AGENTS.md](../../web/AGENTS.md) 和 [Web 端文档](../../web/README.md)。修改 Next.js 代码前，从 `web/node_modules/next/dist/docs/` 核对相关 API 和约定。

- App Router 的薄入口放在 `web/app/admin/` 和 `web/app/products/` 等路由目录，页面实现放在 `web/app/pages/`，公共组件放在 `web/app/components/`。沿用工作台、C 端页面和响应式布局已有模式。
- 浏览器请求复用 `web/app/request/index.ts`，服务端渲染请求复用 `web/app/request/server.ts`，后台会话与路由规则复用 `web/app/request/session.ts` 及 `AdminGate`。业务接口和类型位于 `web/app/api/`，Flow Talk 使用独立的 `flowTalk.ts`。
- 页面变更核对加载、空态、失败、角色、键盘操作和移动端交互的适用分支。新页面缺少设计参考且没有相近页面可复用时，先在方案中确定布局、交互、响应式和可访问性。
- 需要独立设计依据时，按任务使用项目内 [`ui-ux-pro-max`](../../.agents/skills/ui-ux-pro-max/SKILL.md)。维护 MT 配置时查阅 [`mt-dev-configs`](../../.agents/skills/mt-dev-configs/SKILL.md)。
- 新增或修改的手写 JS/TS 文件、具名函数、方法、组件和 spec 写多行 `/** ... */` 说明。按职责注明参数和返回语义，并保留 `"use client"` 等框架约定。
- 行为测试在 Git 根的 `__test__/web/` 镜像 `web/` 源码路径，选用适当的 `.spec.ts`、`.spec.tsx`、`.spec.js` 或 `.spec.jsx`。纯逻辑走 Vitest 的 Node 环境，按变更风险补组件、请求协作或真实浏览器验证。
- 使用 `web/package.json` 的 npm 入口。ESLint 与 TypeScript 沿用 Next.js 配置，格式与自维护样式检查的入口见[测试与验收指南](../../docs/testing/README.md)。
