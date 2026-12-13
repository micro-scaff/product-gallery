# Product Gallery 商品预览

Product Gallery 是一个商品展示与咨询系统，包含管理后台、C 端商品展示和 Flow Talk 聊天接入。

## 文档入口

- [项目说明](OVERVIEW.md)：项目目标、业务范围、角色权限和核心规则。
- [实施说明](IMPLEMENTATION.md)：技术选型、数据库、后端结构、接口、页面和实施顺序。
- [Web 端说明](web/README.md)：Next.js、Ant Design、页面范围和 UI 风格。
- [Server 端说明](server/README.md)：Go、Gin MVC、本地 MySQL、接口和上传文件规则。

## 协作与验收

- [定稿需求](docs/requirements/README.md)记录已确认的范围与验收条件。[技术方案](docs/design/README.md)记录设计决策、兼容要求与实施依据。
- [测试与验收指南](docs/testing/README.md)提供 Web、Server 和跨端验证入口。
- [项目 Agent](agent-harness/README.md)提供角色、开发流程和维护入口。工单、实际验收证据与任务日志由[任务记录流程](agent-harness/workflows/logging.md)维护在本地 `log/runs/`，[可复用记录](log/reference/README.md)随项目共享。

## 生产发布

运行 `bash deploy/package.sh /tmp/product-gallery-release.tar.gz` 生成独立的 Web 和 Go 发布包。公网提供只读商品展厅，运营人员通过私网入口管理商品。构建、MySQL、TLS、启动与回滚步骤见[生产打包与启动](deploy/README.md)。

## 首期技术要求

- 后端使用 Go + Gin，参考 `demo-gin-mvc-verification-code` 的轻量 MVC 结构。
- 前端使用 Next.js + Ant Design，展厅和后台按 [UI/UX Pro Max 界面规范](design-system/product-gallery/MASTER.md) 实现。
- 本地 MySQL 地址为 `127.0.0.1:3306`，开发数据库为 `product-gallery`。
- 前端尽量承担交互、校验和权限入口控制，后端保持简洁，仅做必要基础校验。

## 本地启动

本地端口约定：

| 服务 | 默认端口 | 说明 |
| --- | --- | --- |
| Web 前端 | `3000` | Next.js 页面服务。 |
| Product Gallery Server | `18080` | Go 业务接口服务，可用 `APP_PORT` 覆盖。 |
| Flow Talk Server | `8080` | 本地聊天通讯服务，Product Gallery 不占用此端口。 |

首次运行时，在已启动的本地 MySQL 中创建项目库。服务启动后会创建业务表及初始管理员。

```sql
CREATE DATABASE IF NOT EXISTS `product-gallery`
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

后端使用当前进程的 `PRODUCT_GALLERY_DB_PASSWORD` 读取 MySQL 密码。在 zsh 中可以临时输入密码后启动。

```zsh
cd server
read -rs 'project_gallery_mysql_password?MySQL 密码 '
PRODUCT_GALLERY_DB_PASSWORD="$project_gallery_mysql_password" GOTOOLCHAIN=local go run .
```

前端在另一个终端中启动。

```bash
cd web
npm ci
npm run dev
```

打开 [商品展厅](http://localhost:3000) 或 [管理后台](http://localhost:3000/admin)。初始账号和聊天联调入口见 [Server 端说明](server/README.md)。

如需显式指定后端地址：

```bash
NEXT_PUBLIC_API_BASE=http://localhost:18080 npm run dev
```
