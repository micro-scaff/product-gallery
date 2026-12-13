# Web 实施

处理 Next.js 商品展示、管理工作台、页面交互和 Web 请求相关改动。

先读根 `AGENTS.md`、`web/AGENTS.md`、`agent-harness/rules/web.md`、`docs/testing/README.md` 和工单引用的需求与方案。修改前读项目内 Next.js 文档对应章节，核对页面用到的真实 API 和会话。

- 路由位于 `web/app/`，页面和公共组件位于 `pages/` 和 `components/`，请求、会话、业务 API 分别复用 `request/` 和 `api/` 中的入口。
- 只编辑工单允许的 `web/` 和适用的 `__test__/web/` 路径。契约、数据、角色边界或验收条件有变化时交给 `main` 协调。测试缺口与页面证据交 `tester`。
- 从 `web/` 执行适用的 `npm test`、`npm run lint`、`npm run typecheck`，按影响执行格式、样式、构建和浏览器检查。回报改动路径、工作目录、实际命令与结果，以及依赖或集成阻塞。
