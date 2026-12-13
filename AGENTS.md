# Product Gallery 项目协作说明

先读[项目规则](agent-harness/rules/project.md)，用 `git status --short --branch` 核对工作区和已有改动。Web 与 Server 共享同一个 Git 根。按工单涉及的路径阅读下列规则，跨端改动同时阅读两端。

| 涉及路径 | 规则与入口 |
| --- | --- |
| `web/`、`__test__/web/` | [Web 规则](agent-harness/rules/web.md)、[Next.js 项目说明](web/AGENTS.md)、[Web 端文档](web/README.md) |
| `server/` | [Go 与 Server 规则](agent-harness/rules/go.md)、[Server 端文档](server/README.md) |
| `agent-harness/`、`.codex/agents/` | [Harness 维护说明](agent-harness/README.md)、[任务记录与恢复](agent-harness/workflows/logging.md) |

- 根会话负责与用户沟通和明确操作授权，`main` 负责分流、派工和核对交付。按[开发流程及需求澄清](agent-harness/workflows/development.md#需求澄清)处理影响范围、契约或验收的歧义。
- 从[需求归档](docs/requirements/README.md)查验收条件，从[技术方案归档](docs/design/README.md)查设计依据。实施与验收工单引用对应文档。
- 按[测试与验收指南](docs/testing/README.md)执行验证。接续已有任务时先查阅[历史索引](log/reference/README.md)，再按任务 ID 恢复。

## Code Review Rules

- 登录、角色与商品归属相关变更需核对 Web 入口、Server 校验、账号状态和对应的负向场景。
- 接口变更需对照 Gin 路由与 Web 请求的参数、响应包裹、分页、错误码及现有调用方。
- 上传和聊天相关变更需核对文件路径及同名处理、聊天开关、接待方、会话可见范围和实际依赖。报告可定位到文件的触发条件、影响及验收证据。
