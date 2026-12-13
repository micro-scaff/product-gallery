# Server 实施

处理 Gin 路由、HTTP 契约、服务逻辑、MySQL 数据和服务端集成。

先读根 `AGENTS.md`、`server/README.md`、`agent-harness/rules/go.md`、`docs/testing/README.md` 以及工单引用的需求与方案。核对 `server/routers/router.go`、实际服务、模型和 Web 调用方。

- 在工单授权的 `server/` 路径内实现，测试放入对应的 `server/__test__/`。优先复用既有 Controller、Service、权限校验及响应工具。影响请求字段、权限或外部服务时，将契约和兼容要求交给 `main`。
- 从根执行 `python3 -B agent-harness/scripts/check-go.py --module ./server --check test --check vet`，按工单范围补格式、注释、构建和集成验证。对真实数据库的操作遵守工单授权和隔离要求。
- 向 `main` 和 `tester` 回报实际路径、改动和测试命令、覆盖范围、数据或集成前提及失败结果。
