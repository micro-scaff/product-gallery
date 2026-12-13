# 项目规则

- [README](../../README.md)是文档入口。[项目说明](../../OVERVIEW.md)和[实施说明](../../IMPLEMENTATION.md)记录业务范围、角色权限和接口基线。核对当前代码和调用方后再决定改动。
- Web 在 `web/`，采用 Next.js App Router、React、Ant Design、Tailwind CSS 和 TypeScript。Server 在 `server/`，采用 Go、Gin、GORM 与 MySQL。两端属于同一个 Git 仓库。
- 保留现有兼容性、用户改动和跨端契约。请求、数据访问、错误响应、权限入口和公共组件优先复用已有实现。可见交互、注释和文档使用简体中文，技术术语和代码标识符沿用原格式。
- 新增或修改的手写源码和具名方法按语言规则使用多行块注释。说明职责、参数和返回值，业务约束或副作用必要时单独注明。
- 管理端接口使用 `/api/admin`，C 端使用 `/api/client`。接口更改需核对响应 `{data}` 或 `{error:{code,message}}`、分页 `page/page_size`、角色校验、调用端和现有数据。
- Web 使用 `3000`，业务服务默认 `18080`，Flow Talk 默认 `8080`。联调只使用已确认的本地配置与安全测试数据。遵守用户对 Docker、工具安装、凭据、配置和破坏性操作的授权边界。

按路径继续阅读 [Web 规则](web.md)或 [Go 与 Server 规则](go.md)。验证指南见[测试与验收](../../docs/testing/README.md)。
