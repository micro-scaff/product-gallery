# 生产打包与启动

发布包采用同机部署。公网域名经 Nginx TLS 代理提供只读商品展厅，运营人员经 SSH 端口转发使用独立的回环入口。两套 Web 进程共享同一个 Go 业务服务和 MySQL。

## 构建发布包

在与目标部署环境相同的系统和 CPU 架构上，使用项目的 npm 锁文件和 `server/go.mod` 声明的 Go 版本构建。Node.js 构建与运行使用同一版本，当前验证工具链为 Node.js 26.15.0 和 Go 1.26.12。Linux 服务器应使用 Linux 构建产物。

```bash
bash deploy/package.sh /tmp/product-gallery-release.tar.gz
tar -tzf /tmp/product-gallery-release.tar.gz
```

脚本在临时目录执行 `npm ci`、Next.js 生产构建和 `go build`。包内含独立 Web 运行目录、静态资源、Go 可执行文件、Nginx 配置和启动说明。已有按锁文件安装的依赖时，可用 `PRODUCT_GALLERY_REUSE_NODE_MODULES=1` 在离线环境复用当前平台的 `web/node_modules`。浏览器的业务 API 来源在构建时设置为同源，内部 API 地址在 Next.js 启动时提供。

## 准备运行环境

- 在部署主机准备 Node.js、Nginx、域名及 TLS 证书，在已授权的 MySQL 实例创建专用数据库与非 root 账号。Go 进程启动时执行 GORM 迁移，该账号需要对项目库执行迁移及业务读写的权限。
- 使用部署平台的受限机密配置注入 `PRODUCT_GALLERY_DB_PASSWORD` 和 `PRODUCT_GALLERY_ADMIN_PASSWORD`。首次创建超级管理员使用至少 16 个字符的独立密码。启动保留已有账号的密码。导入曾用开发默认密码的库时，先备份并使用受控的 MySQL 管理会话确认 `admins` 表中唯一的 `super_admin` 记录，再按该记录的 ID 更新其密码。避免将密码写入命令历史或发布日志。
- 创建应用用户可写的持久化上传目录，并在每个解包版本的 `product-gallery/server/` 内建立名为 `static` 的链接指向它。新版本复用同一存储，首发或升级前备份数据库和上传目录。
- 使用专用的低权限系统账号运行 Web 和 Go，按以下命令配置三个独立的受监控进程。主机对公网仅开放 HTTPS 与所需运维端口，应用端口保持回环监听。

## 启动进程

在解包后的 `product-gallery/server/` 运行下列命令。示例的数据库主机、库名和账号按部署环境替换。

```bash
test -d static && env \
  PRODUCT_GALLERY_ENV=production APP_HOST=127.0.0.1 APP_PORT=18080 \
  PRODUCT_GALLERY_DB_HOST=127.0.0.1 PRODUCT_GALLERY_DB_PORT=3306 \
  PRODUCT_GALLERY_DB_NAME=product-gallery PRODUCT_GALLERY_DB_USER=product_gallery \
  ./product-gallery
```

两个 Web 进程都在解包后的 `product-gallery/web/` 目录启动。

```bash
env HOSTNAME=127.0.0.1 PORT=3000 NEXT_TELEMETRY_DISABLED=1 \
  PRODUCT_GALLERY_PUBLIC_ONLY=1 PRODUCT_GALLERY_API_BASE=http://127.0.0.1:18080 node server.js
```

```bash
env HOSTNAME=127.0.0.1 PORT=3001 NEXT_TELEMETRY_DISABLED=1 \
  PRODUCT_GALLERY_PUBLIC_ONLY=0 PRODUCT_GALLERY_API_BASE=http://127.0.0.1:18080 node server.js
```

在 Nginx 的 `http` 上下文加载随包提供的 [nginx.conf](nginx.conf)，将示例域名和证书路径替换为实际值，运行 `nginx -t` 通过后由运维加载。站点配置将公网可读资源限定为展厅页面、页面依赖和 `/static/cover/` 内的上传封面。公网流量通过 TLS，Nginx 与应用之间使用主机回环 HTTP。

运营人员通过认证的 SSH 通道转发回环端口，然后访问本机 `http://127.0.0.1:8081/admin`。

```bash
ssh -N -L 127.0.0.1:8081:127.0.0.1:8081 ops@gallery.example.com
```

运营端的账号、上传和历史咨询沿用现有存储。其中账号密码沿用旧版明文字段，因此数据库、备份和后台入口均应限制在受控人员范围内。Flow Talk 当前的 `demo` provider 用于独立调试，公网展厅隐藏咨询入口。业务登录会话保存在 Go 进程内，采用单实例部署，进程重启后运营人员重新登录。

## 验收与回滚

- 检查 `curl -fsS http://127.0.0.1:18080/health` 返回 `data.status=ok`。从运营入口登录，检查在售商品和封面的维护流程。
- 从公网浏览 `/`、`/products` 和一条真实在售商品详情。检查搜索、排序、翻页、详情返回，以及商品封面和页面资源的 HTTP 响应。草稿、已下架或已删除商品的公开详情应返回 `404`。
- 从公网访问 `/admin`、`/login`、`/profile`、`/api/client/products`、头像和文档路径，预期均为 `404`。向 `/products` 发出 `POST` 预期为 `405`。检查公网页面仅显示商品浏览入口。
- 服务升级前记录当前版本和备份位置。需要回滚时停用新版本进程，切回上个版本并恢复三个启动进程，继续挂载同一上传目录。随后复查健康状态、公开目录和私网登录入口。
