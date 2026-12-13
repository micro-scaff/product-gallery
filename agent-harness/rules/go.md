# Go 与 Server 规则

先读 [Server 端文档](../../server/README.md)、[`go.mod`](../../server/go.mod)及相关调用方。Go 模块根为 `server/`，当前声明 `1.26.12`。用 `mise current go` 和 `GOTOOLCHAIN=local go version` 核对实际版本，后者仅查询本机工具链。切换或升级工具链须遵守用户授权。

- `server/main.go` 负责配置、数据库与 Gin 启动。`routers/router.go` 注册路由，`controllers/` 处理 HTTP 参数和响应，`services/` 处理业务，`models/` 维护数据结构。优先复用 `utils/response.go`、`utils/pagination.go` 以及现有权限校验和上传流程。
- 数据、权限和接口改动覆盖现有数据、调用者和必要的失败路径。对登录、账号状态、商品归属和关键写操作保留实际服务端校验。配置入口见 `server/conf/`，启动会连接 MySQL、运行 `AutoMigrate` 并初始化默认记录。
- 新增及改动的手写 Go 文件用 `gofmt`。文件头、具名函数、方法及接口方法使用多行 JavaDoc 风格。首行 `/**`，正文每行以 ` *` 开头，末行 ` */`。声明说明以标识符开头，按需说明参数、返回值及边界，保留许可、构建约束和 Go 指令。
- 行为测试置于 `server/__test__/`，镜像模块内的包路径，使用独立测试包调用生产包公开入口。默认用 `testing` 和 `httptest`。Go 包通配符会跳过下划线目录，须由[项目检查命令](../../docs/testing/README.md#go)显式枚举测试包并关闭缓存。
- 改动实际持久化、上传和聊天依赖时，按工单在隔离数据、目录或现有测试服务中补集成验收。复杂输入、解析或性能受影响时，按风险补有界的模糊测试或可重复的基准。
