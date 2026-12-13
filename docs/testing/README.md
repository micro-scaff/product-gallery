# 测试与验收

Product Gallery 的 Web 和 Server 共用一个 Git 根。Web 的命令在 `web/` 运行，镜像测试在 Git 根的 `__test__/web/`。Go 测试置于 `server/__test__/`，与被测项目共用 `server/go.mod`。下列命令仅在实际适用的场景使用，验收记录注明执行目录和结果。

## Web

在 `web/` 使用项目的 npm 依赖。保留 Next.js 的 ESLint 和 TypeScript 设置，采用 Vitest 执行行为断言，Prettier 与 Stylelint 使用项目配置声明的 MT 规则。维护规则时参考[前端规则](../../agent-harness/rules/web.md)。

| 命令 | 验证范围 |
| --- | --- |
| `npm test` | 一次性执行 Vitest。已有会话用例覆盖后台路由的访客、管理员角色和开放入口。 |
| `npm run lint` | Next.js ESLint 规则。 |
| `npm run lint:test` | 对 Git 根的 `__test__/web/` 镜像测试运行 ESLint。 |
| `npm run typecheck` | TypeScript 检查。 |
| `npm run format:check` | 只读检查文件格式。 |
| `npm run lint:style` | 检查自维护样式。 |
| `npm run build` | Next.js 生产构建。路由、渲染、构建配置或依赖变更时执行。 |

纯逻辑优先用 Vitest 的 Node 环境。组件交互变更时补加载、错误、空态或交互断言，路由、共享状态及网络协作变更补相应集成验证。关键用户流程或浏览器行为按工单运行实际浏览器验收。新增自动化时通过独立端到端入口运行。

## Go

先在 `server/` 通过 `GOTOOLCHAIN=local go version` 核对本机工具链与 `go.mod` 的声明。确认版本后，在仓库根运行以下入口。测试命令关闭缓存，显式发现并传入 `server/__test__/` 下的测试包。零用例通过时命令返回失败。

```bash
python3 -B agent-harness/scripts/check-go.py --module ./server --check test --check vet
python3 -B agent-harness/scripts/check-go.py --module ./server --check format --check comments
python3 -B agent-harness/scripts/check-go.py --module ./server --check build
```

现有 `server/__test__/utils/pagination_test.go` 覆盖分页默认值、边界和非法参数，`server/__test__/routers/router_test.go` 通过真实 Gin 路由验证游客换票和缺少身份的响应。这两组不依赖 MySQL 或 Flow Talk 实例。格式、注释命令扫描整个 Go 模块，验收时区分本次改动和既有差异，并在证据中记录具体路径。

HTTP 契约变更优先用 `testing` 和 `httptest` 断言输入、状态码和响应。涉及 GORM、上传或其他依赖时，按风险补隔离数据的集成测试。涉及解析、资源限制或性能时，补有界的模糊测试或使用固定输入执行基准测试。

## 联调与覆盖记录

- 核对实际端口、`NEXT_PUBLIC_API_BASE`、Server 配置、数据库及所需测试数据。默认 Web 使用 `3000`，业务 Server 使用 `18080`，Flow Talk 使用 `8080`。Server 启动会迁移并初始化数据，复用经确认的本地服务和隔离测试数据。
- 普通页面与 API 联调先核对 `GET /health`，再走受影响的页面与接口。聊天变更需确认 Flow Talk 和 demo provider 可用，按影响验证身份换票、商品与全局开关、接待方、会话可见范围、发送及 HTTP 轮询。
- 覆盖矩阵为每个受影响行为记录层级、前置状态、操作、预期、用例与运行结果。对照正常和默认、有效边界、空值或非法输入、失败与恢复、兼容回归。按改动选取代表性的组件、Handler、集成或端到端流程。
- 验收核对用例实际发现、执行和结果，必跑项失败、跳过、未发现或依赖不足时保持待验收。将工作目录、实际命令或浏览器操作、结果与脱敏证据写入[任务验收记录](../../agent-harness/workflows/logging.md#留存与接续)。
