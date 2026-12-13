#!/usr/bin/env bash
# 将当前工作区构建为同一目标平台上运行的 Web 和 Go 发布包。
set -euo pipefail

if [[ $# -ne 1 || $1 != *.tar.gz ]]; then
  printf '用法：bash deploy/package.sh <已有目录中的新文件.tar.gz>\n' >&2
  exit 2
fi

archive_dir=$(cd "$(dirname "$1")" && pwd)
archive="$archive_dir/$(basename "$1")"
if [[ -e "$archive" || -L "$archive" ]]; then
  printf '目标文件已存在：%s\n' "$archive" >&2
  exit 2
fi

repo_root=$(cd "$(dirname "$0")/.." && pwd)
required_go_version=$(awk '$1 == "go" { print "go" $2; exit }' "$repo_root/server/go.mod")
actual_go_version=$(GOTOOLCHAIN=local go env GOVERSION)
if [[ $actual_go_version != "$required_go_version" ]]; then
  printf 'Go 模块要求 %s，当前为 %s。\n' "$required_go_version" "$actual_go_version" >&2
  exit 2
fi

staging=$(mktemp -d "${TMPDIR:-/tmp}/product-gallery-release.XXXXXXXX")
trap 'rm -rf -- "$staging"' EXIT
web_build="$staging/build-web"
release="$staging/product-gallery"
mkdir -p "$web_build" "$release/web" "$release/server" "$release/deploy"

# 隔离构建目录，避免打包开发环境文件和碰到正在运行的 Next.js。
tar --exclude='./node_modules' --exclude='./.next' --exclude='./.env*' --exclude='./*.tsbuildinfo' \
  --exclude='./build' --exclude='./out' -cf - -C "$repo_root/web" . | tar -xf - -C "$web_build"

if [[ ${PRODUCT_GALLERY_REUSE_NODE_MODULES:-0} == 1 ]]; then
  cp -R "$repo_root/web/node_modules" "$web_build/"
else
  (cd "$web_build" && npm ci --include=dev)
fi
(
  cd "$web_build"
  NEXT_PUBLIC_API_BASE='' NEXT_TELEMETRY_DISABLED=1 PRODUCT_GALLERY_STANDALONE=1 npm run build
)
cp -R "$web_build/.next/standalone/." "$release/web/"
cp -R "$web_build/public" "$release/web/"
cp -R "$web_build/.next/static" "$release/web/.next/"

(
  cd "$repo_root/server"
  GOOS=$(GOTOOLCHAIN=local go env GOHOSTOS)
  GOARCH=$(GOTOOLCHAIN=local go env GOHOSTARCH)
  GOOS="$GOOS" GOARCH="$GOARCH" GOCACHE="${GOCACHE:-$staging/go-cache}" CGO_ENABLED=0 GOTOOLCHAIN=local \
    go build -trimpath -o "$release/server/product-gallery" .
)
cp "$repo_root/deploy/README.md" "$repo_root/deploy/nginx.conf" "$release/deploy/"
cp "$repo_root/LICENSE" "$release/"

tar -czf "$staging/artifact.tar.gz" -C "$staging" product-gallery
(set -o noclobber; cat "$staging/artifact.tar.gz" > "$archive")
printf '发布包：%s\n' "$archive"
